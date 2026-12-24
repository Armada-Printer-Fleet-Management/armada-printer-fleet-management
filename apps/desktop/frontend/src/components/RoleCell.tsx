import * as React from 'react';
import type { MessageInitShape } from '@bufbuild/protobuf';
import { timestampDate, timestampFromDate } from '@bufbuild/protobuf/wkt';
import {
  Badge,
  BadgeTone,
  Button,
  ButtonVariant,
  Callout,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  SegmentedControl,
  requestFailureMessage,
} from '@armada/ui-kit';
import { type User, UserRole } from '../gen/auth/v1/user_pb';
import { type TransitionUserRoleRequestSchema } from '../gen/server/v1/user_service_pb';
import { transitionUserRole } from '../ipc/user';
import { ROLE_LABELS, ROLE_TONES } from '../lib/user-roles';

type RoleKey = 'guest' | 'student' | 'staff' | 'admin';

const ROLE_KEYS: Record<RoleKey, UserRole> = {
  guest: UserRole.GUEST,
  student: UserRole.STUDENT,
  staff: UserRole.STAFF,
  admin: UserRole.ADMIN,
};

function roleKey(role: UserRole): RoleKey | undefined {
  return (Object.keys(ROLE_KEYS) as RoleKey[]).find(
    (key) => ROLE_KEYS[key] === role,
  );
}

// A date input's value, YYYY-MM-DD, in local time.
function dateInputValue(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function tomorrow(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return dateInputValue(date);
}

// Access lasts through the whole of the chosen day, in the admin's time zone.
function endOfDay(value: string): Date {
  const [year = 0, month = 1, day = 1] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 23, 59, 59);
}

function roleAction(
  key: RoleKey,
  expiry: string,
): MessageInitShape<typeof TransitionUserRoleRequestSchema>['action'] {
  switch (key) {
    case 'guest':
      return {
        case: 'makeGuest',
        value: { expiresAt: timestampFromDate(endOfDay(expiry)) },
      };
    case 'student':
      return { case: 'makeStudent', value: {} };
    case 'staff':
      return { case: 'makeStaff', value: {} };
    case 'admin':
      return { case: 'makeAdmin', value: {} };
  }
}

// The backend's exception class name arrives as the error's name.
function failureMessage(error: unknown): string {
  if (!(error instanceof Error)) return requestFailureMessage('other');
  switch (error.name) {
    case 'RuleViolation':
      return error.message;
    case 'PermissionDenied':
      return 'Only admins can change roles.';
    case 'SignInRequired':
      return requestFailureMessage('signed-out');
    case 'Unavailable':
    case 'ServerNotConfigured':
      return requestFailureMessage('unreachable');
    default:
      return requestFailureMessage('other');
  }
}

// Why Save is unavailable, or null when the choice can be saved. Date strings in YYYY-MM-DD order
// compare as dates.
function saveHint(
  name: string,
  user: User,
  choice: { key: RoleKey | undefined; expiry: string },
  current: { key: RoleKey | undefined; expiry: string },
): string | null {
  if (choice.key === undefined) return 'Choose a role.';
  const isGuest = choice.key === 'guest';
  if (isGuest && choice.expiry === '') {
    return 'Choose the last day of their access.';
  }
  if (isGuest && choice.expiry < tomorrow()) {
    return 'Choose a day from tomorrow on.';
  }
  if (choice.key !== current.key) return null;
  if (!isGuest) {
    return `${name} is already ${ROLE_LABELS[user.role]}. Choose a different role to save.`;
  }
  if (choice.expiry === current.expiry) {
    return `${name} is already a guest until this day. Choose another day or role to save.`;
  }
  return null;
}

function displayName(user: User): string {
  return `${user.firstName} ${user.lastName}`.trim() || user.email;
}

export interface RoleCellProps {
  user: User;
  /** Shows the role as a button that opens the role menu. Only admins may change roles. */
  editable: boolean;
  /** The signed-in operator's own account: saving ends their session. */
  isOwnAccount: boolean;
  onChanged: (user: User) => void;
}

/** A user's role badge. For admins it opens a menu, anchored to it, to give the user a new role. */
export function RoleCell({
  user,
  editable,
  isOwnAccount,
  onChanged,
}: RoleCellProps) {
  const badge = (
    <Badge tone={ROLE_TONES[user.role]}>{ROLE_LABELS[user.role]}</Badge>
  );
  if (!editable) return badge;
  return (
    <RoleMenu user={user} isOwnAccount={isOwnAccount} onChanged={onChanged}>
      {badge}
    </RoleMenu>
  );
}

