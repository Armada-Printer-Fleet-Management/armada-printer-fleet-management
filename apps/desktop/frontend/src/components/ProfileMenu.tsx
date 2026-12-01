import { AccountMenu } from '@armada/ui-kit';
import { useNavigate } from 'react-router';

import { signOut } from '../ipc/session';
import { useCurrentUser } from '../lib/use-current-user';
import { routePaths } from '../routes';

const links = [routePaths.about];

export function ProfileMenu() {
  const navigate = useNavigate();
  const { account, refresh, clear } = useCurrentUser();

  const logOut = async () => {
    clear();
    // The backend clears the session even when the provider is unreachable, so always leave.
    await signOut().catch(() => undefined);
    await navigate(routePaths.login.path);
  };

  return (
    <AccountMenu
      account={account}
      links={links}
      onOpen={refresh}
      onLogIn={async () => navigate(routePaths.login.path)}
      onLogOut={logOut}
    />
  );
}
