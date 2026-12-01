import { type JsonValue, fromJson } from '@bufbuild/protobuf';
import { GetUserResponseSchema } from '../gen/server/v1/user_service_pb';
import { waitForPywebviewIpc } from './pywebview';

declare global {
  interface PywebviewIpc {
    user: {
      signed_in_user(): Promise<JsonValue>;
    };
  }
}

// The signed-in operator's own user. Rejects with SignInRequired when nobody is signed in.
export async function signedInUser() {
  const ipc = await waitForPywebviewIpc();
  return fromJson(GetUserResponseSchema, await ipc.user.signed_in_user());
}
