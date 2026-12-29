import { BadgeTone } from '@armada/ui-kit';
import { type User, UserRole, UserStatus } from '../gen/auth/v1/user_pb';

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.UNSPECIFIED]: 'Unknown',
  [UserRole.GUEST]: 'Guest',
  [UserRole.STUDENT]: 'Student',
  [UserRole.STAFF]: 'Staff',
  [UserRole.ADMIN]: 'Admin',
};

// Only admins stand out: they can change the system and everyone in it.
export const ROLE_TONES: Record<UserRole, BadgeTone> = {
  [UserRole.UNSPECIFIED]: BadgeTone.ERROR,
  [UserRole.GUEST]: BadgeTone.NEUTRAL,
  [UserRole.STUDENT]: BadgeTone.NEUTRAL,
  [UserRole.STAFF]: BadgeTone.NEUTRAL,
  [UserRole.ADMIN]: BadgeTone.INFO,
};

/** The roles an admin can give a user, from least to most access. */
export const ASSIGNABLE_ROLES: readonly UserRole[] = [
  UserRole.GUEST,
  UserRole.STUDENT,
  UserRole.STAFF,
  UserRole.ADMIN,
];

export const STATUS_LABELS: Record<UserStatus, string> = {
  [UserStatus.UNSPECIFIED]: 'Unknown',
  [UserStatus.ACTIVE]: 'Active',
  [UserStatus.SUSPENDED]: 'Suspended',
  [UserStatus.DELETED]: 'Deleted',
};

export const STATUS_TONES: Record<UserStatus, BadgeTone> = {
  [UserStatus.UNSPECIFIED]: BadgeTone.ERROR,
  [UserStatus.ACTIVE]: BadgeTone.SUCCESS,
  [UserStatus.SUSPENDED]: BadgeTone.ERROR,
  [UserStatus.DELETED]: BadgeTone.NEUTRAL,
};

/** The user's first and last name, or an empty string when they have neither. */
export function fullName(user: User): string {
  return `${user.firstName} ${user.lastName}`.trim();
}

/** What to call the user in a sentence: their name, or their email when they have none. */
export function displayName(user: User): string {
  return fullName(user) || user.email;
}
