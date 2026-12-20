import { OrganizationInfoSchema } from '@armada/api-client/gen/organization/v1/organization_info_pb';
import { read } from '@armada/organization-info';
import {
  AccountMenu,
  cn,
  DevToolsIcon,
  NavRail,
  NavRailLabel,
  navRailItemClass,
  useNavRail,
} from '@armada/ui-kit';
import { NavLink } from 'react-router';

import { useAuth } from '../lib/auth-context';
import { useCurrentUser } from '../lib/current-user';
import { devToolsEnabled } from '../lib/dev-tools';
import { navRoutes, routePaths } from '../routes';

const devToolsItem = { ...routePaths.temp, icon: DevToolsIcon, devOnly: true };

function NewPrintButton({ onClick }: { onClick?: () => void }) {
  const { expanded } = useNavRail();
  return (
    <NavRailLabel label="New print">
      {(labelNode) => (
        <button
          type="button"
          onClick={onClick}
          className={cn(
            navRailItemClass(
              expanded,
              'bg-primary font-semibold text-primary-foreground hover:bg-primary-hover',
            ),
            expanded && 'justify-center gap-1.5',
          )}
        >
          <span aria-hidden="true" className="text-lg leading-5 font-normal">
            +
          </span>
          {labelNode}
        </button>
      )}
    </NavRailLabel>
  );
}

function WebAccountMenu() {
  const { signIn, signOut } = useAuth();
  const { account, reload } = useCurrentUser();
  return (
    <AccountMenu
      account={account}
      onLogIn={signIn}
      onLogOut={signOut}
      onOpen={() => {
        if (account.kind === 'failed') reload();
      }}
    />
  );
}

export function WebNavRail({ onNewPrint }: { onNewPrint?: () => void }) {
  return (
    <NavRail
      link={NavLink}
      logoAlt={read(OrganizationInfoSchema).title}
      action={<NewPrintButton onClick={onNewPrint} />}
      items={navRoutes}
      footerItems={devToolsEnabled() ? [devToolsItem] : []}
      profile={<WebAccountMenu />}
    />
  );
}
