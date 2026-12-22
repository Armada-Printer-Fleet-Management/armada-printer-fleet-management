from collections.abc import Callable
from datetime import UTC, datetime

import pytest
from core_domain.auth import User
from core_domain.ids import UserId
from fastapi.testclient import TestClient

from api.common.authentication import Caller, Role
from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import STUB_STAFF_ID, STUB_STUDENT_ID, stub_users
from api.infrastructure.user_memory import InMemoryUserRepository
from api.services.request_user import user_resolver
from tests.fake_app import FakeApp, FakeServices, fake_services
from tests.rpc import Json, id_json, post

SERVICE = f"{API_PREFIX}/server.v1.AgreementService"
TERMS = "LEGAL_DOCUMENT_KIND_TERMS_OF_SERVICE"
PRIVACY = "LEGAL_DOCUMENT_KIND_PRIVACY_POLICY"
LATER = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)


# Each test's bearer token is the identity provider subject it signs in as.
async def _token_is_subject(token: str) -> Caller:
    return Caller(token, frozenset({Role.STUDENT}))


def _seeded(user_id: UserId) -> User:
    return next(user for user in stub_users() if user.id == user_id)


def sign_in(client: TestClient, subject: str) -> TestClient:
    client.headers["Authorization"] = f"Bearer {subject}"
    return client


def resolving_app(fake_app: FakeApp, fakes: FakeServices) -> TestClient:
    """The app over fakes, finding each request's user from its token as production does."""
    return fake_app(fakes, verify=_token_is_subject, caller=user_resolver(fakes.services.users))


@pytest.fixture
def app(fake_app: FakeApp) -> TestClient:
    """The app over the default fakes, taking each token as the subject it signs in as."""
    return resolving_app(fake_app, fake_services())


@pytest.fixture
def student(app: TestClient) -> TestClient:
    """The app with every request signed in as the seeded student."""
    return sign_in(app, _seeded(STUB_STUDENT_ID).identity_provider_ref)


def outstanding(client: TestClient) -> list[Json]:
    body = post(client, f"{SERVICE}/ListOutstandingLegalDocuments", {})
    documents: list[Json] = body.get("legalDocuments", [])
    return documents


def accept(client: TestClient, kind: str, effective_date: str, expect: int = 200) -> Json:
    body = {"kind": kind, "effectiveDate": effective_date}
    return post(client, f"{SERVICE}/AcceptAgreement", body, expect)


def accept_all(client: TestClient) -> None:
    for document in outstanding(client):
        accept(client, document["kind"], document["effectiveDate"])


def test_a_new_user_must_accept_the_terms_and_privacy_policy_but_not_the_licence(
    student: TestClient,
) -> None:
    kinds = {document["kind"] for document in outstanding(student)}
    assert kinds == {TERMS, PRIVACY}


def test_nothing_is_outstanding_straight_after_accepting(student: TestClient) -> None:
    accept_all(student)

    assert outstanding(student) == []


@pytest.mark.parametrize(
    ("kind", "effective_date"),
    [("LEGAL_DOCUMENT_KIND_UNSPECIFIED", "2026-11-16"), (TERMS, "16-11-2026")],
    ids=["unspecified kind", "date not YYYY-MM-DD"],
)
def test_accept_refuses_an_invalid_document(
    student: TestClient, kind: str, effective_date: str
) -> None:
    body = accept(student, kind, effective_date, expect=400)
    assert body["code"] == "invalid_argument"


def test_accept_refuses_a_version_that_is_not_current(student: TestClient) -> None:
    body = accept(student, TERMS, "2020-01-01", expect=400)
    assert body["code"] == "failed_precondition"


def test_an_agreement_is_recorded_against_the_callers_user_id(student: TestClient) -> None:
    body = accept(student, TERMS, "2026-11-16")

    assert body["agreement"]["userId"] == id_json(STUB_STUDENT_ID)


def test_one_users_acceptance_does_not_count_for_another(app: TestClient) -> None:
    accept_all(sign_in(app, _seeded(STUB_STUDENT_ID).identity_provider_ref))

    kinds = {
        document["kind"]
        for document in outstanding(sign_in(app, _seeded(STUB_STAFF_ID).identity_provider_ref))
    }
    assert kinds == {TERMS, PRIVACY}


def test_a_request_without_a_token_is_unauthenticated(app: TestClient) -> None:
    body = post(app, f"{SERVICE}/ListOutstandingLegalDocuments", {}, expect=401)

    assert body["code"] == "unauthenticated"


def test_a_subject_with_no_user_is_unauthenticated(app: TestClient) -> None:
    body = post(
        sign_in(app, "subject-with-no-user"),
        f"{SERVICE}/ListOutstandingLegalDocuments",
        {},
        expect=401,
    )

    assert body["code"] == "unauthenticated"


@pytest.mark.parametrize(
    "rule",
    [User.suspend, User.delete],
    ids=["suspended", "deleted"],
)
def test_a_user_who_may_not_sign_in_is_denied(
    fake_app: FakeApp, rule: Callable[[User, datetime], None]
) -> None:
    student = _seeded(STUB_STUDENT_ID)
    rule(student, LATER)
    others = [user for user in stub_users() if user.id != STUB_STUDENT_ID]
    client = resolving_app(
        fake_app, fake_services(users=InMemoryUserRepository([student, *others]))
    )

    body = post(
        sign_in(client, student.identity_provider_ref),
        f"{SERVICE}/ListOutstandingLegalDocuments",
        {},
        expect=403,
    )

    assert body["code"] == "permission_denied"
