import {
  ChevronLeftIcon,
  cn,
  DevToolsIcon,
  PrinterIcon,
  type IconProps,
  OrganizationLogo,
  ThemeSwitcher,
} from '@armada/ui-kit';
import { type ComponentType, useState } from 'react';
import { NavLink } from 'react-router';

import { devToolsEnabled } from '../lib/dev-tools';
import { navRoutes, routePaths } from '../routes';
import { ProfileMenu } from './ProfileMenu';
import { focusRing, RailLabel, railItemClass } from './RailLabel';

interface RailLinkProps {
  path: string;
  label: string;
  icon: ComponentType<IconProps>;
  expanded: boolean;
  className: (isActive: boolean) => string;
}

function RailLink({
  path,
  label,
  icon: Icon,
  expanded,
  className,
}: RailLinkProps) {
  return (
    <li>
      <RailLabel expanded={expanded} label={label}>
        {(labelNode) => (
          <NavLink
            end
            to={path}
            className={({ isActive }) =>
              cn(railItemClass(expanded), className(isActive))
            }
          >
            <Icon />
            {labelNode}
          </NavLink>
        )}
      </RailLabel>
    </li>
  );
}

function standardItem(isActive: boolean) {
  return isActive
    ? 'bg-primary text-primary-foreground'
    : 'text-muted-foreground hover:bg-secondary-hover hover:text-foreground';
}

function devItem(isActive: boolean) {
  return cn(
    'bg-dev-highlight text-dev-highlight-foreground',
    isActive && 'ring-2 ring-dev-highlight-foreground ring-inset',
  );
}

export function DesktopNavRail({
  defaultExpanded = true,
}: {
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        'flex shrink-0 flex-col border-r border-border bg-sidebar p-2',
        expanded ? 'w-48' : 'w-16 items-center',
      )}
    >
      <div
        className={cn(
          'mb-2 flex items-center',
          expanded ? 'justify-between pl-1' : 'flex-col gap-2',
        )}
      >
        <OrganizationLogo />
        <button
          type="button"
          aria-expanded={expanded}
          aria-label="Navigation labels"
          onClick={() => setExpanded(!expanded)}
          className={cn(
            'flex size-12 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary-hover hover:text-foreground',
            focusRing,
          )}
        >
          <ChevronLeftIcon className={cn(!expanded && 'rotate-180')} />
        </button>
      </div>
      <ul className="flex flex-col gap-1">
        {navRoutes
          .filter((route) => route.nav === 'main')
          .map((route) => (
            <RailLink
              key={route.path}
              {...route}
              expanded={expanded}
              className={standardItem}
            />
          ))}
      </ul>
      <ul className="mt-auto flex flex-col gap-1">
        {devToolsEnabled() && (
          <>
            <RailLink
              path={routePaths.printerConsole.path}
              label={routePaths.printerConsole.label}
              icon={PrinterIcon}
              expanded={expanded}
              className={devItem}
            />
            <RailLink
              path={routePaths.temp.path}
              label={routePaths.temp.label}
              icon={DevToolsIcon}
              expanded={expanded}
              className={devItem}
            />
          </>
        )}
        {navRoutes
          .filter((route) => route.nav === 'footer')
          .map((route) => (
            <RailLink
              key={route.path}
              {...route}
              expanded={expanded}
              className={standardItem}
            />
          ))}
        <li className={cn('mt-2', expanded ? 'px-1' : 'self-center')}>
          <ThemeSwitcher
            iconOnly
            orientation={expanded ? 'horizontal' : 'vertical'}
          />
        </li>
        <li className="mt-2">
          <ProfileMenu expanded={expanded} />
        </li>
      </ul>
    </nav>
  );
}
