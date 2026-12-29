"""Users, read from and changed on the application server through the auth domain."""

from core_domain.ids import UserId
from proto_utils.gen.common.v1.page_pb2 import PageResponse
from proto_utils.gen.server.v1.user_service_pb2 import (
    ListUsersRequest,
    ListUsersResponse,
    TransitionUserRoleRequest,
    TransitionUserRoleResponse,
)
from proto_utils.mappers import UserMapper

from armada_domains.auth.service import UserService
from armada_ipc._base import IpcModule, proto_call


class UserIpc(IpcModule):
    _mapper = UserMapper()

    def __init__(self, users: UserService) -> None:
        self._users = users

    @proto_call(ListUsersRequest)
    def list_users(self, request: ListUsersRequest) -> ListUsersResponse:
        page = self._users.page(request.page.page_size, request.page.page_token)
        return ListUsersResponse(
            users=[self._mapper.to_proto(user) for user in page.items],
            page=PageResponse(next_page_token=page.next_page_token),
        )

    @proto_call(TransitionUserRoleRequest)
    def transition_user_role(
        self, request: TransitionUserRoleRequest
    ) -> TransitionUserRoleResponse:
        user_id = self._mapper.id_from_proto(UserId, request.user_id)
        change = self._mapper.role_change_from_proto(request)
        if change is None:
            raise ValueError("action must be set")
        user = self._users.change_role(user_id, change.role, change.expires_at)
        return TransitionUserRoleResponse(user=self._mapper.to_proto(user))
