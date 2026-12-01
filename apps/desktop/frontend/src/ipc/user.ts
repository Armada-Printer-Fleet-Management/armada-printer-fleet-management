import {
  type JsonValue,
  type MessageInitShape,
  create,
  fromJson,
  toJson,
} from '@bufbuild/protobuf';
import {
  GetUserResponseSchema,
  ListUsersRequestSchema,
  ListUsersResponseSchema,
} from '../gen/server/v1/user_service_pb';
import { waitForPywebviewIpc } from './pywebview';

declare global {
  interface PywebviewIpc {
    user: {
      list_users(request: JsonValue): Promise<JsonValue>;
      signed_in_user(): Promise<JsonValue>;
    };
  }
}

export async function listUsers(
  request: MessageInitShape<typeof ListUsersRequestSchema> = {},
) {
  const ipc = await waitForPywebviewIpc();
  const raw = await ipc.user.list_users(
    toJson(ListUsersRequestSchema, create(ListUsersRequestSchema, request)),
  );
  return fromJson(ListUsersResponseSchema, raw);
}

// The signed-in operator's own user. Rejects with SignInRequired when nobody is signed in.
export async function signedInUser() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(GetUserResponseSchema, await ipc.user.signed_in_user());
}
