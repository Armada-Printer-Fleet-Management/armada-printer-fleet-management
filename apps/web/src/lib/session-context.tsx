import { createSessionContext } from '@armada/ui-kit';
import type { User } from 'oidc-client-ts';

import { userManager } from './auth';

/** The signed-in user, as oidc-client-ts keeps them in the browser, tokens included. */
export const { SessionProvider, useSession } = createSessionContext<User>({
  read: () => userManager.getUser(),
  // The page leaves for the identity provider, and the session is read again on return.
  signIn: async () => {
    await userManager.signinRedirect({
      state: window.location.pathname + window.location.search,
    });
    return null;
  },
  signOut: () => userManager.signoutRedirect(),
  subscribe: (onChange) => {
    userManager.events.addUserLoaded(onChange);
    userManager.events.addUserUnloaded(onChange);
    return () => {
      userManager.events.removeUserLoaded(onChange);
      userManager.events.removeUserUnloaded(onChange);
    };
  },
});
