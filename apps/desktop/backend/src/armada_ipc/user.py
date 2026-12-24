"""Users, read from and changed on the application server through the auth domain."""

from datetime import UTC, datetime

from core_domain.auth import UserRole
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
        expires_at: datetime | None = None
        match request.WhichOneof("action"):
            case "make_guest":
                role = UserRole.GUEST
                if request.make_guest.HasField("expires_at"):
                    expires_at = request.make_guest.expires_at.ToDatetime(UTC)
            case "make_student":
                role = UserRole.STUDENT
            case "make_staff":
                role = UserRole.STAFF
            case "make_admin":
                role = UserRole.ADMIN
            case _:
                raise ValueError("action must be set")
        user = self._users.change_role(user_id, role, expires_at)
        return TransitionUserRoleResponse(user=self._mapper.to_proto(user))
