// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import { UserRole, UserStatus } from '@armada/api-client';
import { UserSchema } from '@armada/api-client/gen/auth/v1/user_pb';
import { ThemeProvider } from '@armada/ui-kit';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { apiClient } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { HomePage } from '../pages/HomePage';
import { navRoutes } from '../routes';
import { AppLayout } from './AppLayout';

vi.mock('../lib/auth-context', () => ({ useAuth: vi.fn() }));
vi.mock('../lib/api', () => ({ apiClient: { users: { getUser: vi.fn() } } }));

const getUser = vi.mocked(apiClient.users.getUser);
const signIn = vi.fn<() => Promise<void>>();
const signOut = vi.fn<() => Promise<void>>();

beforeAll(() => {
  // jsdom has no matchMedia, popover or modal dialog; these do the part the layout relies on.
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
  HTMLElement.prototype.hidePopover = vi.fn();
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

beforeEach(() => {
  signIn.mockReset().mockResolvedValue(undefined);
  signOut.mockReset().mockResolvedValue(undefined);
  getUser.mockReset();
});

afterEach(cleanup);

function signedInAs(subject: string | null) {
  vi.mocked(useAuth).mockReturnValue({
    user: subject === null ? null : { profile: { sub: subject } },
    loading: false,
    signIn,
    signOut,
  } as unknown as ReturnType<typeof useAuth>);
}

function userNamed(firstName: string) {
  return {
    user: create(UserSchema, {
      firstName,
      lastName: 'Example',
      email: `${firstName.toLowerCase()}@example.edu`,
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
    }),
  } as Awaited<ReturnType<typeof getUser>>;
}

function app() {
  return (
    <ThemeProvider initialPreference="light">
      <MemoryRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route path="*" element={<p>another page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ThemeProvider>
  );
}

// jsdom never opens a popover, so report it the way a browser does. It also keeps the card
// display: none, so card queries include hidden elements.
function openCard() {
  const card = screen.getByLabelText('Your account');
  act(() => {
    fireEvent(card, Object.assign(new Event('toggle'), { newState: 'open' }));
  });
}

function cardButton(name: string) {
  return screen.findByRole('button', { name, hidden: true });
}

const heading = () => screen.getByRole('heading', { name: /^Welcome/ });

it('marks only the page being shown as current', async () => {
  signedInAs(null);
  render(app());

  for (const route of navRoutes) {
    await userEvent.click(screen.getByRole('link', { name: route.label }));

    const current = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.textContent)).toEqual([route.label]);
  }
  expect(navRoutes.length).toBeGreaterThan(1);
});

it('opens the print dialog from the collapsed rail', async () => {
  signedInAs(null);
  render(app());
  const dialog = document.querySelector('dialog');
  expect(dialog?.open).toBe(false);

  await userEvent.click(
    screen.getByRole('button', { name: 'Navigation labels' }),
  );
  await userEvent.click(screen.getByRole('button', { name: 'New print' }));

  expect(dialog?.open).toBe(true);
});

it('starts sign-in and sign-out from the card', async () => {
  signedInAs(null);
  const { rerender } = render(app());
  await userEvent.click(await cardButton('Log in'));
  expect(signIn).toHaveBeenCalledOnce();

  getUser.mockResolvedValue(userNamed('Alex'));
  signedInAs('alex');
  rerender(app());
  await userEvent.click(await cardButton('Log out'));
  expect(signOut).toHaveBeenCalledOnce();
});

it('explains an unreachable sign-in service and can be tried again', async () => {
  signedInAs(null);
  signIn.mockRejectedValueOnce(new Error('unreachable'));
  render(app());

  await userEvent.click(await cardButton('Log in'));
  expect(
    (await screen.findByRole('alert', { hidden: true })).textContent,
  ).toContain('reach the sign-in service');

  await userEvent.click(await cardButton('Log in'));
  expect(signIn).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole('alert', { hidden: true })).toBeNull();
});

it('loads the account again when the card is reopened after a failure', async () => {
  signedInAs('alex');
  getUser
    .mockRejectedValueOnce(new Error('unreachable'))
    .mockResolvedValueOnce(userNamed('Alex'));
  render(app());
  await screen.findByText(/Something went wrong/);

  openCard();

  expect(await screen.findByText('Alex Example')).toBeTruthy();
  openCard();
  expect(getUser).toHaveBeenCalledTimes(2);
});

it('never shows the previous person, even when their reply comes late', async () => {
  let replyForAlex: (reply: ReturnType<typeof userNamed>) => void = () =>
    undefined;
  getUser
    .mockReturnValueOnce(
      new Promise((resolve) => {
        replyForAlex = resolve;
      }),
    )
    .mockResolvedValueOnce(userNamed('Blake'));
  signedInAs('alex');
  const { rerender } = render(app());

  signedInAs('blake');
  rerender(app());
  await screen.findByText('Blake Example');
  await act(async () => {
    replyForAlex(userNamed('Alex'));
    await Promise.resolve();
  });

  expect(screen.queryByText('Alex Example')).toBeNull();
  expect(heading().textContent).toBe('Welcome back, Blake');

  signedInAs(null);
  rerender(app());
  expect(screen.queryByText('Blake Example')).toBeNull();
  expect(heading().textContent).toBe('Welcome');
});

it('greets the person by name once their account has loaded', async () => {
  signedInAs('alex');
  getUser.mockResolvedValue(userNamed('Alex'));
  render(app());
  expect(heading().textContent).toBe('Welcome back');

  await waitFor(() => expect(heading().textContent).toBe('Welcome back, Alex'));
});

it('greets without a name, an error or a Retry when the account cannot load', async () => {
  signedInAs('alex');
  getUser.mockRejectedValue(new Error('unreachable'));
  render(app());
  await screen.findByText(/Something went wrong/);

  expect(heading().textContent).toBe('Welcome back');
  expect(screen.queryByRole('alert', { hidden: true })).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Retry', hidden: true }),
  ).toBeNull();
});

it('greets plainly when nobody is signed in', () => {
  signedInAs(null);
  render(app());

  expect(heading().textContent).toBe('Welcome');
  expect(getUser).not.toHaveBeenCalled();
});
