from dataclasses import replace

import pytest
from connectrpc.code import Code
from connectrpc.errors import ConnectError
from core_domain.auth import User, UserStatus

from api.common.authentication import Caller, Role, authenticated_as
from api.infrastructure.dev_data import STUB_STUDENT_ID, stub_users
from api.infrastructure.user_memory import InMemoryUserRepository
from api.services.request_user import RequestUser, ResolveUser, user_resolver
from tests.fake_app import fake_services


def _student() -> User:
    return next(user for user in stub_users() if user.id == STUB_STUDENT_ID)


def _resolver(*users: User) -> ResolveUser:
    return user_resolver(fake_services(users=InMemoryUserRepository(users)).services.users)


def _signed_in_as(user: User) -> Caller:
    return Caller(user.identity_provider_ref, frozenset({Role.STUDENT}))


async def test_a_request_without_a_token_is_unauthenticated() -> None:
    with pytest.raises(ConnectError) as raised, authenticated_as(None):
        await _resolver(_student())()

    assert raised.value.code == Code.UNAUTHENTICATED


async def test_a_token_linked_to_no_user_is_unauthenticated() -> None:
    unlinked = Caller("subject-with-no-user", frozenset({Role.STUDENT}))

    with pytest.raises(ConnectError) as raised, authenticated_as(unlinked):
        await _resolver(_student())()

    assert raised.value.code == Code.UNAUTHENTICATED
    assert raised.value.message == "no user is linked to this sign-in"


@pytest.mark.parametrize("status", [UserStatus.SUSPENDED, UserStatus.DELETED])
async def test_a_user_who_is_not_active_is_refused(status: UserStatus) -> None:
    user = replace(_student(), status=status)

    with pytest.raises(ConnectError) as raised, authenticated_as(_signed_in_as(user)):
        await _resolver(user)()

    assert raised.value.code == Code.PERMISSION_DENIED


async def test_an_active_user_is_resolved_with_the_tokens_roles() -> None:
    student = _student()
    roles = frozenset({Role.STUDENT, Role.STAFF})

    with authenticated_as(Caller(student.identity_provider_ref, roles)):
        resolved = await _resolver(student)()

    assert resolved == RequestUser(student.id, roles)
