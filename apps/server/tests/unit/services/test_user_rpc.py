from datetime import timedelta

import pytest
from core_domain.auth import User
from core_domain.auth.entities import MAX_NAME_LENGTH
from core_domain.ids import UserId
from fastapi.testclient import TestClient

from api.common.consts import API_PREFIX
from api.infrastructure.dev_data import (
    STUB_ADMIN_ID,
    STUB_STAFF_ID,
    STUB_STUDENT_ID,
    stub_users,
)
from api.infrastructure.user_memory import InMemoryUserRepository
from tests.fake_app import FakeApp, FakeServices, fake_services
from tests.fakes import MemoryIdentityDirectory
from tests.rpc import Json, id_json, post
from tests.samples import NOW
from tests.sign_in import resolving_app, seeded_user, sign_in

_USERS = f"{API_PREFIX}/server.v1.UserService"
_STAFF = seeded_user(STUB_STAFF_ID)
_STUDENT = seeded_user(STUB_STUDENT_ID)
_NEW_USER: Json = {
    "email": "  New.Person@Example.com ",
    "firstName": "New",
    "lastName": "Person",
    "role": "USER_ROLE_STUDENT",
}


def _timestamp(days_from_now: int) -> str:
    return (NOW + timedelta(days=days_from_now)).strftime("%Y-%m-%dT%H:%M:%SZ")


def _signed_in(
    fake_app: FakeApp, user: User = _STAFF, fakes: FakeServices | None = None
) -> TestClient:
    """The app over fakes, with every request signed in as the user."""
    app = resolving_app(fake_app, fake_services() if fakes is None else fakes)
    return sign_in(app, user.identity_provider_ref)


# GetUser


@pytest.mark.parametrize("viewer", [STUB_STAFF_ID, STUB_ADMIN_ID], ids=["staff", "admin"])
def test_get_user_returns_any_user_to_staff_and_admins(fake_app: FakeApp, viewer: UserId) -> None:
    client = _signed_in(fake_app, seeded_user(viewer))

    body = post(client, f"{_USERS}/GetUser", {"userId": id_json(STUB_STUDENT_ID)})

    assert body["user"]["id"] == id_json(STUB_STUDENT_ID)
    assert body["user"]["email"] == _STUDENT.email
    assert body["user"]["role"] == "USER_ROLE_STUDENT"


@pytest.mark.parametrize(
    "lookup",
    [
        {"userId": id_json(STUB_STUDENT_ID)},
        {"identityProviderRef": _STUDENT.identity_provider_ref},
    ],
    ids=["by ID", "by identity provider reference"],
)
def test_get_user_returns_a_student_themselves(fake_app: FakeApp, lookup: Json) -> None:
    body = post(_signed_in(fake_app, _STUDENT), f"{_USERS}/GetUser", lookup)

    assert body["user"]["id"] == id_json(STUB_STUDENT_ID)


def test_get_user_reports_another_user_to_a_student_as_an_unknown_id(fake_app: FakeApp) -> None:
    client = _signed_in(fake_app, _STUDENT)
    unknown_id = UserId.new()

    hidden = post(client, f"{_USERS}/GetUser", {"userId": id_json(STUB_STAFF_ID)}, 404)
    unknown = post(client, f"{_USERS}/GetUser", {"userId": id_json(unknown_id)}, 404)

    assert hidden["code"] == unknown["code"] == "not_found"
    assert hidden["message"].replace(str(STUB_STAFF_ID), str(unknown_id)) == unknown["message"]


def test_get_user_reports_another_user_to_a_student_as_an_unknown_reference(
    fake_app: FakeApp,
) -> None:
    client = _signed_in(fake_app, _STUDENT)

    hidden = post(
        client, f"{_USERS}/GetUser", {"identityProviderRef": _STAFF.identity_provider_ref}, 404
    )
    unknown = post(client, f"{_USERS}/GetUser", {"identityProviderRef": "unknown-ref"}, 404)

    assert hidden == unknown


