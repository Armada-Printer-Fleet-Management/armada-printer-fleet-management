// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import { requestFailureMessage } from '@armada/ui-kit';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { UserRole, UserStatus } from '../gen/auth/v1/user_pb';
import { GetUserResponseSchema } from '../gen/server/v1/user_service_pb';
import { signedInUser } from '../ipc/user';
import { SIGNED_IN_EVENT } from '../lib/use-sign-in';
import { AccountPage } from './AccountPage';

vi.mock('../ipc/user', () => ({ signedInUser: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.mocked(signedInUser).mockReset();
});

const OPERATOR = create(GetUserResponseSchema, {
  user: {
    email: 'operator@example.edu',
    firstName: 'An',
    lastName: 'Operator',
    role: UserRole.STUDENT,
    status: UserStatus.ACTIVE,
  },
});

// The backend's domain errors reach the page named after their Python class.
function backendError(name: string) {
  const error = new Error('refused');
  error.name = name;
  return error;
}

it('shows the signed-in operator', async () => {
  vi.mocked(signedInUser).mockResolvedValue(OPERATOR);
  render(<AccountPage />);

  expect(await screen.findByText('An Operator')).toBeTruthy();
  expect(screen.getByText('operator@example.edu')).toBeTruthy();
  expect(screen.getByText('Student')).toBeTruthy();
  expect(screen.getByText('Account active')).toBeTruthy();
});

it('explains a refused permission in plain language', async () => {
  vi.mocked(signedInUser).mockRejectedValue(backendError('NotAllowed'));
  render(<AccountPage />);

  expect((await screen.findByRole('alert')).textContent).toBe(
    requestFailureMessage('not-allowed'),
  );
});

it('asks again when the operator retries', async () => {
  vi.mocked(signedInUser)
    .mockRejectedValueOnce(backendError('Unavailable'))
    .mockResolvedValueOnce(OPERATOR);
  render(<AccountPage />);

  await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));

  expect(await screen.findByText('An Operator')).toBeTruthy();
  expect(vi.mocked(signedInUser)).toHaveBeenCalledTimes(2);
});

it('offers Sign in, not Retry, when nobody is signed in', async () => {
  vi.mocked(signedInUser).mockRejectedValue(backendError('SignInRequired'));
  render(<AccountPage />);

  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
});

it('loads the operator once they sign in elsewhere', async () => {
  vi.mocked(signedInUser)
    .mockRejectedValueOnce(backendError('SignInRequired'))
    .mockResolvedValueOnce(OPERATOR);
  render(<AccountPage />);
  await screen.findByRole('button', { name: 'Sign in' });

  act(() => {
    window.dispatchEvent(new Event(SIGNED_IN_EVENT));
  });

  expect(await screen.findByText('An Operator')).toBeTruthy();
});