function RoleMenu({
  user,
  isOwnAccount,
  onChanged,
  children,
}: Omit<RoleCellProps, 'editable'> & { children: React.ReactNode }) {
  const id = React.useId();
  const hintId = `role-hint${id}`;
  const expiryId = `role-expiry${id}`;
  const menuRef = React.useRef<HTMLDivElement>(null);
  // Read when a save settles, after the render that started it.
  const openRef = React.useRef(false);

  const currentKey = roleKey(user.role);
  const currentExpiry = user.expiresAt
    ? dateInputValue(timestampDate(user.expiresAt))
    : '';
  const [open, setOpen] = React.useState(false);
  const [key, setKey] = React.useState<RoleKey | undefined>(currentKey);
  const [expiry, setExpiry] = React.useState(currentExpiry);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const name = displayName(user);
  const isGuest = key === 'guest';
  const hint = saveHint(
    name,
    user,
    { key, expiry },
    { key: currentKey, expiry: currentExpiry },
  );
  const canSave = key !== undefined && hint === null && !saving;

  const reset = () => {
    setKey(currentKey);
    setExpiry(currentExpiry);
    setError(null);
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError(null);
    transitionUserRole({
      userId: user.id,
      action: roleAction(key, expiry),
    }).then(
      (response) => {
        setSaving(false);
        if (openRef.current) menuRef.current?.hidePopover();
        if (response.user) onChanged(response.user);
      },
      (caught: unknown) => {
        setSaving(false);
        setError(failureMessage(caught));
        // A click elsewhere may have closed the menu while it waited; the failure still shows.
        if (!openRef.current) menuRef.current?.showPopover();
      },
    );
  };

  return (
    <Popover
      onOpenChange={(isOpen) => {
        openRef.current = isOpen;
        setOpen(isOpen);
        // Each opening starts from the user's current role, unless it is showing a failure
        // or a save is still settling. A choice left unsaved is dropped.
        if (isOpen && !saving && error === null) reset();
        if (!isOpen && !saving) setError(null);
      }}
    >
      <PopoverTrigger
        indicator
        aria-label={`${ROLE_LABELS[user.role]}: change role for ${name}`}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent ref={menuRef} className="w-72">
        {open && (
          <form className="flex flex-col gap-3" onSubmit={save}>
            <p className="font-medium">Change role for {name}</p>
            <SegmentedControl<RoleKey | ''>
              label="Role"
              name={`role${id}`}
              orientation="vertical"
              options={(Object.keys(ROLE_KEYS) as RoleKey[]).map((option) => ({
                value: option,
                label:
                  option === currentKey
                    ? `${ROLE_LABELS[ROLE_KEYS[option]]} (current)`
                    : ROLE_LABELS[ROLE_KEYS[option]],
              }))}
              // An unknown current role selects nothing, so no role is chosen for the admin.
              value={key ?? ''}
              onValueChange={(value) => {
                if (value === '') return;
                setKey(value);
                setError(null);
              }}
              disabled={saving}
            />
            {isOwnAccount && (
              <Callout tone={BadgeTone.WARNING}>
                This is your own account. Changing your role signs you out, and
                you may lose access to this page.
              </Callout>
            )}
            {isGuest && (
              <div className="flex flex-col gap-1">
                <label htmlFor={expiryId} className="font-medium">
                  Access ends
                </label>
                <Input
                  id={expiryId}
                  type="date"
                  value={expiry}
                  min={tomorrow()}
                  onChange={(event) => {
                    setExpiry(event.target.value);
                    setError(null);
                  }}
                  disabled={saving}
                  required
                />
              </div>
            )}
            {hint && (
              <p id={hintId} className="text-muted-foreground">
                {hint}
              </p>
            )}
            {error && (
              <p role="alert" className="text-error">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant={ButtonVariant.SECONDARY}
                onClick={() => menuRef.current?.hidePopover()}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!canSave}
                aria-describedby={hint ? hintId : undefined}
              >
                {saving ? 'Saving…' : 'Save role'}
              </Button>
            </div>
          </form>
        )}
      </PopoverContent>
    </Popover>
  );
}