def test_get_user_reports_an_unknown_id(client: TestClient) -> None:
    unknown = "00000000-0000-4000-8000-0000000000ff"

    body = post(client, f"{_USERS}/GetUser", {"userId": {"value": unknown}}, 404)

    assert body["code"] == "not_found"


def test_get_user_refuses_a_user_id_that_is_not_a_uuid(client: TestClient) -> None:
    body = post(client, f"{_USERS}/GetUser", {"userId": {"value": "not-a-uuid"}}, 400)

    assert body == {"code": "invalid_argument", "message": "user_id must be a UUID"}


def test_get_user_reports_an_unknown_identity_provider_ref(client: TestClient) -> None:
    body = post(client, f"{_USERS}/GetUser", {"identityProviderRef": "unknown-ref"}, 404)

    assert body == {
        "code": "not_found",
        "message": "No user with this identity provider reference was found",
    }


def test_get_user_refuses_a_request_with_no_lookup(client: TestClient) -> None:
    body = post(client, f"{_USERS}/GetUser", {}, 400)

    assert body == {
        "code": "invalid_argument",
        "message": "user_id or identity_provider_ref must be set",
    }


# CreateUser


def test_create_user_returns_the_new_active_user(client: TestClient) -> None:
    body = post(client, f"{_USERS}/CreateUser", _NEW_USER)

    user = body["user"]
    assert user["email"] == "new.person@example.com"
    assert (user["firstName"], user["lastName"]) == ("New", "Person")
    assert user["role"] == "USER_ROLE_STUDENT"
    assert user["status"] == "USER_STATUS_ACTIVE"
    assert "expiresAt" not in user


def test_create_user_keeps_a_guests_expiry(client: TestClient) -> None:
    guest = {**_NEW_USER, "role": "USER_ROLE_GUEST", "expiresAt": _timestamp(1)}

    body = post(client, f"{_USERS}/CreateUser", guest)

    assert body["user"]["expiresAt"] == _timestamp(1)


def test_create_user_requires_a_role(client: TestClient) -> None:
    body = post(client, f"{_USERS}/CreateUser", {**_NEW_USER, "role": "USER_ROLE_UNSPECIFIED"}, 400)

    assert body == {"code": "invalid_argument", "message": "role must be set"}


def test_create_user_reports_a_user_the_rules_refuse(client: TestClient) -> None:
    guest_without_expiry = {**_NEW_USER, "role": "USER_ROLE_GUEST"}

    body = post(client, f"{_USERS}/CreateUser", guest_without_expiry, 400)

    assert body["code"] == "failed_precondition"


def test_create_user_reports_an_email_already_in_use(client: TestClient) -> None:
    body = post(client, f"{_USERS}/CreateUser", {**_NEW_USER, "email": _STAFF.email}, 409)

    assert body == {"code": "already_exists", "message": "A user with this email already exists"}


def test_create_user_reports_an_identity_provider_outage(fake_app: FakeApp) -> None:
    directory = MemoryIdentityDirectory()
    directory.healthy = False
    client = fake_app(fake_services(identity_directory=directory))

    body = post(client, f"{_USERS}/CreateUser", _NEW_USER, 503)

    assert body == {"code": "unavailable", "message": "identity provider is unavailable"}


# ListUsers


def test_list_users_returns_every_user_a_page_at_a_time(client: TestClient) -> None:
    # One short of every user, so the last one is left for the second page.
    page_size = len(stub_users()) - 1
    first = post(client, f"{_USERS}/ListUsers", {"page": {"pageSize": page_size}})
    token = first["page"]["nextPageToken"]
    second = post(
        client, f"{_USERS}/ListUsers", {"page": {"pageSize": page_size, "pageToken": token}}
    )

    ids = [user["id"] for user in first["users"] + second["users"]]
    assert sorted(ids, key=str) == sorted([id_json(user.id) for user in stub_users()], key=str)
    assert "nextPageToken" not in second.get("page", {})


