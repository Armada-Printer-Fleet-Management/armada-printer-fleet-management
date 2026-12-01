import type { BadgeTone, RequestFailure } from '@armada/ui-kit';

import { UserRole, UserStatus } from '../gen/auth/v1/user_pb';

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

// The backend's domain errors arrive named after their Python class.
const FAILURES: Record<string, RequestFailure> = {
  SignInRequired: 'signed-out',
  NotAllowed: 'not-allowed',
  Unavailable: 'unreachable',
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

export function ipcFailure(error: unknown): RequestFailure {
  return (error instanceof Error && FAILURES[error.name]) || 'other';
}
