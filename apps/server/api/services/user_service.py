from datetime import UTC, datetime

from connectrpc.code import Code
from connectrpc.errors import ConnectError
from connectrpc.request import RequestContext
from core_domain.auth import UserRole
from core_domain.ids import UserId
from proto_utils.gen.common.v1.page_pb2 import PageResponse
from proto_utils.gen.server.v1.user_service_pb2 import (
    CreateUserRequest,
    CreateUserResponse,
    GetUserRequest,
    GetUserResponse,
    ListUsersRequest,
    ListUsersResponse,
    TransitionUserRoleRequest,
    TransitionUserRoleResponse,
    TransitionUserStatusRequest,
    TransitionUserStatusResponse,
    UpdateUserRequest,
    UpdateUserResponse,
)
from proto_utils.mappers import UserMapper

from api.domains.auth.service import UserService
from api.services.domain_errors import domain_errors_as_connect, request_id
from api.services.request_user import ResolveUser


class UserServiceImplementation:
    """The Connect handler for server.v1.UserService."""

    _mapper = UserMapper()

    def __init__(self, users: UserService, caller: ResolveUser) -> None:
        self._users = users
        self._caller = caller

    async def get_user(
        self,
        request: GetUserRequest,
        ctx: RequestContext[GetUserRequest, GetUserResponse],
        /,
    ) -> GetUserResponse:
        caller = await self._caller()
        with domain_errors_as_connect():
            match request.WhichOneof("lookup"):
                case "user_id":
                    user = await self._users.user_visible_to(
                        request_id(UserId, request.user_id),
                        caller.user_id,
                        caller.sees_every_user(),
                    )
                case "identity_provider_ref":
                    user = await self._users.user_by_identity_provider_ref_visible_to(
                        request.identity_provider_ref,
                        caller.user_id,
                        caller.sees_every_user(),
                    )
                case _:
                    raise ConnectError(
                        Code.INVALID_ARGUMENT, "user_id or identity_provider_ref must be set"
                    )
        return GetUserResponse(user=self._mapper.to_proto(user))

    async def create_user(
        self,
        request: CreateUserRequest,
        ctx: RequestContext[CreateUserRequest, CreateUserResponse],
        /,
    ) -> CreateUserResponse:
        try:
            role = UserMapper.role_from_proto(request.role)
        except ValueError as error:
            raise ConnectError(Code.INVALID_ARGUMENT, "role must be set") from error
        expires_at = request.expires_at.ToDatetime(UTC) if request.HasField("expires_at") else None
        with domain_errors_as_connect():
            user = await self._users.create(
                request.email, request.first_name, request.last_name, role, expires_at
            )
        return CreateUserResponse(user=self._mapper.to_proto(user))

    async def list_users(
        self,
        request: ListUsersRequest,
        ctx: RequestContext[ListUsersRequest, ListUsersResponse],
        /,
    ) -> ListUsersResponse:
        with domain_errors_as_connect():
            page = await self._users.page(request.page.page_size, request.page.page_token)
        return ListUsersResponse(
            users=[self._mapper.to_proto(user) for user in page.items],
            page=PageResponse(next_page_token=page.next_page_token),
        )

    async def update_user(
        self,
        request: UpdateUserRequest,
        ctx: RequestContext[UpdateUserRequest, UpdateUserResponse],
        /,
    ) -> UpdateUserResponse:
        # Always the caller, so nobody can change another user's details, whatever their role.
        user_id = (await self._caller()).user_id
        first_name = request.first_name if request.HasField("first_name") else None
        last_name = request.last_name if request.HasField("last_name") else None
        if first_name is None and last_name is None:
            raise ConnectError(Code.INVALID_ARGUMENT, "first_name or last_name must be set")
        with domain_errors_as_connect():
            user = await self._users.update_details(user_id, first_name, last_name)
        return UpdateUserResponse(user=self._mapper.to_proto(user))

    async def transition_user_status(
        self,
        request: TransitionUserStatusRequest,
        ctx: RequestContext[TransitionUserStatusRequest, TransitionUserStatusResponse],
        /,
    ) -> TransitionUserStatusResponse:
        user_id = request_id(UserId, request.user_id)
        with domain_errors_as_connect():
            match request.WhichOneof("action"):
                case "suspend":
                    user = await self._users.suspend(user_id)
                case "reactivate":
                    user = await self._users.activate(user_id)
                case "delete":
                    user = await self._users.delete(user_id)
                case _:
                    raise ConnectError(Code.INVALID_ARGUMENT, "action must be set")
        return TransitionUserStatusResponse(user=self._mapper.to_proto(user))

    async def transition_user_role(
        self,
        request: TransitionUserRoleRequest,
        ctx: RequestContext[TransitionUserRoleRequest, TransitionUserRoleResponse],
        /,
    ) -> TransitionUserRoleResponse:
        user_id = request_id(UserId, request.user_id)
        expires_at: datetime | None = None
        match request.WhichOneof("action"):
            case "make_guest":
                role = UserRole.GUEST
                # A missing expiry is refused by the user's rules, as it is for a new guest.
                if request.make_guest.HasField("expires_at"):
                    expires_at = request.make_guest.expires_at.ToDatetime(UTC)
            case "make_student":
                role = UserRole.STUDENT
            case "make_staff":
                role = UserRole.STAFF
            case "make_admin":
                role = UserRole.ADMIN
            case _:
                raise ConnectError(Code.INVALID_ARGUMENT, "action must be set")
        with domain_errors_as_connect():
            user = await self._users.change_role(user_id, role, expires_at)
        return TransitionUserRoleResponse(user=self._mapper.to_proto(user))
