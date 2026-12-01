"""The application server users adapter, the user service and the user IPC call, with the Connect
client and the session mocked."""

from collections.abc import Iterator
from datetime import UTC, datetime
from unittest.mock import MagicMock, create_autospec, patch

import pytest
from connectrpc.code import Code
from connectrpc.errors import ConnectError
from core_domain.auth import Session, User, UserRole, UserStatus
from core_domain.ddd import ValueNotFound
from core_domain.ids import UserId
from proto_utils.gen.server.v1.user_service_pb2 import GetUserResponse
from proto_utils.mappers import UserMapper

from armada_domains.auth.errors import NotAllowed, SignInRequired
from armada_domains.auth.repository import UserRepository
from armada_domains.auth.service import SessionService, UserService
from armada_infrastructure.application_server.user import ApplicationServerUsers
from armada_ipc.user import UserIpc

TIME = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)
# The ref is empty because it never crosses the wire.
KNOWN = User(
    id=UserId.new(),
    identity_provider_ref="",
    email="operator@example.edu",
    first_name="An",
    last_name="Operator",
    role=UserRole.STUDENT,
    status=UserStatus.ACTIVE,
    created_at=TIME,
    updated_at=TIME,
)
OPERATOR = Session.from_provider(
    "https://idp.example/realms/armada",
    "provider-session-1",
    "identity-provider-ref",
    "operator@example.edu",
    "An",
    "Operator",
)


@pytest.fixture
def client() -> Iterator[MagicMock]:
    """The UserServiceClientSync the adapter builds, replaced by a mock."""
    target = "armada_infrastructure.application_server.user.UserServiceClientSync"
    with patch(target) as client_type:
        yield client_type.return_value


@pytest.fixture
def users(client: MagicMock) -> ApplicationServerUsers:
    return ApplicationServerUsers(MagicMock())


# The adapter


def test_a_user_is_found_by_identity_provider_ref(
    client: MagicMock, users: ApplicationServerUsers
) -> None:
    client.get_user.return_value = GetUserResponse(user=UserMapper().to_proto(KNOWN))

    assert vars(users.user_by_identity_provider_ref("identity-provider-ref")) == vars(KNOWN)
    request = client.get_user.call_args.args[0]
    assert request.identity_provider_ref == "identity-provider-ref"


def test_an_unknown_identity_provider_ref_is_value_not_found(
    client: MagicMock, users: ApplicationServerUsers
) -> None:
    client.get_user.side_effect = ConnectError(Code.NOT_FOUND, "no such user")

    with pytest.raises(ValueNotFound):
        users.user_by_identity_provider_ref("identity-provider-ref")


def test_a_refused_permission_is_not_allowed(
    client: MagicMock, users: ApplicationServerUsers
) -> None:
    client.get_user.side_effect = ConnectError(Code.PERMISSION_DENIED, "staff only")

    with pytest.raises(NotAllowed):
        users.user_by_identity_provider_ref("identity-provider-ref")


# The service and IPC call


def user_ipc(session: Session | None) -> tuple[UserIpc, MagicMock]:
    repository = create_autospec(UserRepository, instance=True)
    repository.user_by_identity_provider_ref.return_value = KNOWN
    sessions = create_autospec(SessionService, instance=True)
    sessions.session.return_value = session
    return UserIpc(UserService(repository, sessions)), repository


def test_signed_out_the_signed_in_user_requires_sign_in() -> None:
    ipc, _ = user_ipc(None)

    with pytest.raises(SignInRequired):
        ipc.signed_in_user()


def test_signed_in_the_ipc_returns_the_sessions_user_as_protobuf_json() -> None:
    ipc, repository = user_ipc(OPERATOR)

    response = ipc.signed_in_user()

    repository.user_by_identity_provider_ref.assert_called_once_with("identity-provider-ref")
    assert response["user"] == {
        "id": {"value": str(KNOWN.id)},
        "email": "operator@example.edu",
        "firstName": "An",
        "lastName": "Operator",
        "role": "USER_ROLE_STUDENT",
        "status": "USER_STATUS_ACTIVE",
        "timeStatus": {"createdAt": "2026-10-01T09:00:00Z", "updatedAt": "2026-10-01T09:00:00Z"},
    }
