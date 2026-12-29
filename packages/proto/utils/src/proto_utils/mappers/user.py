from dataclasses import dataclass
from datetime import UTC, datetime

from core_domain import ids
from core_domain.auth import User, UserRole, UserStatus
from google.protobuf.timestamp_pb2 import Timestamp

from proto_utils.gen.auth.v1 import user_pb2
from proto_utils.gen.common.v1.time_status_pb2 import TimeStatus
from proto_utils.gen.id.v1.user_id_pb2 import UserId
from proto_utils.gen.server.v1.user_service_pb2 import TransitionUserRoleRequest
from proto_utils.mapper import ProtoMapper

_ROLE_PREFIX = "USER_ROLE_"
_STATUS_PREFIX = "USER_STATUS_"


@dataclass(frozen=True)
class RoleChange:
    """The role a TransitionUserRole request gives a user, and a guest's expiry."""

    role: UserRole
    expires_at: datetime | None = None


class UserMapper(ProtoMapper[User, user_pb2.User]):
    def to_proto(self, entity: User) -> user_pb2.User:
        return user_pb2.User(
            id=self.id_to_proto(UserId, entity.id),
            email=entity.email,
            first_name=entity.first_name,
            last_name=entity.last_name,
            role=self.role_to_proto(entity.role),
            status=_STATUS_PREFIX + entity.status.name,
            expires_at=entity.expires_at,
            last_login_at=entity.last_login_at,
            deleted_at=entity.deleted_at,
            time_status=TimeStatus(created_at=entity.created_at, updated_at=entity.updated_at),
        )

    def to_entity(self, message: user_pb2.User) -> User:
        """identity_provider_ref is never sent, so the entity comes back with it empty."""
        return User(
            id=self.id_from_proto(ids.UserId, message.id),
            identity_provider_ref="",
            email=message.email,
            first_name=message.first_name,
            last_name=message.last_name,
            role=self.role_from_proto(message.role),
            status=self.status_from_proto(message.status),
            created_at=message.time_status.created_at.ToDatetime(UTC),
            updated_at=message.time_status.updated_at.ToDatetime(UTC),
            expires_at=_optional_time(message, "expires_at"),
            last_login_at=_optional_time(message, "last_login_at"),
            deleted_at=_optional_time(message, "deleted_at"),
        )

    @staticmethod
    def role_to_proto(role: UserRole) -> str:
        """The role's enum value name, which generated messages accept in place of its number."""
        return _ROLE_PREFIX + role.name

    @staticmethod
    def role_from_proto(role: user_pb2.UserRole) -> UserRole:
        """Raises ValueError for USER_ROLE_UNSPECIFIED or a value this build does not know."""
        name = user_pb2.UserRole.Name(role).removeprefix(_ROLE_PREFIX)
        if name not in UserRole.__members__:
            raise ValueError(f"{_ROLE_PREFIX}{name} is not a valid user role")
        return UserRole[name]

    @staticmethod
    def status_from_proto(status: user_pb2.UserStatus) -> UserStatus:
        """Raises ValueError for USER_STATUS_UNSPECIFIED or a value this build does not know."""
        name = user_pb2.UserStatus.Name(status).removeprefix(_STATUS_PREFIX)
        if name not in UserStatus.__members__:
            raise ValueError(f"{_STATUS_PREFIX}{name} is not a valid user status")
        return UserStatus[name]

    @staticmethod
    def role_change_from_proto(request: TransitionUserRoleRequest) -> RoleChange | None:
        """The change a TransitionUserRole request asks for, or None when it names no action. A
        guest without an expiry is passed on as asked, for the user's rules to refuse."""
        match request.WhichOneof("action"):
            case "make_guest":
                expires_at = (
                    request.make_guest.expires_at.ToDatetime(UTC)
                    if request.make_guest.HasField("expires_at")
                    else None
                )
                return RoleChange(UserRole.GUEST, expires_at)
            case "make_student":
                return RoleChange(UserRole.STUDENT)
            case "make_staff":
                return RoleChange(UserRole.STAFF)
            case "make_admin":
                return RoleChange(UserRole.ADMIN)
            case _:
                return None

    @staticmethod
    def role_change_to_proto(change: RoleChange, request: TransitionUserRoleRequest) -> None:
        """Sets the request's action to the change."""
        match change.role:
            case UserRole.GUEST:
                request.make_guest.SetInParent()
                if change.expires_at is not None:
                    request.make_guest.expires_at.FromDatetime(change.expires_at)
            case UserRole.STUDENT:
                request.make_student.SetInParent()
            case UserRole.STAFF:
                request.make_staff.SetInParent()
            case UserRole.ADMIN:
                request.make_admin.SetInParent()


def _optional_time(message: user_pb2.User, field: str) -> datetime | None:
    if not message.HasField(field):
        return None
    timestamp: Timestamp = getattr(message, field)
    return timestamp.ToDatetime(UTC)
