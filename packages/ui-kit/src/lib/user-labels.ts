import { BadgeTone } from '../components/badge';

export interface UserLabel {
  label: string;
  tone: BadgeTone;
}

type UserRoleName = 'UNSPECIFIED' | 'GUEST' | 'STUDENT' | 'STAFF' | 'ADMIN';
type UserStatusName = 'UNSPECIFIED' | 'ACTIVE' | 'SUSPENDED' | 'DELETED';

const UNKNOWN: UserLabel = { label: 'Unknown', tone: BadgeTone.ERROR };

// Only admins stand out: they can change the system and everyone in it.
const ROLES: Record<UserRoleName, UserLabel> = {
  UNSPECIFIED: UNKNOWN,
  GUEST: { label: 'Guest', tone: BadgeTone.NEUTRAL },
  STUDENT: { label: 'Student', tone: BadgeTone.NEUTRAL },
  STAFF: { label: 'Staff', tone: BadgeTone.NEUTRAL },
  ADMIN: { label: 'Admin', tone: BadgeTone.INFO },
};

const STATUSES: Record<UserStatusName, UserLabel> = {
  UNSPECIFIED: UNKNOWN,
  ACTIVE: { label: 'Active', tone: BadgeTone.SUCCESS },
  SUSPENDED: { label: 'Suspended', tone: BadgeTone.ERROR },
  DELETED: { label: 'Deleted', tone: BadgeTone.NEUTRAL },
};

function labelOf<Name extends string, Value extends number>(
  labels: Record<Name, UserLabel>,
  values: Record<Name, Value>,
  value: Value,
): UserLabel {
  const name = (Object.keys(labels) as Name[]).find(
    (key) => values[key] === value,
  );
  return name ? labels[name] : UNKNOWN;
}

/** How a role reads on screen. Each app passes its own generated UserRole enum first. */
export function roleBadge<Role extends number>(
  roles: Record<UserRoleName, Role>,
  role: Role,
): UserLabel {
  return labelOf(ROLES, roles, role);
}

/** How an account status reads on screen. Each app passes its own generated UserStatus enum. */
export function statusBadge<Status extends number>(
  statuses: Record<UserStatusName, Status>,
  status: Status,
): UserLabel {
  return labelOf(STATUSES, statuses, status);
}

export interface AccountDetails {
  firstName: string;
  lastName: string;
  email: string;
  role: UserLabel;
  /** Set only when the account is not active, since active is what people expect. */
  status?: UserLabel;
}

/** What the account menu shows of a user message, from the app's own generated enums. */
export function accountDetails<Role extends number, Status extends number>(
  enums: {
    UserRole: Record<UserRoleName, Role>;
    UserStatus: Record<UserStatusName, Status>;
  },
  user: {
    firstName: string;
    lastName: string;
    email: string;
    role: Role;
    status: Status;
  },
): AccountDetails {
  return {
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: roleBadge(enums.UserRole, user.role),
    status:
      user.status === enums.UserStatus.ACTIVE
        ? undefined
        : statusBadge(enums.UserStatus, user.status),
  };
}
