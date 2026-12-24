// @vitest-environment jsdom

import { ToastProvider } from '@armada/ui-kit';
import { create } from '@bufbuild/protobuf';
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { stubPopovers, unstubPopovers } from '../components/role-menu-testing';
import { ProfileMenu } from '../components/ProfileMenu';
import { UserRole, UserSchema } from '../gen/auth/v1/user_pb';
import { CurrentSessionSchema } from '../gen/desktop/v1/current_session_pb';
import { ListUsersResponseSchema } from '../gen/server/v1/user_service_pb';
import { SIGN_IN_REQUIRED_EVENT } from '../ipc/pywebview';
import { session, signIn, signOut } from '../ipc/session';
import { listUsers } from '../ipc/user';
import { LoginPage } from '../pages/LoginPage';
import { UsersPage } from '../pages/UsersPage';
import { routePaths } from '../routes';
import { SessionProvider, useSession } from './session-context';

vi.mock('../ipc/session', () => ({
  session: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('../ipc/user', () => ({
  listUsers: vi.fn(),
  transitionUserRole: vi.fn(),
}));

const SIGNED_OUT = create(CurrentSessionSchema, {});
const ADMIN = create(CurrentSessionSchema, {
  session: { email: 'admin@example.edu', roles: [UserRole.ADMIN] },
});

beforeEach(() => {
  vi.mocked(session).mockResolvedValue(SIGNED_OUT);
});

afterEach(() => {
  cleanup();
  vi.mocked(session).mockReset();
  vi.mocked(signIn).mockReset();
  vi.mocked(signOut).mockReset();
  vi.mocked(listUsers).mockReset();
});

function renderSession() {
  return renderHook(() => useSession(), { wrapper: SessionProvider });
}

describe('SessionProvider', () => {
  it('reads the session from the backend once', async () => {
    vi.mocked(session).mockResolvedValue(ADMIN);
    const { result } = renderSession();

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session?.email).toBe('admin@example.edu');
    expect(session).toHaveBeenCalledOnce();
  });

  it('counts a session it cannot read as signed out', async () => {
    vi.mocked(session).mockRejectedValue(new Error('backend error'));
    const { result } = renderSession();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toBeNull();
  });

  it('keeps the session a sign-in returns, and is unchanged by one that fails', async () => {
    const { result } = renderSession();
    await waitFor(() => expect(result.current.loading).toBe(false));

    vi.mocked(signIn).mockRejectedValueOnce(
      new Error('Sign-in was cancelled.'),
    );
    await act(() =>
      expect(result.current.signIn()).rejects.toThrow('Sign-in was cancelled.'),
    );
    expect(result.current.session).toBeNull();

    vi.mocked(signIn).mockResolvedValueOnce(ADMIN);
    await act(() => result.current.signIn());
    expect(result.current.session?.email).toBe('admin@example.edu');
  });

  it.each([
    ['succeeds', () => vi.mocked(signOut).mockResolvedValue(SIGNED_OUT)],
    [
      'fails',
      () => vi.mocked(signOut).mockRejectedValue(new Error('unreachable')),
    ],
  ])('clears the session when signing out %s', async (_, arrange) => {
    vi.mocked(session).mockResolvedValue(ADMIN);
    arrange();
    const { result } = renderSession();
    await waitFor(() => expect(result.current.session).not.toBeNull());

    await act(() => result.current.signOut().catch(() => undefined));

    expect(result.current.session).toBeNull();
  });

  it('reads the session again when a call needs a sign-in', async () => {
    vi.mocked(session).mockResolvedValue(ADMIN);
    const { result } = renderSession();
    await waitFor(() => expect(result.current.session).not.toBeNull());

    vi.mocked(session).mockResolvedValue(SIGNED_OUT);
    act(() => {
      window.dispatchEvent(new CustomEvent(SIGN_IN_REQUIRED_EVENT));
    });

    await waitFor(() => expect(result.current.session).toBeNull());
    expect(session).toHaveBeenCalledTimes(2);
  });

  it('refuses useSession outside a SessionProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => renderHook(() => useSession())).toThrow(
      'useSession must be used within a SessionProvider',
    );
  });
});

describe('pages share one session', () => {
  beforeAll(stubPopovers);
  afterAll(unstubPopovers);

  beforeEach(() => {
    vi.mocked(listUsers).mockResolvedValue(
      create(ListUsersResponseSchema, {
        users: [
          create(UserSchema, {
            firstName: 'Sky',
            lastName: 'Student',
            email: 'student@example.edu',
            role: UserRole.STUDENT,
          }),
        ],
        page: {},
      }),
    );
  });

  function renderUsersAndMenu() {
    render(
      <ToastProvider>
        <MemoryRouter>
          <ProfileMenu expanded />
          <UsersPage />
        </MemoryRouter>
      </ToastProvider>,
      { wrapper: SessionProvider },
    );
  }

  const changeRole = { name: 'Student: change role for Sky Student' };

  it('turns the role buttons back into badges when signing out from the profile menu', async () => {
    vi.mocked(session).mockResolvedValue(ADMIN);
    vi.mocked(signOut).mockResolvedValue(SIGNED_OUT);
    renderUsersAndMenu();
    expect(await screen.findByRole('button', changeRole)).toBeTruthy();

    await userEvent.click(
      screen.getByRole('button', { name: 'Log out', hidden: true }),
    );

    await waitFor(() =>
      expect(screen.queryByRole('button', changeRole)).toBeNull(),
    );
    expect(screen.getByText('Student')).toBeTruthy();
    expect(session).toHaveBeenCalledOnce();
  });

  it('offers Log out in the profile menu once the login page signs in', async () => {
    vi.mocked(signIn).mockResolvedValue(ADMIN);
    render(
      <MemoryRouter initialEntries={[routePaths.login.path]}>
        <ProfileMenu expanded />
        <Routes>
          <Route path={routePaths.login.path} element={<LoginPage />} />
          <Route path={routePaths.dashboard.path} element={<p>dashboard</p>} />
        </Routes>
      </MemoryRouter>,
      { wrapper: SessionProvider },
    );
    const logIn = { name: routePaths.login.label, hidden: true };
    expect(await screen.findByRole('link', logIn)).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByRole('button', { name: 'Log out', hidden: true }),
    ).toBeTruthy();
    expect(session).toHaveBeenCalledOnce();
  });

  it('reads the session once for every page that shows it', async () => {
    vi.mocked(session).mockResolvedValue(ADMIN);
    renderUsersAndMenu();

    expect(await screen.findByRole('button', changeRole)).toBeTruthy();
    expect(session).toHaveBeenCalledOnce();
  });
});
