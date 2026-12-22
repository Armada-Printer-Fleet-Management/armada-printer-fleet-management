import { read } from '@armada/organization-info';
import { OrganizationInfoSchema } from '@armada/api-client/gen/organization/v1/organization_info_pb';
import {
  cn,
  DevToolsIcon,
  LogInIcon,
  LogOutIcon,
  OrganizationLogo,
  ThemeSwitcher,
  useInstalledBrand,
  type IconProps,
} from '@armada/ui-kit';
import { type ComponentType, useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router';

import { useAuth } from '../lib/auth-context';
import { devToolsEnabled } from '../lib/dev-tools';
import { navRoutes, routePaths } from '../routes';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const itemClass = cn(
  'flex h-10 items-center gap-2.5 rounded-full px-3.5 text-sm',
  focusRing,
);

const newPrintClass = cn(
  'flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-semibold',
  focusRing,
);

// The organization title reads "<name> - <tagline>"; the wordmark shows the name over the tagline.
function wordmarkParts(title: string) {
  const [name = title, ...rest] = title.split(' - ');
  return { name, tagline: rest.join(' - ') };
}

// The sidebar is 240px wide: a name longer than these steps down a size, then wraps to two lines.
const largeWordmarkLength = 8;
const mediumWordmarkLength = 16;

function wordmarkSize(name: string) {
  if (name.length <= largeWordmarkLength) return 'text-4xl uppercase';
  if (name.length <= mediumWordmarkLength) return 'text-2xl';
  return 'text-xl';
}

interface SidebarLinkProps {
  path: string;
  label: string;
  icon: ComponentType<IconProps>;
  className?: (isActive: boolean) => string;
}

function SidebarLink({ path, label, icon: Icon, className }: SidebarLinkProps) {
  return (
    <li>
      <NavLink
        end
        to={path}
        className={({ isActive }) =>
          cn(
            itemClass,
            className
              ? className(isActive)
              : isActive
                ? 'bg-background font-semibold text-foreground'
                : 'text-muted-foreground hover:bg-secondary-hover hover:text-foreground',
          )
        }
      >
        <Icon className="size-[18px]" />
        {label}
      </NavLink>
    </li>
  );
}

function AccountItem() {
  const { user, loading, signIn, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Holds the space until the stored session is read, so a signed-in user never sees "Sign in".
  if (loading) {
    return <li aria-hidden="true" className="h-10" />;
  }

  const signedIn = user !== null;
  const Icon = signedIn ? LogOutIcon : LogInIcon;
  const label = busy
    ? signedIn
      ? 'Signing out…'
      : 'Signing in…'
    : signedIn
      ? 'Sign out'
      : 'Sign in';

  // Success leaves the page for the sign-in server, so only a failure returns here.
  function start() {
    setBusy(true);
    setFailed(false);
    (signedIn ? signOut() : signIn()).catch(() => {
      setBusy(false);
      setFailed(true);
    });
  }

  return (
    <li>
      <button
        type="button"
        disabled={busy}
        onClick={start}
        className={cn(
          itemClass,
          'w-full cursor-pointer text-muted-foreground hover:bg-secondary-hover hover:text-foreground disabled:cursor-wait',
        )}
      >
        <Icon className="size-[18px]" />
        {label}
      </button>
      {failed && (
        <p role="alert" className="px-3.5 pt-1 text-xs text-foreground">
          Couldn’t reach the sign-in service. Try again in a moment.
        </p>
      )}
    </li>
  );
}

function devItem(isActive: boolean) {
  return cn(
    'bg-dev-highlight text-dev-highlight-foreground',
    isActive && 'ring-2 ring-dev-highlight-foreground ring-inset',
  );
}

export function Sidebar({ onNewPrint }: { onNewPrint?: () => void }) {
  const { name: productName, tagline } = wordmarkParts(
    read(OrganizationInfoSchema).title,
  );
  const name = useInstalledBrand().name ?? productName;

  useEffect(() => {
    document.title = tagline ? `${name} - ${tagline}` : name;
  }, [name, tagline]);

  return (
    <nav
      aria-label="Main navigation"
      className="flex w-60 shrink-0 flex-col gap-6 border-r border-border bg-sidebar p-4"
    >
      <div className="flex flex-col items-center pt-4 text-center">
        <OrganizationLogo alt="" className="mb-2 size-12" />
        <p
          className={cn(
            'line-clamp-2 leading-none font-black break-words text-primary',
            wordmarkSize(name),
          )}
        >
          {name}
        </p>
        {tagline && (
          <p className="mt-1 text-xs text-muted-foreground">{tagline}</p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Link
          to={routePaths.slicer.path}
          className={cn(
            newPrintClass,
            'bg-primary text-primary-foreground hover:bg-primary-hover',
          )}
        >
          <span aria-hidden="true" className="text-lg font-normal">
            +
          </span>
          New print
        </Link>
        {/* BIG TODO: the upload dialog is kept beside the slicer until the team picks one way to start a print. */}
        <button
          type="button"
          onClick={onNewPrint}
          className={cn(
            newPrintClass,
            'bg-secondary text-foreground hover:bg-secondary-hover',
          )}
        >
          PREV DESIGN?: + New Print
        </button>
      </div>
      <ul className="flex flex-col gap-1">
        {navRoutes.map((route) => (
          <SidebarLink key={route.path} {...route} />
        ))}
      </ul>
      <ul className="mt-auto flex flex-col gap-1">
        {devToolsEnabled() && (
          <SidebarLink
            path={routePaths.temp.path}
            label={routePaths.temp.label}
            icon={DevToolsIcon}
            className={devItem}
          />
        )}
        <AccountItem />
        <li className="mt-2">
          <ThemeSwitcher iconOnly />
        </li>
      </ul>
    </nav>
  );
}
