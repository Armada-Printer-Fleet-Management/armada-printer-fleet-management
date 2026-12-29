// @vitest-environment jsdom

import { create, type MessageInitShape } from '@bufbuild/protobuf';
import { timestampFromDate } from '@bufbuild/protobuf/wkt';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';

import { ToastProvider, requestFailureMessage } from '@armada/ui-kit';
import { UserRole, UserSchema, UserStatus } from '../gen/auth/v1/user_pb';
import { CurrentSessionSchema } from '../gen/desktop/v1/current_session_pb';
import {
  ListUsersResponseSchema,
  TransitionUserRoleResponseSchema,
} from '../gen/server/v1/user_service_pb';
import {
  openRoleMenu,
  stubPopovers,
  unstubPopovers,
} from '../components/role-menu-testing';
import { session, signOut } from '../ipc/session';
import { listUsers, transitionUserRole } from '../ipc/user';
import { SessionProvider } from '../lib/session-context';
import { UsersPage } from './UsersPage';

vi.mock('../ipc/user', () => ({
  listUsers: vi.fn(),
  transitionUserRole: vi.fn(),
}));
vi.mock('../ipc/session', () => ({ session: vi.fn(), signOut: vi.fn() }));

beforeAll(stubPopovers);
afterAll(unstubPopovers);

// Nobody is signed in unless a test says so, which leaves the page read-only.
beforeEach(() => {
  vi.mocked(session).mockResolvedValue(create(CurrentSessionSchema, {}));
});

afterEach(() => {
  cleanup();
  vi.mocked(listUsers).mockReset();
  vi.mocked(transitionUserRole).mockReset();
  vi.mocked(session).mockReset();
  vi.mocked(signOut).mockReset();
});

function renderPage() {
  render(
    <ToastProvider>
      <SessionProvider>
        <UsersPage />
      </SessionProvider>
    </ToastProvider>,
  );
}

function signedInAs(roles: UserRole[], email = 'me@example.edu') {
  vi.mocked(session).mockResolvedValue(
    create(CurrentSessionSchema, {
      session: { email, firstName: 'Me', lastName: 'Admin', roles },
    }),
  );
}

function user(init: MessageInitShape<typeof UserSchema>) {
  return create(UserSchema, {
    firstName: 'An',
    lastName: 'Operator',
    role: UserRole.STAFF,
    status: UserStatus.ACTIVE,
    ...init,
  });
}

function page(
  users: ReturnType<typeof user>[],
  nextPageToken = '',
): ReturnType<typeof create<typeof ListUsersResponseSchema>> {
  return create(ListUsersResponseSchema, { users, page: { nextPageToken } });
}

function failure(name: string): Error {
  const error = new Error('backend error');
  error.name = name;
  return error;
}

it('says so when there are no users', async () => {
  vi.mocked(listUsers).mockResolvedValue(page([]));
  renderPage();

  expect(await screen.findByText('No users yet.')).toBeTruthy();
  expect(screen.queryByRole('table')).toBeNull();
});