def test_list_users_includes_deleted_users(client: TestClient) -> None:
    user = post(client, f"{_USERS}/CreateUser", _NEW_USER)["user"]
    _transition(client, user["id"], "delete")

    body = post(client, f"{_USERS}/ListUsers", {})

    statuses = {listed["id"]["value"]: listed["status"] for listed in body["users"]}
    assert statuses[user["id"]["value"]] == "USER_STATUS_DELETED"


def test_list_users_rejects_a_bad_page_token(client: TestClient) -> None:
    body = post(client, f"{_USERS}/ListUsers", {"page": {"pageToken": "nope"}}, 400)

    assert body["code"] == "invalid_argument"


# TransitionUserStatus


def _transition(client: TestClient, user_id: Json, action: str, expect: int = 200) -> Json:
    return post(
        client,
        f"{_USERS}/TransitionUserStatus",
        {"userId": user_id, action: {}},
        expect,
    )


@pytest.mark.parametrize(
    ("setup", "action", "status"),
    [
        (None, "suspend", "USER_STATUS_SUSPENDED"),
        (None, "delete", "USER_STATUS_DELETED"),
        ("suspend", "reactivate", "USER_STATUS_ACTIVE"),
    ],
    ids=["suspend", "delete", "reactivate"],
)
def test_transition_user_status_returns_the_changed_user(
    client: TestClient, setup: str | None, action: str, status: str
) -> None:
    user = post(client, f"{_USERS}/CreateUser", _NEW_USER)["user"]
    if setup is not None:
        _transition(client, user["id"], setup)

    body = _transition(client, user["id"], action)

    assert body["user"]["id"] == user["id"]
    assert body["user"]["status"] == status
    assert ("deletedAt" in body["user"]) is (action == "delete")


def test_transition_user_status_requires_an_action(client: TestClient) -> None:
    body = post(client, f"{_USERS}/TransitionUserStatus", {"userId": id_json(STUB_STAFF_ID)}, 400)

    assert body == {"code": "invalid_argument", "message": "action must be set"}


def test_transition_user_status_reports_a_transition_the_rules_refuse(
    client: TestClient,
) -> None:
    body = _transition(client, id_json(STUB_STAFF_ID), "reactivate", 400)

    assert body["code"] == "failed_precondition"


def test_transition_user_status_reports_an_unknown_id(client: TestClient) -> None:
    unknown = {"value": "00000000-0000-4000-8000-0000000000ff"}

    body = _transition(client, unknown, "suspend", 404)

    assert body["code"] == "not_found"


@pytest.mark.parametrize("user_id", [None, {"value": "not-a-uuid"}], ids=["missing", "malformed"])
def test_transition_user_status_refuses_a_user_id_that_is_not_a_uuid(
    client: TestClient, user_id: Json | None
) -> None:
    request_body: Json = {"suspend": {}} if user_id is None else {"userId": user_id, "suspend": {}}

    body = post(client, f"{_USERS}/TransitionUserStatus", request_body, 400)

    assert body == {"code": "invalid_argument", "message": "user_id must be a UUID"}


def test_transition_user_status_reports_an_identity_provider_outage(fake_app: FakeApp) -> None:
    directory = MemoryIdentityDirectory()
    client = fake_app(fake_services(identity_directory=directory))
    user = post(client, f"{_USERS}/CreateUser", _NEW_USER)["user"]
    directory.healthy = False

    body = _transition(client, user["id"], "suspend", 503)

    assert body == {"code": "unavailable", "message": "identity provider is unavailable"}


# TransitionUserRole


def _change_role(client: TestClient, user_id: Json, action: Json, expect: int = 200) -> Json:
    return post(client, f"{_USERS}/TransitionUserRole", {"userId": user_id, **action}, expect)


