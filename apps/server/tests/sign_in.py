"""Signing in to a test app as a given user. The bearer token is the identity provider subject
itself, standing in for the token check, and the server still finds the user behind it."""

from core_domain.auth import User, UserRole
from core_domain.ids import UserId
from fastapi.testclient import TestClient

from api.common.authentication import Caller, Role
from api.infrastructure.dev_data import stub_users
from api.services.request_user import user_resolver
from tests.fake_app import FakeApp, FakeServices
from tests.samples import NOW


def seeded_user(user_id: UserId) -> User:
    return next(user for user in stub_users() if user.id == user_id)


def another_student() -> User:
    """A student who is not seeded, so a test stores them itself."""
    return User.create(
        "another-student",
        "another.student@example.com",
        "A",
        "Student",
        UserRole.STUDENT,
        None,
        NOW,
    )


async def token_is_subject(token: str) -> Caller:
    """A seeded user's token carries their own role. Any other subject is a student."""
    roles = {user.identity_provider_ref: Role[user.role.name] for user in stub_users()}
    return Caller(token, frozenset({roles.get(token, Role.STUDENT)}))


def sign_in(client: TestClient, subject: str) -> TestClient:
    """Signs every later request on the client in as the subject."""
    client.headers["Authorization"] = f"Bearer {subject}"
    return client


def resolving_app(fake_app: FakeApp, fakes: FakeServices) -> TestClient:
    """The app over fakes, finding each request's user from its token as production does."""
    return fake_app(fakes, verify=token_is_subject, caller=user_resolver(fakes.services.users))
