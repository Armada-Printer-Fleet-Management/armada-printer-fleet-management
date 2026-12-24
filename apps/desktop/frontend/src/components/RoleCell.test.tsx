// @vitest-environment jsdom

import { create } from '@bufbuild/protobuf';
import { TimestampSchema, timestampDate } from '@bufbuild/protobuf/wkt';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';

import { requestFailureMessage } from '@armada/ui-kit';
import { UserRole, UserSchema, UserStatus } from '../gen/auth/v1/user_pb';
import { TransitionUserRoleResponseSchema } from '../gen/server/v1/user_service_pb';
import { transitionUserRole } from '../ipc/user';
import { RoleCell } from './RoleCell';
import {
  openRoleMenu,
  stubPopovers,
  unstubPopovers,
} from './role-menu-testing';

vi.mock('../ipc/user', () => ({ transitionUserRole: vi.fn() }));

beforeAll(stubPopovers);
afterAll(unstubPopovers);

afterEach(() => {
  cleanup();
  vi.mocked(transitionUserRole).mockReset();
});

const STAFF_USER = create(UserSchema, {
  id: { value: '0b6f1c1e-0000-4000-8000-000000000001' },
  email: 'staff@example.edu',
  firstName: 'Sam',
  lastName: 'Staff',
  role: UserRole.STAFF,
  status: UserStatus.ACTIVE,
});

// The menu is a popover, which jsdom keeps display: none, so queries include hidden elements.
const hidden = { hidden: true };

function renderMenu() {
  const onChanged = vi.fn();
  render(
    <RoleCell
      user={STAFF_USER}
      editable
      isOwnAccount={false}
      onChanged={onChanged}
    />,
  );
  openRoleMenu(
    screen.getByRole('button', { name: 'Staff: change role for Sam Staff' }),
  );
  return { onChanged };
}

function radio(name: string) {
  return screen.getByRole<HTMLInputElement>('radio', { name, ...hidden });
}

function saveButton() {
  return screen.getByRole('button', { name: /Save role|Saving/, ...hidden });
}

function failure(name: string, message = 'backend error'): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

// A date input's value for a day this many days from today, in local time.
function dayFromToday(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

it('starts on the current role with Save disabled', () => {
  renderMenu();

  expect(radio('Staff (current)').checked).toBe(true);
  expect(saveButton().hasAttribute('disabled')).toBe(true);
});

it('sends the chosen role for that user', async () => {
  vi.mocked(transitionUserRole).mockResolvedValue(
    create(TransitionUserRoleResponseSchema, {
      user: { ...STAFF_USER, role: UserRole.ADMIN },
    }),
  );
  const { onChanged } = renderMenu();

  await userEvent.click(radio('Admin'));
  await userEvent.click(saveButton());

  const request = vi.mocked(transitionUserRole).mock.calls[0]?.[0];
  expect(request?.userId?.value).toBe(STAFF_USER.id?.value);
  expect(request?.action).toEqual({ case: 'makeAdmin', value: {} });
  expect(onChanged).toHaveBeenCalledOnce();
});

it('asks a guest for a date from tomorrow on and sends the end of that day', async () => {
  vi.mocked(transitionUserRole).mockResolvedValue(
    create(TransitionUserRoleResponseSchema, { user: STAFF_USER }),
  );
  renderMenu();

  await userEvent.click(radio('Guest'));
  const date = screen.getByLabelText(/Access ends/);
  expect(saveButton().hasAttribute('disabled')).toBe(true);

  fireEvent.change(date, { target: { value: dayFromToday(0) } });
  expect(saveButton().hasAttribute('disabled')).toBe(true);

  const chosen = dayFromToday(7);
  fireEvent.change(date, { target: { value: chosen } });
  expect(saveButton().hasAttribute('disabled')).toBe(false);
  await userEvent.click(saveButton());

  const action = vi.mocked(transitionUserRole).mock.calls[0]?.[0].action;
  if (action?.case !== 'makeGuest' || !action.value.expiresAt) {
    throw new Error('expected a guest action with an expiry');
  }
  const [year = 0, month = 1, day = 1] = chosen.split('-').map(Number);
  expect(
    timestampDate(create(TimestampSchema, action.value.expiresAt)),
  ).toEqual(new Date(year, month - 1, day, 23, 59, 59));
});

it('shows it is busy and locks Cancel while saving', async () => {
  vi.mocked(transitionUserRole).mockReturnValue(new Promise(() => undefined));
  renderMenu();

  await userEvent.click(radio('Student'));
  await userEvent.click(saveButton());

  expect(saveButton().textContent).toBe('Saving…');
  expect(
    screen
      .getByRole('button', { name: 'Cancel', ...hidden })
      .hasAttribute('disabled'),
  ).toBe(true);
});

it('shows the server refusal, stays open and lets the admin try again', async () => {
  vi.mocked(transitionUserRole).mockRejectedValue(
    failure('RuleViolation', 'This user is already a STUDENT user'),
  );
  renderMenu();

  await userEvent.click(radio('Student'));
  await userEvent.click(saveButton());

  expect((await screen.findByRole('alert', hidden)).textContent).toBe(
    'This user is already a STUDENT user',
  );
  expect(screen.getByText('Change role for Sam Staff')).toBeTruthy();
  expect(saveButton().hasAttribute('disabled')).toBe(false);
});

it('explains that only admins can change roles', async () => {
  vi.mocked(transitionUserRole).mockRejectedValue(failure('PermissionDenied'));
  renderMenu();

  await userEvent.click(radio('Admin'));
  await userEvent.click(saveButton());

  expect((await screen.findByRole('alert', hidden)).textContent).toBe(
    'Only admins can change roles.',
  );
});

it('explains an unreachable server', async () => {
  vi.mocked(transitionUserRole).mockRejectedValue(failure('Unavailable'));
  renderMenu();

  await userEvent.click(radio('Admin'));
  await userEvent.click(saveButton());

  expect((await screen.findByRole('alert', hidden)).textContent).toBe(
    requestFailureMessage('unreachable'),
  );
});