@pytest.mark.parametrize(
    ("action", "role", "directory_role"),
    [
        ({"makeGuest": {"expiresAt": _timestamp(1)}}, "USER_ROLE_GUEST", "guest"),
        ({"makeStaff": {}}, "USER_ROLE_STAFF", "staff"),
        ({"makeAdmin": {}}, "USER_ROLE_ADMIN", "admin"),
    ],
    ids=["guest", "staff", "admin"],
)
def test_transition_user_role_returns_the_user_with_the_new_role(
    fake_app: FakeApp, action: Json, role: str, directory_role: str
) -> None:
    directory = MemoryIdentityDirectory()
    client = fake_app(fake_services(identity_directory=directory))
    user = post(client, f"{_USERS}/CreateUser", _NEW_USER)["user"]

    body = _change_role(client, user["id"], action)

    assert body["user"]["id"] == user["id"]
    assert body["user"]["role"] == role
    (subject,) = directory.accounts
    assert directory.accounts[subject].role == directory_role
    assert directory.sessions_ended == {subject}


def test_transition_user_role_makes_a_guest_a_student_and_clears_the_expiry(
    client: TestClient,
) -> None:
    guest = {**_NEW_USER, "role": "USER_ROLE_GUEST", "expiresAt": _timestamp(1)}
    user = post(client, f"{_USERS}/CreateUser", guest)["user"]

    body = _change_role(client, user["id"], {"makeStudent": {}})

    assert body["user"]["role"] == "USER_ROLE_STUDENT"
    assert "expiresAt" not in body["user"]


def test_transition_user_role_requires_an_action(client: TestClient) -> None:
    body = post(client, f"{_USERS}/TransitionUserRole", {"userId": id_json(STUB_STAFF_ID)}, 400)

    assert body == {"code": "invalid_argument", "message": "action must be set"}


@pytest.mark.parametrize("user_id", [None, {"value": "not-a-uuid"}], ids=["missing", "malformed"])
def test_transition_user_role_refuses_a_user_id_that_is_not_a_uuid(
    client: TestClient, user_id: Json | None
) -> None:
    request_body: Json = (
        {"makeStaff": {}} if user_id is None else {"userId": user_id, "makeStaff": {}}
    )

    body = post(client, f"{_USERS}/TransitionUserRole", request_body, 400)

    assert body == {"code": "invalid_argument", "message": "user_id must be a UUID"}


def test_transition_user_role_reports_an_unknown_id(client: TestClient) -> None:
    unknown = {"value": "00000000-0000-4000-8000-0000000000ff"}

    body = _change_role(client, unknown, {"makeStaff": {}}, 404)

    assert body["code"] == "not_found"


@pytest.mark.parametrize(
    "action",
    [{"makeStudent": {}}, {"makeGuest": {}}, {"makeGuest": {"expiresAt": _timestamp(-1)}}],
    ids=["same role", "guest without expiry", "guest with past expiry"],
)
def test_transition_user_role_reports_a_change_the_rules_refuse(
    fake_app: FakeApp, action: Json
) -> None:
    directory = MemoryIdentityDirectory()
    client = fake_app(fake_services(identity_directory=directory))
    user = post(client, f"{_USERS}/CreateUser", _NEW_USER)["user"]

    body = _change_role(client, user["id"], action, 400)

    assert body["code"] == "failed_precondition"
    (subject,) = directory.accounts
    assert directory.accounts[subject].role == "student"
    assert directory.sessions_ended == set()


def test_transition_user_role_reports_an_identity_provider_outage(fake_app: FakeApp) -> None:
    directory = MemoryIdentityDirectory()
    client = _signed_in(fake_app, fakes=fake_services(identity_directory=directory))
    user = post(client, f"{_USERS}/CreateUser", _NEW_USER)["user"]
    directory.healthy = False

    body = _change_role(client, user["id"], {"makeStaff": {}}, 503)

    assert body == {"code": "unavailable", "message": "identity provider is unavailable"}
    stored = post(client, f"{_USERS}/GetUser", {"userId": user["id"]})["user"]
    assert stored["role"] == "USER_ROLE_STUDENT"


