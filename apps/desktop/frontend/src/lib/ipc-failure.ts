import type { RequestFailure } from '@armada/ui-kit';

// The backend's exceptions arrive named after their Python class.
const FAILURES: Record<string, RequestFailure> = {
  SignInRequired: 'signed-out',
  NotAllowed: 'not-allowed',
  Unavailable: 'unreachable',
  ServerNotConfigured: 'unreachable',
};

/** Sorts an error an IPC call threw, so a screen can explain it in plain words. */
export function ipcFailure(error: unknown): RequestFailure {
  return (error instanceof Error && FAILURES[error.name]) || 'other';
}
