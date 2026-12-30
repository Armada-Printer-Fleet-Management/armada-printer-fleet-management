import type { RequestFailure } from '@armada/ui-kit';

/** Why a call to the backend failed. Its exception's class name arrives as the error's name. */
export function classifyFailure(error: unknown): RequestFailure {
  if (!(error instanceof Error)) return 'other';
  if (error.name === 'SignInRequired') return 'signed-out';
  if (error.name === 'Unavailable' || error.name === 'ServerNotConfigured') {
    return 'unreachable';
  }
  return 'other';
}
