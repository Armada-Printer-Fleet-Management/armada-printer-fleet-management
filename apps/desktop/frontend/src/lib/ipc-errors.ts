import type { RequestFailure } from '@armada/ui-kit';

/** What kind of failure a rejected IPC call was. The backend's exception class name arrives as
 *  the error's name. */
export function classifyFailure(error: unknown): RequestFailure {
  if (!(error instanceof Error)) return 'other';
  if (error.name === 'SignInRequired') return 'signed-out';
  if (error.name === 'Unavailable' || error.name === 'ServerNotConfigured') {
    return 'unreachable';
  }
  return 'other';
}
