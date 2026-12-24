import { BadgeTone } from '@armada/ui-kit';
import { UserRole } from '../gen/auth/v1/user_pb';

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
