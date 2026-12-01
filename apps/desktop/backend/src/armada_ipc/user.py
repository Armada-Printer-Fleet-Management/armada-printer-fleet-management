"""The signed-in operator's own user record, read from the application server through the auth
domain."""

from proto_utils.gen.server.v1.user_service_pb2 import GetUserResponse
from proto_utils.mappers import UserMapper

from armada_domains.auth.service import UserService
from armada_ipc._base import IpcModule, proto_response


class UserIpc(IpcModule):
    _mapper = UserMapper()

    def __init__(self, users: UserService) -> None:
        self._users = users

    @proto_response
    def signed_in_user(self) -> GetUserResponse:
        """Raises SignInRequired when nobody is signed in."""
        return GetUserResponse(user=self._mapper.to_proto(self._users.signed_in_user()))
