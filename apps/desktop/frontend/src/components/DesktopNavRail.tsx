import { DevToolsIcon, NavRail } from '@armada/ui-kit';
import { NavLink } from 'react-router';

import { devToolsEnabled } from '../lib/dev-tools';
import { navRoutes, routePaths } from '../routes';
import { ProfileMenu } from './ProfileMenu';

const mainItems = navRoutes.filter((route) => route.nav === 'main');
const footerItems = navRoutes.filter((route) => route.nav === 'footer');
const devToolsItem = { ...routePaths.temp, icon: DevToolsIcon, devOnly: true };

export function DesktopNavRail() {
  return (
    <NavRail
      link={NavLink}
      items={mainItems}
      footerItems={
        devToolsEnabled() ? [devToolsItem, ...footerItems] : footerItems
      }
      profile={<ProfileMenu />}
    />
  );
}