# UpdateUser


def _update(client: TestClient, fields: Json, expect: int = 200) -> Json:
    return post(client, f"{_USERS}/UpdateUser", fields, expect)


def _new_user_signed_in(
    fake_app: FakeApp, directory: MemoryIdentityDirectory
) -> tuple[TestClient, Json]:
    """A user with an account in the directory, and the app signed in as them."""
    client = resolving_app(fake_app, fake_services(identity_directory=directory))
    user = post(client, f"{_USERS}/CreateUser", _NEW_USER)["user"]
    [subject] = directory.accounts
    return sign_in(client, subject), user


def _listed(client: TestClient) -> dict[str, Json]:
    """Every stored user by ID."""
    return {user["id"]["value"]: user for user in post(client, f"{_USERS}/ListUsers", {})["users"]}


def test_update_user_changes_only_the_caller(fake_app: FakeApp) -> None:
    directory = MemoryIdentityDirectory()
    client, user = _new_user_signed_in(fake_app, directory)
    before = _listed(client)

    updated = _update(client, {"lastName": "Renamed"})["user"]

    assert (updated["id"], updated["email"], updated["firstName"], updated["lastName"]) == (
        user["id"],
        "new.person@example.com",
        "New",
        "Renamed",
    )
    assert _listed(client) == {**before, user["id"]["value"]: updated}
    [account] = directory.accounts.values()
    assert (account.email, account.first_name, account.last_name) == (
        "new.person@example.com",
        "New",
        "Renamed",
    )


def test_update_user_requires_a_field_to_change(client: TestClient) -> None:
    body = _update(client, {}, 400)

    assert body == {"code": "invalid_argument", "message": "first_name or last_name must be set"}


@pytest.mark.parametrize("subject", [None, "subject-with-no-user"], ids=["no token", "no user"])
def test_update_user_refuses_a_caller_with_no_user(fake_app: FakeApp, subject: str | None) -> None:
    client = resolving_app(fake_app, fake_services())
    before = _listed(client)
    if subject is not None:
        sign_in(client, subject)

    body = _update(client, {"firstName": "Renamed"}, 401)

    assert body["code"] == "unauthenticated"
    assert _listed(client) == before


def test_update_user_refuses_a_suspended_caller(fake_app: FakeApp) -> None:
    student = seeded_user(STUB_STUDENT_ID)
    student.suspend(NOW)
    others = [user for user in stub_users() if user.id != STUB_STUDENT_ID]
    fakes = fake_services(users=InMemoryUserRepository([student, *others]))
    client = _signed_in(fake_app, student, fakes)
    before = _listed(client)

    body = _update(client, {"firstName": "Renamed"}, 403)

    assert body["code"] == "permission_denied"
    assert _listed(client) == before


@pytest.mark.parametrize(
    "fields",
    [{"firstName": "New", "lastName": "Person"}, {"lastName": "x" * (MAX_NAME_LENGTH + 1)}],
    ids=["no change", "last name too long"],
)
def test_update_user_reports_a_change_the_rules_refuse(fake_app: FakeApp, fields: Json) -> None:
    directory = MemoryIdentityDirectory()
    client, _ = _new_user_signed_in(fake_app, directory)

    body = _update(client, fields, 400)

    assert body["code"] == "failed_precondition"
    [account] = directory.accounts.values()
    assert (account.first_name, account.last_name) == ("New", "Person")


def test_update_user_reports_an_identity_provider_outage(fake_app: FakeApp) -> None:
    directory = MemoryIdentityDirectory()
    client, user = _new_user_signed_in(fake_app, directory)
    directory.healthy = False

    body = _update(client, {"firstName": "Renamed"}, 503)

    assert body == {"code": "unavailable", "message": "identity provider is unavailable"}
    assert post(client, f"{_USERS}/GetUser", {"userId": user["id"]})["user"] == user
