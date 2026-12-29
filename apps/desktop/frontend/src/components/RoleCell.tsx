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
  dateInputValue,
  endOfDay,
  requestFailureMessage,
  tomorrowInputValue,
} from '@armada/ui-kit';
import { type User, UserRole } from '../gen/auth/v1/user_pb';
import { type TransitionUserRoleRequestSchema } from '../gen/server/v1/user_service_pb';
import { transitionUserRole } from '../ipc/user';
import { classifyFailure } from '../lib/ipc-errors';
import {
  ASSIGNABLE_ROLES,
  ROLE_LABELS,
  ROLE_TONES,
  displayName,
} from '../lib/users';

// The role menu offers only the roles an admin can give; any other current role selects none.
function assignable(role: UserRole): UserRole | undefined {
  return ASSIGNABLE_ROLES.includes(role) ? role : undefined;
}

// The guest's access lasts through the whole of the chosen day, in the admin's time zone.
function roleAction(
  role: UserRole,
  expiry: string,
): MessageInitShape<typeof TransitionUserRoleRequestSchema>['action'] {
  switch (role) {
    case UserRole.GUEST:
      return {
        case: 'makeGuest',
        value: { expiresAt: timestampFromDate(endOfDay(expiry)) },
      };
    case UserRole.STUDENT:
      return { case: 'makeStudent', value: {} };
    case UserRole.STAFF:
      return { case: 'makeStaff', value: {} };
    case UserRole.ADMIN:
      return { case: 'makeAdmin', value: {} };
    default:
      return { case: undefined };
  }
}

// The server's refusals are written for people; every other failure gets the shared wording.
function failureMessage(error: unknown): string {
  if (error instanceof Error && error.name === 'RuleViolation') {
    return error.message;
  }
  if (error instanceof Error && error.name === 'PermissionDenied') {
    return 'Only admins can change roles.';
  }
  return requestFailureMessage(classifyFailure(error));
}

// Why Save is unavailable, or null when the choice can be saved. Date strings in YYYY-MM-DD order
// compare as dates.
function saveHint(
  name: string,
  user: User,
  choice: { role: UserRole | undefined; expiry: string },
  current: { role: UserRole | undefined; expiry: string },
): string | null {
  if (choice.role === undefined) return 'Choose a role.';
  const isGuest = choice.role === UserRole.GUEST;
  if (isGuest && choice.expiry === '') {
    return 'Choose the last day of their access.';
  }
  if (isGuest && choice.expiry < tomorrowInputValue()) {
    return 'Choose a day from tomorrow on.';
  }
  if (choice.role !== current.role) return null;
  if (!isGuest) {
    return `${name} is already ${ROLE_LABELS[user.role]}. Choose a different role to save.`;
  }
  if (choice.expiry === current.expiry) {
    return `${name} is already a guest until this day. Choose another day or role to save.`;
  }
  return null;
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

  const currentRole = assignable(user.role);
  const currentExpiry = user.expiresAt
    ? dateInputValue(timestampDate(user.expiresAt))
    : '';
  const [open, setOpen] = React.useState(false);
  const [role, setRole] = React.useState<UserRole | undefined>(currentRole);
  const [expiry, setExpiry] = React.useState(currentExpiry);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const name = displayName(user);
  const isGuest = role === UserRole.GUEST;
  const hint = saveHint(
    name,
    user,
    { role, expiry },
    { role: currentRole, expiry: currentExpiry },
  );
  const canSave = role !== undefined && hint === null && !saving;

  const reset = () => {
    setRole(currentRole);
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
      action: roleAction(role, expiry),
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
            {/* A radio's value is text, so each role goes in as its number written out. */}
            <SegmentedControl
              label="Role"
              name={`role${id}`}
              orientation="vertical"
              options={ASSIGNABLE_ROLES.map((option) => ({
                value: String(option),
                label:
                  option === currentRole
                    ? `${ROLE_LABELS[option]} (current)`
                    : ROLE_LABELS[option],
              }))}
              // An unknown current role selects nothing, so no role is chosen for the admin.
              value={role === undefined ? '' : String(role)}
              onValueChange={(value) => {
                const chosen = ASSIGNABLE_ROLES.find(
                  (option) => String(option) === value,
                );
                if (chosen === undefined) return;
                setRole(chosen);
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
                  min={tomorrowInputValue()}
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
