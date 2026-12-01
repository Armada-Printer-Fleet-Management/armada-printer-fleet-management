import * as React from 'react';

import { ChevronLeftIcon } from '../icons/chevron-left-icon';
import type { IconProps } from '../icons/create-icon';
import { cn } from '../lib/utils';
import { OrganizationLogo } from './organization-logo';
import { ThemeSwitcher } from './theme-switcher';
import { Tooltip } from './tooltip';

/** What the rail needs of the app's router link. React Router's NavLink fits as it is. */
export type NavRailLink = React.ComponentType<{
  to: string;
  end?: boolean;
  className?: string;
  onClick?: () => void;
  children?: React.ReactNode;
}>;

export interface NavRailItem {
  path: string;
  label: string;
  icon: React.ComponentType<IconProps>;
  /** Marks a development-only entry. */
  devOnly?: boolean;
}

interface NavRailContextValue {
  expanded: boolean;
  link: NavRailLink;
}

const NavRailContext = React.createContext<NavRailContextValue | null>(null);

/** Whether the rail shows labels, and the app's link, for the parts an app puts in the rail. */
export function useNavRail(): NavRailContextValue {
  const context = React.useContext(NavRailContext);
  if (!context) throw new Error('useNavRail must be used inside a NavRail');
  return context;
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

const quietItem =
  'text-foreground/70 hover:bg-foreground/5 hover:text-foreground';

// Collapsed, there is no bold text to mark the current page, so a bar beside the icon does.
const currentItem =
  'aria-[current=page]:bg-background aria-[current=page]:font-bold aria-[current=page]:text-foreground';
const currentBar =
  'relative aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-2 aria-[current=page]:before:left-0 aria-[current=page]:before:w-1 aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-primary';

const devItem =
  'bg-dev-highlight text-dev-highlight-foreground aria-[current=page]:ring-2 aria-[current=page]:ring-dev-highlight-foreground aria-[current=page]:ring-inset';

/** The shape of one entry in the rail: a full row with its label, or a square around its icon. */
export function navRailItemClass(expanded: boolean, className?: string) {
  return cn(
    'flex cursor-pointer items-center rounded-md text-sm font-medium',
    focusRing,
    expanded ? 'w-full gap-3 px-3 py-2' : 'size-12 justify-center',
    className ?? quietItem,
  );
}

/** Collapsed, the label stays as screen-reader text and shows visually as a tooltip. */
export function NavRailLabel({
  label,
  children,
}: {
  label: string;
  children: (labelNode: React.ReactNode) => React.ReactNode;
}) {
  const { expanded } = useNavRail();
  if (expanded) return children(<span>{label}</span>);
  return (
    <Tooltip label={label}>
      {children(<span className="sr-only">{label}</span>)}
    </Tooltip>
  );
}

function NavRailEntry({ path, label, icon: Icon, devOnly }: NavRailItem) {
  const { expanded, link: Link } = useNavRail();
  return (
    <li>
      <NavRailLabel label={label}>
        {(labelNode) => (
          <Link
            end
            to={path}
            className={navRailItemClass(
              expanded,
              devOnly
                ? devItem
                : cn(quietItem, currentItem, !expanded && currentBar),
            )}
          >
            <Icon />
            {labelNode}
          </Link>
        )}
      </NavRailLabel>
    </li>
  );
}

export interface NavRailProps extends Omit<
  React.HTMLAttributes<HTMLElement>,
  'children'
> {
  link: NavRailLink;
  items: readonly NavRailItem[];
  /** Entries kept at the bottom, above the theme and the profile. */
  footerItems?: readonly NavRailItem[];
  /** The app's main action, above the links. */
  action?: React.ReactNode;
  /** The account menu, always last. */
  profile?: React.ReactNode;
  logoAlt?: string;
}

/**
 * The main navigation of every app, collapsible to icons. Needs a ThemeProvider above it. The
 * link marks the current page with aria-current, which is what the rail styles.
 */
const NavRail = React.forwardRef<HTMLElement, NavRailProps>(
  (
    {
      link,
      items,
      footerItems = [],
      action,
      profile,
      logoAlt,
      className,
      ...props
    },
    ref,
  ) => {
    const [expanded, setExpanded] = React.useState(true);
    const context = React.useMemo(() => ({ expanded, link }), [expanded, link]);

    return (
      <NavRailContext.Provider value={context}>
        <nav
          ref={ref}
          aria-label="Main navigation"
          className={cn(
            'flex shrink-0 flex-col border-r border-border bg-card p-2',
            expanded ? 'w-48' : 'w-16 items-center',
            className,
          )}
          {...props}
        >
          <div
            className={cn(
              'mb-2 flex items-center',
              expanded ? 'justify-between pl-1' : 'flex-col gap-2',
            )}
          >
            <OrganizationLogo alt={logoAlt} />
            <button
              type="button"
              aria-expanded={expanded}
              aria-label="Navigation labels"
              onClick={() => setExpanded(!expanded)}
              className={cn(
                'flex size-12 cursor-pointer items-center justify-center rounded-md',
                quietItem,
                focusRing,
              )}
            >
              <ChevronLeftIcon className={cn(!expanded && 'rotate-180')} />
            </button>
          </div>
          {action && <div className="mb-2">{action}</div>}
          <ul className="flex flex-col gap-1">
            {items.map((item) => (
              <NavRailEntry key={item.path} {...item} />
            ))}
          </ul>
          <ul className="mt-auto flex flex-col gap-1">
            {footerItems.map((item) => (
              <NavRailEntry key={item.path} {...item} />
            ))}
            <li className={cn('mt-2', expanded ? 'px-1' : 'self-center')}>
              <ThemeSwitcher
                iconOnly
                orientation={expanded ? 'horizontal' : 'vertical'}
              />
            </li>
            {profile && <li className="mt-2">{profile}</li>}
          </ul>
        </nav>
      </NavRailContext.Provider>
    );
  },
);
NavRail.displayName = 'NavRail';

export { NavRail };
