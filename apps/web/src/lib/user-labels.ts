import { UserRole, UserStatus } from '@armada/api-client';
import type { BadgeTone } from '@armada/ui-kit';

// One entry per value, never a numeric comparison: roles are not ordered by access.
const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.UNSPECIFIED]: 'Unknown role',
  [UserRole.GUEST]: 'Guest',
  [UserRole.STUDENT]: 'Student',
  [UserRole.STAFF]: 'Staff',
  [UserRole.ADMIN]: 'Administrator',
};

const STATUSES: Record<UserStatus, { label: string; tone: BadgeTone }> = {
  [UserStatus.UNSPECIFIED]: { label: 'Unknown status', tone: 'neutral' },
  [UserStatus.ACTIVE]: { label: 'Account active', tone: 'success' },
  [UserStatus.SUSPENDED]: { label: 'Account suspended', tone: 'warning' },
  [UserStatus.DELETED]: { label: 'Account deleted', tone: 'error' },
};

export function roleLabel(role: UserRole): string {
  return ROLE_LABELS[role];
}

export function statusBadge(status: UserStatus): {
  label: string;
  tone: BadgeTone;
} {
  return STATUSES[status];
}
