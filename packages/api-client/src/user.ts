import type { MessageInitShape } from '@bufbuild/protobuf';
import type { Client } from '@connectrpc/connect';
import {
  GetUserRequestSchema,
  UserService,
} from './gen/server/v1/user_service_pb';

type UserRpcClient = Pick<Client<typeof UserService>, 'getUser'>;

export function createUserApi(client: UserRpcClient) {
  return {
    getUser: (request: MessageInitShape<typeof GetUserRequestSchema>) =>
      client.getUser(request),
  };
}
