from collections.abc import Callable
from datetime import UTC, datetime

import pytest
from core_domain.auth import User
from core_domain.ids import AgreementId, UserId
from fastapi.testclient import TestClient
from google.protobuf.json_format import MessageToDict
from organization_info import read
from proto_utils.gen.organization.v1 import organization_info_pb2

from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import (
    STUB_ADMIN_ID,
    STUB_STAFF_ID,
    STUB_STUDENT_ID,
    stub_users,
)
from api.infrastructure.user_memory import InMemoryUserRepository
from tests.fake_app import FakeApp, fake_services
from tests.rpc import Json, id_json, post
from tests.sign_in import resolving_app, seeded_user, sign_in

SERVICE = f"{API_PREFIX}/server.v1.AgreementService"
TERMS = "LEGAL_DOCUMENT_KIND_TERMS_OF_SERVICE"
PRIVACY = "LEGAL_DOCUMENT_KIND_PRIVACY_POLICY"
LATER = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)


@pytest.fixture
def app(fake_app: FakeApp) -> TestClient:
    """The app over the default fakes, taking each token as the subject it signs in as."""
    return resolving_app(fake_app, fake_services())


@pytest.fixture
def student(app: TestClient) -> TestClient:
    """The app with every request signed in as the seeded student."""
    return sign_in(app, seeded_user(STUB_STUDENT_ID).identity_provider_ref)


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


def test_list_legal_documents_returns_every_configured_document_once(client: TestClient) -> None:
    configured = read(organization_info_pb2.OrganizationInfo()).legal_documents

    body = post(client, f"{SERVICE}/ListLegalDocuments", {})

    assert body["legalDocuments"] == [MessageToDict(document) for document in configured]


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
    accept_all(sign_in(app, seeded_user(STUB_STUDENT_ID).identity_provider_ref))

    kinds = {
        document["kind"]
        for document in outstanding(sign_in(app, seeded_user(STUB_STAFF_ID).identity_provider_ref))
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
    student = seeded_user(STUB_STUDENT_ID)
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


# GetAgreement


def _get(client: TestClient, agreement_id: Json, expect: int = 200) -> Json:
    return post(client, f"{SERVICE}/GetAgreement", {"agreementId": agreement_id}, expect)


def test_get_agreement_returns_the_callers_own(student: TestClient) -> None:
    accepted = accept(student, TERMS, "2026-11-16")["agreement"]

    assert _get(student, accepted["id"])["agreement"] == accepted


@pytest.mark.parametrize("viewer", [STUB_STAFF_ID, STUB_ADMIN_ID], ids=["staff", "admin"])
def test_get_agreement_reports_another_users_as_an_unknown_one(
    student: TestClient, viewer: UserId
) -> None:
    accepted_id = accept(student, TERMS, "2026-11-16")["agreement"]["id"]
    client = sign_in(student, seeded_user(viewer).identity_provider_ref)
    unknown_id = id_json(AgreementId.new())

    hidden = _get(client, accepted_id, 404)
    unknown = _get(client, unknown_id, 404)

    assert hidden["code"] == unknown["code"] == "not_found"
    assert (
        hidden["message"].replace(accepted_id["value"], unknown_id["value"]) == unknown["message"]
    )


def test_get_agreement_without_a_token_is_unauthenticated(app: TestClient) -> None:
    body = _get(app, id_json(AgreementId.new()), 401)

    assert body["code"] == "unauthenticated"
