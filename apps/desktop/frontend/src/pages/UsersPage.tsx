import * as React from 'react';
import { timestampDate } from '@bufbuild/protobuf/wkt';
import {
  Badge,
  BadgeTone,
  Button,
  type RequestFailure,
  Table,
  TableBody,
  TableCell,
  type TableColumn,
  TableColumnHeader,
  TableRow,
  TableSkeleton,
  TableSkeletonRows,
  Pagination,
  cn,
  pageWindow,
  requestFailureMessage,
  useTableColumns,
  useToast,
} from '@armada/ui-kit';
import { RoleCell } from '../components/RoleCell';
import { type User, UserRole, UserStatus } from '../gen/auth/v1/user_pb';
import { listUsers } from '../ipc/user';
import { useSession } from '../lib/session-context';
import { ROLE_LABELS } from '../lib/user-roles';
import { routePaths } from '../routes';

const STATUS_LABELS: Record<UserStatus, string> = {
  [UserStatus.UNSPECIFIED]: 'Unknown',
  [UserStatus.ACTIVE]: 'Active',
  [UserStatus.SUSPENDED]: 'Suspended',
  [UserStatus.DELETED]: 'Deleted',
};

const STATUS_TONES: Record<UserStatus, BadgeTone> = {
  [UserStatus.UNSPECIFIED]: BadgeTone.ERROR,
  [UserStatus.ACTIVE]: BadgeTone.SUCCESS,
  [UserStatus.SUSPENDED]: BadgeTone.ERROR,
  [UserStatus.DELETED]: BadgeTone.NEUTRAL,
};

const COLUMNS: readonly TableColumn[] = [
  { id: 'name', label: 'Name', width: 20, minWidth: 120 },
  { id: 'email', label: 'Email', width: 30, minWidth: 160 },
  { id: 'role', label: 'Role', width: 14, minWidth: 104 },
  { id: 'status', label: 'Account Status', width: 18, minWidth: 136 },
  { id: 'last-sign-in', label: 'Last sign-in', width: 18, minWidth: 128 },
];

const PAGE_SIZES = [10, 20, 50, 100] as const;
const DEFAULT_PAGE_SIZE = 10;

// A move to a table page, kept so a failed load can retry exactly that move.
interface PageMove {
  page: number;
  pageSize: number;
}

type State =
  | { kind: 'loading'; move: PageMove }
  | { kind: 'failed'; failure: RequestFailure; move: PageMove }
  | { kind: 'loaded' };

// The backend's exception class name arrives as the error's name.
function classifyFailure(error: unknown): RequestFailure {
  if (!(error instanceof Error)) return 'other';
  if (error.name === 'SignInRequired') return 'signed-out';
  if (error.name === 'Unavailable' || error.name === 'ServerNotConfigured') {
    return 'unreachable';
  }
  return 'other';
}

