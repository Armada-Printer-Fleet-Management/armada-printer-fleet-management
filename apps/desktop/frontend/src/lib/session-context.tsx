import { createSessionContext } from '@armada/ui-kit';

import type { Session } from '../gen/auth/v1/session_pb';
import { SIGN_IN_REQUIRED_EVENT } from '../ipc/pywebview';
import * as ipc from '../ipc/session';
import { announceSessionChanged } from './session-events';

/** The signed-in operator, read over IPC; the tokens stay in the backend. Its roles only decide
 *  what to show. */
export const { SessionProvider, useSession } = createSessionContext<Session>({
  read: async () => (await ipc.session()).session ?? null,
  signIn: async () => {
    const current = await ipc.signIn();
    announceSessionChanged();
    return current.session ?? null;
  },
  signOut: async () => {
    try {
      await ipc.signOut();
    } finally {
      // The backend forgets the session even when the provider is unreachable.
      announceSessionChanged();
    }
  },
  // A call refused for want of a sign-in, such as after a change to your own role, means the
  // backend's session has changed.
  subscribe: (onChange) => {
    window.addEventListener(SIGN_IN_REQUIRED_EVENT, onChange);
    return () => window.removeEventListener(SIGN_IN_REQUIRED_EVENT, onChange);
  },
});
