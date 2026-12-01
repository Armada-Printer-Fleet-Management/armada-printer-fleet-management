import * as React from 'react';

import { UserIcon } from '../icons/user-icon';
import type { AccountDetails } from '../lib/user-labels';
import { cn } from '../lib/utils';
import { AccountSummary, AccountSummarySkeleton } from './account-summary';
import { Avatar } from './avatar';
import { NavRailLabel, navRailItemClass, useNavRail } from './nav-rail';

export type AccountState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; account: AccountDetails };

export interface AccountMenuProps {
  account: AccountState;
  onLogIn: () => Promise<void>;
  onLogOut: () => Promise<void>;
  /** Called each time the card opens, so the app can load again after a failure. */
  onOpen?: () => void;
  /** Further entries, above the log out action. */
  links?: readonly { path: string; label: string }[];
}

const menuItem =
  'block w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-wait disabled:hover:bg-transparent';

/**
 * The profile button at the foot of a NavRail, and the card it opens. A native popover gives
 * light dismiss, Escape to close and focus return without a dependency.
 */
export function AccountMenu({
  account,
  onLogIn,
  onLogOut,
  onOpen,
  links = [],
}: AccountMenuProps) {
  const { expanded, link: Link } = useNavRail();
  const cardId = React.useId();
  const card = React.useRef<HTMLDivElement>(null);
  const [busy, setBusy] = React.useState<'in' | 'out' | null>(null);
  const [failed, setFailed] = React.useState(false);

  const close = () => card.current?.hidePopover();

  const run = (direction: 'in' | 'out') => {
    setBusy(direction);
    setFailed(false);
    (direction === 'in' ? onLogIn() : onLogOut())
      .then(close)
      .catch(() => setFailed(true))
      .finally(() => setBusy(null));
  };

  const signedOut = account.kind === 'signed-out';
  const actionLabel = signedOut ? 'Log in' : 'Log out';
  const busyLabel = busy === 'in' ? 'Logging in…' : 'Logging out…';

  return (
    <>
      <NavRailLabel label="Profile">
        {(labelNode) => (
          <button
            type="button"
            popoverTarget={cardId}
            className={navRailItemClass(expanded)}
          >
            {account.kind === 'ready' ? (
              <Avatar
                firstName={account.account.firstName}
                lastName={account.account.lastName}
                className="size-8 text-sm"
              />
            ) : (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                <UserIcon className="size-5" />
              </span>
            )}
            {labelNode}
          </button>
        )}
      </NavRailLabel>
      <div
        id={cardId}
        ref={card}
        popover="auto"
        role="group"
        aria-label="Your account"
        onToggle={(event) => {
          if (event.newState !== 'open') return;
          setFailed(false);
          onOpen?.();
        }}
        className="inset-auto bottom-16 left-2 m-0 w-72 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-card p-1 text-card-foreground shadow-lg"
      >
        {!signedOut && (
          <div className="p-3">
            {account.kind === 'loading' && <AccountSummarySkeleton />}
            {account.kind === 'failed' && (
              <p role="status" className="text-sm text-muted-foreground">
                {account.message}
              </p>
            )}
            {account.kind === 'ready' && (
              <AccountSummary account={account.account} />
            )}
          </div>
        )}
        <ul
          className={cn(
            'grid gap-1',
            !signedOut && 'border-t border-border pt-1',
          )}
        >
          {links.map((link) => (
            <li key={link.path}>
              <Link to={link.path} onClick={close} className={menuItem}>
                {link.label}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => run(signedOut ? 'in' : 'out')}
              className={menuItem}
            >
              {busy ? busyLabel : actionLabel}
            </button>
            {failed && (
              <p role="alert" className="px-3 pb-2 text-xs text-foreground">
                Couldn’t reach the sign-in service. Try again in a moment.
              </p>
            )}
          </li>
        </ul>
      </div>
    </>
  );
}
