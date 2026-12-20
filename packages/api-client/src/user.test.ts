import { Code, ConnectError } from '@connectrpc/connect';
import { expect, it, vi } from 'vitest';

import { createApiClient } from './client';
import { requestFailure } from './errors';

it('classifies a refused permission as not allowed', () => {
  expect(
    requestFailure(new ConnectError('denied', Code.PermissionDenied)),
  ).toBe('not-allowed');
});

it('asks for a user by identity provider reference', async () => {
  const requestFetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(
      new Response('{}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
  const api = createApiClient({ fetch: requestFetch });

  await api.users.getUser({
    lookup: { case: 'identityProviderRef', value: 'subject-1' },
  });

  const [url, init] = requestFetch.mock.calls[0] ?? [];
  expect(url).toBe('/api/server.v1.UserService/GetUser');
  if (init?.body == null) throw new Error('Expected a Connect request body.');
  expect(JSON.parse(await new Response(init.body).text())).toEqual({
    identityProviderRef: 'subject-1',
  });
});
