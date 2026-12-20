import { expect, it } from 'vitest';

import { BadgeTone } from '../components/badge';
import { accountDetails, roleBadge, statusBadge } from './user-labels';

// The same shape as the enums each app generates.
enum UserRole {
  UNSPECIFIED = 0,
  GUEST = 1,
  STUDENT = 2,
  STAFF = 3,
  ADMIN = 4,
}

enum UserStatus {
  UNSPECIFIED = 0,
  ACTIVE = 1,
  SUSPENDED = 2,
  DELETED = 3,
}

it.each([
  [UserRole.UNSPECIFIED, 'Unknown', BadgeTone.ERROR],
  [UserRole.GUEST, 'Guest', BadgeTone.NEUTRAL],
  [UserRole.STUDENT, 'Student', BadgeTone.NEUTRAL],
  [UserRole.STAFF, 'Staff', BadgeTone.NEUTRAL],
  [UserRole.ADMIN, 'Admin', BadgeTone.INFO],
])('labels role %s as %s', (role, label, tone) => {
  expect(roleBadge(UserRole, role)).toEqual({ label, tone });
});

it.each([
  [UserStatus.UNSPECIFIED, 'Unknown', BadgeTone.ERROR],
  [UserStatus.ACTIVE, 'Active', BadgeTone.SUCCESS],
  [UserStatus.SUSPENDED, 'Suspended', BadgeTone.ERROR],
  [UserStatus.DELETED, 'Deleted', BadgeTone.NEUTRAL],
])('labels status %s as %s', (status, label, tone) => {
  expect(statusBadge(UserStatus, status)).toEqual({ label, tone });
});

it('leaves the status out of the account only when it is active', () => {
  const user = {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    role: UserRole.STAFF,
  };
  const enums = { UserRole, UserStatus };

  expect(
    accountDetails(enums, { ...user, status: UserStatus.ACTIVE }).status,
  ).toBeUndefined();
  expect(
    accountDetails(enums, { ...user, status: UserStatus.SUSPENDED }).status,
  ).toEqual({ label: 'Suspended', tone: BadgeTone.ERROR });
});
