// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import { requestFailureMessage, ThemeProvider } from '@armada/ui-kit';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';

import { UserRole, UserStatus } from '../gen/auth/v1/user_pb';
import { CurrentSessionSchema } from '../gen/desktop/v1/current_session_pb';
import { GetUserResponseSchema } from '../gen/server/v1/user_service_pb';
import { session, signOut } from '../ipc/session';
import { signedInUser } from '../ipc/user';
import { SIGNED_IN_EVENT } from '../lib/use-sign-in';
import { routePaths } from '../routes';
import { DesktopNavRail } from './DesktopNavRail';

vi.mock('../ipc/session', () => ({ session: vi.fn(), signOut: vi.fn() }));
vi.mock('../ipc/user', () => ({ signedInUser: vi.fn() }));

const SIGNED_IN = create(CurrentSessionSchema, {
  session: { email: 'operator@example.edu' },
});
const SIGNED_OUT = create(CurrentSessionSchema, {});

function userNamed(firstName: string) {
  return create(GetUserResponseSchema, {
    user: {
      firstName,
      lastName: 'Operator',
      email: 'operator@example.edu',
      role: UserRole.STAFF,
      status: UserStatus.ACTIVE,
    },
  });
}

// The backend's domain errors reach the page named after their Python class.
function backendError(name: string) {
  const error = new Error('refused');
  error.name = name;
  return error;
}

// jsdom has no popover API or matchMedia; closing the card only needs hidePopover() to exist.
beforeAll(() => {
  HTMLElement.prototype.hidePopover = vi.fn();
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
});

afterAll(() => {
  Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
});

afterEach(() => {
  cleanup();
  vi.mocked(session).mockReset();
  vi.mocked(signOut).mockReset();
  vi.mocked(signedInUser).mockReset();
});

function renderMenu() {
  render(
    <ThemeProvider initialPreference="light">
      <MemoryRouter>
        <Routes>
          <Route
            path={routePaths.dashboard.path}
            element={<DesktopNavRail />}
          />
          <Route path={routePaths.login.path} element={<p>login page</p>} />
        </Routes>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

// jsdom never fires the popover's toggle event, so open it the way a browser reports it. It
// also keeps the popover display: none, so the queries below include hidden elements.
function openCard() {
  const card = document.querySelector('[popover]');
  if (!card) throw new Error('ProfileMenu rendered no popover');
  act(() => {
    fireEvent(card, Object.assign(new Event('toggle'), { newState: 'open' }));
  });
}

const logIn = { name: 'Log in', hidden: true };
const logOut = { name: 'Log out', hidden: true };

it('goes to the login page from Log in, without asking for a user first', async () => {
  vi.mocked(session).mockResolvedValue(SIGNED_OUT);
  renderMenu();

  await userEvent.click(await screen.findByRole('button', logIn));

  expect(await screen.findByText('login page')).toBeTruthy();
  // Asking while signed out would open the sign-in prompt over the page.
  expect(signedInUser).not.toHaveBeenCalled();
});

it('signs out and goes to the login page', async () => {
  vi.mocked(session).mockResolvedValue(SIGNED_IN);
  vi.mocked(signedInUser).mockResolvedValue(userNamed('An'));
  vi.mocked(signOut).mockResolvedValue(SIGNED_OUT);
  renderMenu();
  await screen.findByText('An Operator');

  await userEvent.click(await screen.findByRole('button', logOut));

  expect(signOut).toHaveBeenCalledOnce();
  expect(await screen.findByText('login page')).toBeTruthy();
});

it('loads the account again when the card is reopened after a failure', async () => {
  vi.mocked(session).mockResolvedValue(SIGNED_IN);
  vi.mocked(signedInUser)
    .mockRejectedValueOnce(backendError('Unavailable'))
    .mockResolvedValueOnce(userNamed('An'));
  renderMenu();
  await screen.findByText(requestFailureMessage('unreachable'));

  openCard();

  expect(await screen.findByText('An Operator')).toBeTruthy();
});

it('shows only the person who signed in last, even when an earlier reply comes late', async () => {
  let replyForAn: (reply: ReturnType<typeof userNamed>) => void = () =>
    undefined;
  vi.mocked(session).mockResolvedValue(SIGNED_IN);
  vi.mocked(signedInUser)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        replyForAn = resolve;
      }),
    )
    .mockResolvedValueOnce(userNamed('Bo'));
  renderMenu();
  await vi.waitFor(() => expect(signedInUser).toHaveBeenCalledOnce());

  act(() => {
    window.dispatchEvent(new Event(SIGNED_IN_EVENT));
  });
  await screen.findByText('Bo Operator');
  await act(async () => {
    replyForAn(userNamed('An'));
    await Promise.resolve();
  });

  expect(screen.queryByText('An Operator')).toBeNull();
  expect(screen.getByText('Bo Operator')).toBeTruthy();
});

it('clears the person at once on signing out, and ignores a late reply', async () => {
  let reply: (user: ReturnType<typeof userNamed>) => void = () => undefined;
  vi.mocked(session).mockResolvedValue(SIGNED_IN);
  vi.mocked(signedInUser).mockReturnValue(
    new Promise((resolve) => {
      reply = resolve;
    }),
  );
  // Still signing out, so the card stays on screen.
  vi.mocked(signOut).mockReturnValue(new Promise(() => undefined));
  renderMenu();
  await vi.waitFor(() => expect(signedInUser).toHaveBeenCalledOnce());

  await userEvent.click(await screen.findByRole('button', logOut));
  await act(async () => {
    reply(userNamed('An'));
    await Promise.resolve();
  });

  expect(screen.queryByText('An Operator')).toBeNull();
});