it('explains an unreachable server and loads on retry', async () => {
  vi.mocked(listUsers)
    .mockRejectedValueOnce(failure('Unavailable'))
    .mockResolvedValueOnce(page([user({ email: 'back@example.edu' })]));
  renderPage();

  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain(requestFailureMessage('unreachable'));
  await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

  expect(await screen.findByText('back@example.edu')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('shows readable labels, a badge for every status, and never-signed-in users', async () => {
  vi.mocked(listUsers).mockResolvedValue(
    page([
      user({
        email: 'active@example.edu',
        role: UserRole.ADMIN,
        lastLoginAt: timestampFromDate(new Date(2026, 9, 1, 9, 0)),
      }),
      user({
        email: 'suspended@example.edu',
        role: UserRole.STUDENT,
        status: UserStatus.SUSPENDED,
      }),
      user({ email: 'deleted@example.edu', status: UserStatus.DELETED }),
    ]),
  );
  renderPage();

  const active = (await screen.findByText('active@example.edu')).closest('tr');
  const suspended = screen.getByText('suspended@example.edu').closest('tr');
  const deleted = screen.getByText('deleted@example.edu').closest('tr');
  if (!active || !suspended || !deleted) throw new Error('rows not rendered');

  expect(within(active).getByText('Admin')).toBeTruthy();
  expect(within(active).getByText('Active').className).toContain(
    'text-success',
  );
  expect(within(active).queryByText('Never')).toBeNull();
  expect(within(suspended).getByText('Student')).toBeTruthy();
  expect(within(suspended).getByText('Suspended').className).toContain(
    'text-error',
  );
  expect(within(suspended).getByText('Never')).toBeTruthy();
  expect(within(deleted).getByText('Deleted').className).toContain(
    'bg-secondary',
  );
});

it('shows the day of the last sign-in without a time', async () => {
  const signedIn = new Date(2026, 9, 1, 9, 41);
  vi.mocked(listUsers).mockResolvedValue(
    page([
      user({
        email: 'a@example.edu',
        lastLoginAt: timestampFromDate(signedIn),
      }),
    ]),
  );
  renderPage();

  const row = (await screen.findByText('a@example.edu')).closest('tr');
  const shown = row?.lastElementChild?.textContent;
  // Compared in the machine's own locale, which decides the order and the month's name.
  expect(shown).toBe(
    signedIn.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  );
  expect(shown).not.toContain('41');
});

it('names the status column Account Status', async () => {
  vi.mocked(listUsers).mockResolvedValue(page([user({ email: 'a@b.edu' })]));
  renderPage();

  expect(
    await screen.findByRole('columnheader', { name: 'Account Status' }),
  ).toBeTruthy();
  expect(screen.queryByRole('columnheader', { name: 'Status' })).toBeNull();
});

type Page = ReturnType<typeof page>;

// A request the test resolves itself, so it can look at the page while it waits.
function pending() {
  let resolve: (value: Page) => void = () => undefined;
  const promise = new Promise<Page>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

it('shows a table skeleton while the first page loads', async () => {
  const first = pending();
  vi.mocked(listUsers).mockReturnValueOnce(first.promise);
  renderPage();

  expect(screen.getByRole('status').textContent).toContain('Loading users');
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByText('Loading users…')).toBeNull();

  first.resolve(page([user({ email: 'first@example.edu' })]));

  expect(await screen.findByText('first@example.edu')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
});

it('shows the skeleton again while a retry loads', async () => {
  const retry = pending();
  vi.mocked(listUsers)
    .mockRejectedValueOnce(failure('Unavailable'))
    .mockReturnValueOnce(retry.promise);
  renderPage();
  await userEvent.click(
    within(await screen.findByRole('alert')).getByRole('button', {
      name: 'Retry',
    }),
  );

  expect(screen.getByRole('status').textContent).toContain('Loading users');

  retry.resolve(page([user({ email: 'back@example.edu' })]));

  expect(await screen.findByText('back@example.edu')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
});

// count users, emailed u<from>@ … u<from + count - 1>@, so each table page's rows are known.
function users(count: number, from = 1) {
  return Array.from({ length: count }, (_, index) =>
    user({ email: `u${from + index}@example.edu` }),
  );
}

function nextButton() {
  return screen.getByRole('button', { name: 'Next' });
}

it('moves between loaded pages without asking the server again', async () => {
  vi.mocked(listUsers).mockResolvedValueOnce(page(users(50)));
  renderPage();
  await screen.findByText('u1@example.edu');

  await userEvent.click(nextButton());
  expect(screen.getByText('u11@example.edu')).toBeTruthy();
  expect(screen.queryByText('u1@example.edu')).toBeNull();

  await userEvent.click(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.getByText('u1@example.edu')).toBeTruthy();
  expect(vi.mocked(listUsers)).toHaveBeenCalledOnce();
});

it('fetches the next server page once when a table page goes past what is loaded', async () => {
  const next = pending();
  vi.mocked(listUsers)
    .mockResolvedValueOnce(page(users(10), 'p2'))
    .mockReturnValueOnce(next.promise);
  renderPage();
  await screen.findByText('u1@example.edu');

  await userEvent.click(nextButton());

  expect(vi.mocked(listUsers)).toHaveBeenLastCalledWith({
    page: { pageToken: 'p2' },
  });
  expect(screen.queryByText('u1@example.edu')).toBeNull();
  expect(screen.getAllByRole('row')).toHaveLength(1);
  expect(nextButton().hasAttribute('disabled')).toBe(true);
  expect(
    screen.getByRole('button', { name: 'Previous' }).hasAttribute('disabled'),
  ).toBe(true);

  next.resolve(page(users(10, 11)));

  expect(await screen.findByText('u11@example.edu')).toBeTruthy();
  expect(vi.mocked(listUsers)).toHaveBeenCalledTimes(2);
});

it('fetches server pages until a large table page is full', async () => {
  vi.mocked(listUsers)
    .mockResolvedValueOnce(page(users(30), 'p2'))
    .mockResolvedValueOnce(page(users(30, 31), 'p3'))
    .mockResolvedValueOnce(page(users(50, 61)));
  renderPage();
  await screen.findByText('u1@example.edu');

  await userEvent.selectOptions(screen.getByLabelText('Rows per page'), '100');

  expect(await screen.findByText('Showing 1–100 of 110')).toBeTruthy();
  expect(vi.mocked(listUsers)).toHaveBeenCalledTimes(3);
});

it('keeps the first row on screen when the page size changes', async () => {
  vi.mocked(listUsers).mockResolvedValueOnce(page(users(50)));
  renderPage();
  await screen.findByText('u1@example.edu');
  await userEvent.click(nextButton());
  await userEvent.click(nextButton());
  expect(screen.getByText('Showing 21–30 of 50')).toBeTruthy();

  await userEvent.selectOptions(screen.getByLabelText('Rows per page'), '20');

  expect(screen.getByText('Showing 21–40 of 50')).toBeTruthy();
  expect(screen.getByText('Page 2')).toBeTruthy();
});

it('stays put and stops offering Next when the server has nothing more', async () => {
  vi.mocked(listUsers)
    .mockResolvedValueOnce(page(users(10), 'p2'))
    .mockResolvedValueOnce(page([]));
  renderPage();
  await screen.findByText('u1@example.edu');

  await userEvent.click(nextButton());

  expect(await screen.findByText('u1@example.edu')).toBeTruthy();
  expect(screen.getByText('Page 1')).toBeTruthy();
  expect(nextButton().hasAttribute('disabled')).toBe(true);
});

it('keeps the current rows when a page fails to load, and retries that move', async () => {
  vi.mocked(listUsers)
    .mockResolvedValueOnce(page(users(10), 'p2'))
    .mockRejectedValueOnce(failure('Unavailable'))
    .mockResolvedValueOnce(page(users(10, 11)));
  renderPage();
  await screen.findByText('u1@example.edu');

  await userEvent.click(nextButton());

  const alert = await screen.findByRole('alert');
  expect(screen.getByText('u1@example.edu')).toBeTruthy();
  await userEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

  expect(await screen.findByText('u11@example.edu')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(vi.mocked(listUsers)).toHaveBeenLastCalledWith({
    page: { pageToken: 'p2' },
  });
});

it('clears the failure once the operator moves to a loaded page', async () => {
  vi.mocked(listUsers)
    .mockResolvedValueOnce(page(users(20), 'p2'))
    .mockRejectedValueOnce(failure('Unavailable'));
  renderPage();
  await screen.findByText('u1@example.edu');
  await userEvent.click(nextButton());
  await userEvent.click(nextButton());
  await screen.findByRole('alert');

  await userEvent.click(screen.getByRole('button', { name: 'Previous' }));

  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('u1@example.edu')).toBeTruthy();
});

function columnWidths() {
  return Array.from(screen.getByRole('table').querySelectorAll('col')).map(
    (col) => col.style.width,
  );
}

// jsdom lays nothing out, so the table is given a width to resize within.
function widenNameColumn() {
  const before = columnWidths();
  vi.spyOn(screen.getByRole('table'), 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 1000, 400),
  );
  fireEvent.keyDown(
    screen.getByRole('separator', { name: 'Resize Name column' }),
    { key: 'ArrowRight' },
  );
  const after = columnWidths();
  expect(after).not.toEqual(before);
  return after;
}

it('keeps the column widths when moving to the next page', async () => {
  vi.mocked(listUsers).mockResolvedValueOnce(page(users(20)));
  renderPage();
  await screen.findByText('u1@example.edu');
  const resized = widenNameColumn();

  await userEvent.click(nextButton());

  expect(screen.getByText('u11@example.edu')).toBeTruthy();
  expect(columnWidths()).toEqual(resized);
});

it('keeps the column widths while a page loads and once it arrives', async () => {
  const next = pending();
  vi.mocked(listUsers)
    .mockResolvedValueOnce(page(users(10), 'p2'))
    .mockReturnValueOnce(next.promise);
  renderPage();
  await screen.findByText('u1@example.edu');
  const resized = widenNameColumn();

  await userEvent.click(nextButton());
  expect(screen.queryByText('u1@example.edu')).toBeNull();
  expect(columnWidths()).toEqual(resized);

  next.resolve(page(users(10, 11)));
  expect(await screen.findByText('u11@example.edu')).toBeTruthy();
  expect(columnWidths()).toEqual(resized);
});

// Changing a role

// The role menu is a popover, which jsdom keeps display: none, so queries include hidden elements.
const hidden = { hidden: true };

function roleButtons() {
  return screen.queryAllByRole('button', { name: /: change role for / });
}

it('makes each role badge a button that opens the role menu for admins', async () => {
  signedInAs([UserRole.ADMIN, UserRole.STAFF]);
  vi.mocked(listUsers).mockResolvedValue(
    page([user({ email: 'a@example.edu', firstName: 'Ana', lastName: 'Lee' })]),
  );
  renderPage();

  const badge = await screen.findByRole('button', {
    name: 'Staff: change role for Ana Lee',
  });
  openRoleMenu(badge);

  expect(screen.getByText('Change role for Ana Lee')).toBeTruthy();
  expect(
    screen.getByRole('radio', { name: 'Staff (current)', ...hidden }),
  ).toBeTruthy();
});

it('shows staff a plain role badge', async () => {
  signedInAs([UserRole.STAFF]);
  vi.mocked(listUsers).mockResolvedValue(page(users(3)));
  renderPage();
  await screen.findByText('u1@example.edu');

  expect(vi.mocked(session)).toHaveBeenCalled();
  expect(within(rowOf('u1@example.edu')).getByText('Staff')).toBeTruthy();
  expect(roleButtons()).toHaveLength(0);
});

it.each([
  ['nobody is signed in', () => undefined],
  [
    'the session cannot be read',
    () => vi.mocked(session).mockRejectedValue(failure('Unavailable')),
  ],
])('shows a plain role badge when %s', async (_, arrange) => {
  arrange();
  vi.mocked(listUsers).mockResolvedValue(page(users(3)));
  renderPage();
  await screen.findByText('u1@example.edu');

  expect(within(rowOf('u1@example.edu')).getByText('Staff')).toBeTruthy();
  expect(roleButtons()).toHaveLength(0);
});

const STUDENT = user({
  id: { value: '0b6f1c1e-0000-4000-8000-000000000001' },
  email: 'student@example.edu',
  firstName: 'Sky',
  lastName: 'Student',
  role: UserRole.STUDENT,
});
const OTHER = user({
  id: { value: '0b6f1c1e-0000-4000-8000-000000000002' },
  email: 'other@example.edu',
  role: UserRole.STUDENT,
});

function rowOf(email: string) {
  const row = screen.getByText(email).closest('tr');
  if (!row) throw new Error(`no row for ${email}`);
  return row;
}

// An admin makes the student staff through the role menu, and the server agrees.
async function makeStudentStaff() {
  signedInAs([UserRole.ADMIN]);
  vi.mocked(listUsers).mockResolvedValue(page([STUDENT, OTHER]));
  vi.mocked(transitionUserRole).mockResolvedValue(
    create(TransitionUserRoleResponseSchema, {
      user: { ...STUDENT, role: UserRole.STAFF },
    }),
  );
  renderPage();
  openRoleMenu(
    await screen.findByRole('button', {
      name: 'Student: change role for Sky Student',
    }),
  );
  await userEvent.click(
    screen.getByRole('radio', { name: 'Staff', ...hidden }),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Save role', ...hidden }),
  );
}

it('shows the new role on that row only', async () => {
  await makeStudentStaff();

  expect(
    await within(rowOf('student@example.edu')).findByText('Staff'),
  ).toBeTruthy();
  expect(within(rowOf('other@example.edu')).getByText('Student')).toBeTruthy();
});

it('closes the role menu once the role is changed', async () => {
  await makeStudentStaff();

  await within(rowOf('student@example.edu')).findByText('Staff');
  expect(screen.queryByText('Change role for Sky Student')).toBeNull();
});

it('does not reload the users after a change', async () => {
  await makeStudentStaff();

  await within(rowOf('student@example.edu')).findByText('Staff');
  expect(vi.mocked(listUsers)).toHaveBeenCalledOnce();
});

it('warns only on the signed-in admin’s own account, whatever its case', async () => {
  signedInAs([UserRole.ADMIN], 'Me@Example.edu');
  vi.mocked(listUsers).mockResolvedValue(
    page([
      user({ email: 'me@example.edu', firstName: 'Me', lastName: 'Admin' }),
      STUDENT,
    ]),
  );
  renderPage();
  const warning = /This is your own account/;

  openRoleMenu(
    await screen.findByRole('button', {
      name: 'Staff: change role for Me Admin',
    }),
  );
  expect(screen.getByText(warning)).toBeTruthy();

  openRoleMenu(
    screen.getByRole('button', {
      name: 'Student: change role for Sky Student',
    }),
  );
  expect(screen.getAllByText(warning)).toHaveLength(1);
  expect(
    within(
      screen.getByText('Change role for Sky Student').closest('form') ??
        document.body,
    ).queryByText(warning),
  ).toBeNull();
});

it('confirms the new role in a message', async () => {
  await makeStudentStaff();

  expect(await screen.findByText('Sky Student is now Staff.')).toBeTruthy();
});

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function dateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

it('names the new last day when only a guest’s end date changes', async () => {
  const guest = user({
    id: { value: '0b6f1c1e-0000-4000-8000-000000000003' },
    email: 'guest@example.edu',
    firstName: 'Gale',
    lastName: 'Guest',
    role: UserRole.GUEST,
    expiresAt: timestampFromDate(daysFromNow(10)),
  });
  const newLastDay = daysFromNow(20);
  signedInAs([UserRole.ADMIN]);
  vi.mocked(listUsers).mockResolvedValue(page([guest]));
  vi.mocked(transitionUserRole).mockResolvedValue(
    create(TransitionUserRoleResponseSchema, {
      user: { ...guest, expiresAt: timestampFromDate(newLastDay) },
    }),
  );
  renderPage();
  openRoleMenu(
    await screen.findByRole('button', {
      name: 'Guest: change role for Gale Guest',
    }),
  );

  fireEvent.change(screen.getByLabelText('Access ends'), {
    target: { value: dateInputValue(newLastDay) },
  });
  await userEvent.click(
    screen.getByRole('button', { name: 'Save role', ...hidden }),
  );

  const day = newLastDay.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  expect(
    await screen.findByText(
      `Gale Guest is now a guest. Their account will be disabled automatically after ${day}.`,
    ),
  ).toBeTruthy();
});

it('signs you out at once after you change your own role', async () => {
  const me = user({
    id: { value: '0b6f1c1e-0000-4000-8000-000000000004' },
    email: 'me@example.edu',
    firstName: 'Me',
    lastName: 'Admin',
    role: UserRole.ADMIN,
  });
  signedInAs([UserRole.ADMIN], 'me@example.edu');
  vi.mocked(signOut).mockResolvedValue(create(CurrentSessionSchema, {}));
  vi.mocked(listUsers).mockResolvedValue(page([me, STUDENT]));
  vi.mocked(transitionUserRole).mockResolvedValue(
    create(TransitionUserRoleResponseSchema, {
      user: { ...me, role: UserRole.STAFF },
    }),
  );
  renderPage();
  openRoleMenu(
    await screen.findByRole('button', {
      name: 'Admin: change role for Me Admin',
    }),
  );

  await userEvent.click(
    screen.getByRole('radio', { name: 'Staff', ...hidden }),
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Save role', ...hidden }),
  );

  expect(
    await screen.findByText(
      'Your role is now Staff. Sign in again to continue.',
    ),
  ).toBeTruthy();
  expect(signOut).toHaveBeenCalledOnce();
  await waitFor(() =>
    expect(
      screen.queryByRole('button', {
        name: 'Student: change role for Sky Student',
      }),
    ).toBeNull(),
  );
});
