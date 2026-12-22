// Dispatched on window after a sign-in or sign-out, so views that depend on who is signed in can
// read the session again.
export const SESSION_CHANGED_EVENT = 'armada:session-changed';

export function announceSessionChanged() {
  window.dispatchEvent(new Event(SESSION_CHANGED_EVENT));
}