function formatDay(date: Date): string {
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function lastSignIn(user: User): string {
  return user.lastLoginAt
    ? formatDay(timestampDate(user.lastLoginAt))
    : 'Never';
}

function fullName(user: User): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

// Names the guest's last day too, since a change to only that day leaves the role badge as it was.
function roleChangedMessage(user: User, ownAccount: boolean): string {
  const role =
    user.role === UserRole.GUEST && user.expiresAt
      ? `a guest until ${formatDay(timestampDate(user.expiresAt))}`
      : ROLE_LABELS[user.role];
  if (ownAccount) return `Your role is now ${role}. Sign in again to continue.`;
  return `${fullName(user) || user.email} is now ${role}.`;
}

export function UsersPage() {
  // Server paging: every user loaded so far, and whether the server has more.
  const [users, setUsers] = React.useState<User[]>([]);
  const [hasMore, setHasMore] = React.useState(true);
  const usersRef = React.useRef<User[]>([]);
  const nextPageTokenRef = React.useRef('');
  const hasMoreRef = React.useRef(true);

  const columns = useTableColumns(COLUMNS);
  const { session, signOut } = useSession();
  const { toast } = useToast();
  // A hint for what to show; the server refuses a role change from anyone but an admin.
  const isAdmin = session?.roles.includes(UserRole.ADMIN) ?? false;
  const isOwnAccount = (user: User) =>
    session !== null &&
    user.email.toLowerCase() === session.email.toLowerCase();

  const replaceUser = (updated: User) => {
    usersRef.current = usersRef.current.map((user) =>
      user.id?.value === updated.id?.value ? updated : user,
    );
    setUsers(usersRef.current);
    const ownAccount = isOwnAccount(updated);
    toast(roleChangedMessage(updated, ownAccount), { tone: BadgeTone.SUCCESS });
    // The server has ended your sessions, so the admin controls must go now, not at the next call.
    if (ownAccount) void signOut().catch(() => undefined);
  };

  // Table paging over the loaded users; it never reaches the server.
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [state, setState] = React.useState<State>({
    kind: 'loading',
    move: { page: 1, pageSize: DEFAULT_PAGE_SIZE },
  });

  // Fetches server pages until count users are loaded or the server has no more. Refs carry the
  // latest list and token between fetches, so the loop never reads stale state.
  const loadUntil = React.useCallback(async (count: number) => {
    while (usersRef.current.length < count && hasMoreRef.current) {
      const response = await listUsers({
        page: { pageToken: nextPageTokenRef.current },
      });
      usersRef.current = [...usersRef.current, ...response.users];
      nextPageTokenRef.current = response.page?.nextPageToken ?? '';
      hasMoreRef.current = nextPageTokenRef.current !== '';
      setUsers(usersRef.current);
      setHasMore(hasMoreRef.current);
    }
    return usersRef.current.length;
  }, []);

  // Lands on the page asked for, or the last page with rows when the server ran out first.
  const finishMove = React.useCallback(
    (move: PageMove) => {
      loadUntil(move.page * move.pageSize)
        .then((loaded) => {
          const lastPage = Math.max(1, Math.ceil(loaded / move.pageSize));
          setPageSize(move.pageSize);
          setPage(Math.min(move.page, lastPage));
          setState({ kind: 'loaded' });
        })
        .catch((error: unknown) => {
          setState({ kind: 'failed', failure: classifyFailure(error), move });
        });
    },
    [loadUntil],
  );

  React.useEffect(() => {
    finishMove({ page: 1, pageSize: DEFAULT_PAGE_SIZE });
  }, [finishMove]);

  const moveTo = (move: PageMove) => {
    const target = pageWindow({
      ...move,
      loadedCount: usersRef.current.length,
      hasMore: hasMoreRef.current,
    });
    if (!target.needsLoad) {
      setPageSize(move.pageSize);
      setPage(move.page);
      setState({ kind: 'loaded' });
      return;
    }
    setState({ kind: 'loading', move });
    finishMove(move);
  };

  const shown = pageWindow({
    page,
    pageSize,
    loadedCount: users.length,
    hasMore,
  });
  const loadingPage = state.kind === 'loading' && users.length > 0;
  const loadingFirst = state.kind === 'loading' && users.length === 0;

  return (
    // The page fills the window and only the table scrolls, so the heading, paging controls
    // and any alert below stay in view however many rows a page holds.
    <div className="flex h-full flex-col gap-6">
      <h1 className="text-3xl font-bold">{routePaths.users.label}</h1>

      {(loadingFirst || users.length > 0) && (
        <Pagination
          // Holds its place during the first load, so the table does not drop when it appears.
          className={cn(loadingFirst && 'invisible')}
          page={page}
          pageSize={pageSize}
          pageSizeOptions={PAGE_SIZES}
          rangeStart={shown.start + 1}
          rangeEnd={shown.end}
          loadedCount={users.length}
          hasMore={hasMore}
          hasPrevious={shown.hasPrevious}
          hasNext={shown.hasNext}
          busy={loadingFirst || loadingPage}
          onPrevious={() => moveTo({ page: page - 1, pageSize })}
          onNext={() => moveTo({ page: page + 1, pageSize })}
          // The first row on screen stays on screen when the size changes.
          onPageSizeChange={(size) =>
            moveTo({ page: Math.floor(shown.start / size) + 1, pageSize: size })
          }
        />
      )}

      {loadingFirst && (
        <TableSkeleton
          columns={columns}
          rows={state.move.pageSize}
          label="Loading users"
          className="flex min-h-0 flex-col"
        />
      )}

      {users.length > 0 && (
        <Table
          aria-label="Users"
          columns={columns}
          containerClassName="min-h-0"
        >
          <TableColumnHeader className="sticky top-0" />
          <TableBody>
            {loadingPage ? (
              <TableSkeletonRows
                rows={state.move.pageSize}
                columns={COLUMNS.length}
              />
            ) : (
              users.slice(shown.start, shown.end).map((user) => (
                <TableRow key={user.id?.value ?? user.email}>
                  <TableCell
                    className="font-medium"
                    error={fullName(user) ? undefined : 'No name'}
                  >
                    {fullName(user)}
                  </TableCell>
                  <TableCell error={user.email ? undefined : 'No email'}>
                    {user.email}
                  </TableCell>
                  <TableCell>
                    <RoleCell
                      user={user}
                      editable={isAdmin}
                      isOwnAccount={isOwnAccount(user)}
                      onChanged={replaceUser}
                    />
                  </TableCell>
                  <TableCell>
                    <Badge tone={STATUS_TONES[user.status]}>
                      {STATUS_LABELS[user.status]}
                    </Badge>
                  </TableCell>
                  <TableCell>{lastSignIn(user)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      )}

      {state.kind === 'loaded' && users.length === 0 && <p>No users yet.</p>}

      {state.kind === 'failed' && (
        <div role="alert" className="flex flex-col gap-3">
          <p>{requestFailureMessage(state.failure)}</p>
          <Button onClick={() => moveTo(state.move)}>Retry</Button>
        </div>
      )}
    </div>
  );
}
