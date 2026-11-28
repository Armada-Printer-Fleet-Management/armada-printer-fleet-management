"""UserService against the real Postgres and Keycloak. Keycloak is not reset between tests, so each
test uses an email of its own."""

from collections.abc import Iterator
from uuid import uuid4

import httpx2
import pytest
from fastapi.testclient import TestClient

from api.common.consts import API_PREFIX
from tests.rpc import Json, post

_USERS = f"{API_PREFIX}/server.v1.UserService"


class KeycloakUsers:
    """Reads the armada realm's users as the server's own service account does."""

    def __init__(self, base_url: str, client_secret: str) -> None:
        self._base_url = base_url
        self._admin_url = f"{base_url}/admin/realms/armada"
        token = httpx2.post(
            f"{base_url}/realms/armada/protocol/openid-connect/token",
            data={
                "grant_type": "client_credentials",
                "client_id": "armada-server",
                "client_secret": client_secret,
            },
        )
        token.raise_for_status()
        self._client = httpx2.Client(
            headers={"Authorization": f"Bearer {token.json()['access_token']}"}
        )

    def with_email(self, email: str) -> list[Json]:
        response = self._client.get(
            f"{self._admin_url}/users", params={"email": email, "exact": "true"}
        )
        response.raise_for_status()
        users: list[Json] = response.json()
        return users

    def realm_roles(self, subject: str) -> set[str]:
        response = self._client.get(f"{self._admin_url}/users/{subject}/role-mappings/realm")
        response.raise_for_status()
        return {role["name"] for role in response.json()}

    def set_password(self, subject: str, password: str) -> None:
        response = self._client.put(
            f"{self._admin_url}/users/{subject}/reset-password",
            json={"type": "password", "value": password, "temporary": False},
        )
        response.raise_for_status()

    def rename_as_the_user(self, email: str, password: str, username: str) -> httpx2.Response:
        """Asks the user's own account API to change their username, signed in as them."""
        token = httpx2.post(
            f"{self._base_url}/realms/armada/protocol/openid-connect/token",
            data={
                "grant_type": "password",
                "client_id": "admin-cli",
                "username": email,
                "password": password,
            },
        )
        token.raise_for_status()
        # Without asking for JSON, this address serves the account console's web page instead.
        headers = {
            "Authorization": f"Bearer {token.json()['access_token']}",
            "Accept": "application/json",
        }
        account_url = f"{self._base_url}/realms/armada/account/"
        current = httpx2.get(account_url, headers=headers)
        current.raise_for_status()
        return httpx2.post(
            account_url, headers=headers, json={**current.json(), "username": username}
        )

    def close(self) -> None:
        self._client.close()


@pytest.fixture
def keycloak_users(stack_environment: dict[str, str]) -> Iterator[KeycloakUsers]:
    users = KeycloakUsers(
        stack_environment["IDENTITY_BASE_URL"], stack_environment["IDENTITY_SERVICE_ACCOUNT_SECRET"]
    )
    yield users
    users.close()


def new_user(role: str = "USER_ROLE_STAFF") -> Json:
    return {
        "email": f"user-{uuid4().hex[:12]}@example.com",
        "firstName": "First",
        "lastName": "Last",
        "role": role,
    }


@pytest.mark.parametrize(
    ("procedure", "body", "status"),
    [
        ("GetUser", {"userId": {"value": str(uuid4())}}, 404),
        ("CreateUser", {}, 400),
        ("ListUsers", {"page": {"pageToken": "nope"}}, 400),
        ("TransitionUserStatus", {"userId": {"value": str(uuid4())}, "suspend": {}}, 404),
        ("TransitionUserRole", {"userId": {"value": str(uuid4())}, "makeStaff": {}}, 404),
    ],
    ids=["GetUser", "CreateUser", "ListUsers", "TransitionUserStatus", "TransitionUserRole"],
)
def test_rpc_is_mounted_on_the_app(
    app_client: TestClient, procedure: str, body: Json, status: int
) -> None:
    response = app_client.post(f"{_USERS}/{procedure}", json=body)

    assert response.status_code == status, response.text
    assert response.json()["code"] != "unimplemented"


def test_a_created_user_is_stored_and_has_a_keycloak_account_with_its_role(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = new_user()

    created = post(app_client, f"{_USERS}/CreateUser", request)["user"]
    fetched = post(app_client, f"{_USERS}/GetUser", {"userId": created["id"]})["user"]

    assert fetched == created
    [account] = keycloak_users.with_email(request["email"])
    assert (account["firstName"], account["lastName"]) == ("First", "Last")
    assert "staff" in keycloak_users.realm_roles(account["id"])


def test_a_duplicate_email_is_refused_and_leaves_one_account(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = new_user()
    post(app_client, f"{_USERS}/CreateUser", request)

    body = post(app_client, f"{_USERS}/CreateUser", request, 409)

    assert body["code"] == "already_exists"
    assert len(keycloak_users.with_email(request["email"])) == 1


def test_a_user_the_rules_refuse_leaves_no_keycloak_account(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    guest_without_expiry = new_user("USER_ROLE_GUEST")

    post(app_client, f"{_USERS}/CreateUser", guest_without_expiry, 400)

    assert keycloak_users.with_email(guest_without_expiry["email"]) == []


def _transition(client: TestClient, user_id: Json, action: str) -> Json:
    body = post(client, f"{_USERS}/TransitionUserStatus", {"userId": user_id, action: {}})
    user: Json = body["user"]
    return user


def test_deleting_a_user_disables_their_account_and_reactivating_enables_it(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = new_user()
    created = post(app_client, f"{_USERS}/CreateUser", request)["user"]

    deleted = _transition(app_client, created["id"], "delete")
    [disabled] = keycloak_users.with_email(request["email"])
    reactivated = _transition(app_client, created["id"], "reactivate")
    [enabled] = keycloak_users.with_email(request["email"])

    assert deleted["status"] == "USER_STATUS_DELETED"
    assert disabled["enabled"] is False
    assert reactivated["status"] == "USER_STATUS_ACTIVE"
    assert enabled["enabled"] is True
    assert enabled["id"] == disabled["id"]


def _change_role(client: TestClient, user_id: Json, action: str, expect: int = 200) -> Json:
    return post(client, f"{_USERS}/TransitionUserRole", {"userId": user_id, action: {}}, expect)


def test_a_role_change_is_stored_and_swaps_the_keycloak_role(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = new_user("USER_ROLE_STUDENT")
    created = post(app_client, f"{_USERS}/CreateUser", request)["user"]
    [account] = keycloak_users.with_email(request["email"])
    roles_before = keycloak_users.realm_roles(account["id"])

    changed = _change_role(app_client, created["id"], "makeStaff")["user"]
    fetched = post(app_client, f"{_USERS}/GetUser", {"userId": created["id"]})["user"]

    assert changed["role"] == fetched["role"] == "USER_ROLE_STAFF"
    # The default roles Keycloak gives every account are kept; only the student role is swapped.
    assert keycloak_users.realm_roles(account["id"]) == roles_before - {"student"} | {"staff"}


def test_a_refused_role_change_leaves_the_keycloak_roles(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = new_user("USER_ROLE_STUDENT")
    created = post(app_client, f"{_USERS}/CreateUser", request)["user"]
    [account] = keycloak_users.with_email(request["email"])
    roles_before = keycloak_users.realm_roles(account["id"])

    body = _change_role(app_client, created["id"], "makeStudent", 400)

    assert body["code"] == "failed_precondition"
    assert keycloak_users.realm_roles(account["id"]) == roles_before


def test_extending_a_guests_expiry_keeps_their_keycloak_role(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = {**new_user("USER_ROLE_GUEST"), "expiresAt": "2099-01-01T00:00:00Z"}
    created = post(app_client, f"{_USERS}/CreateUser", request)["user"]
    [account] = keycloak_users.with_email(request["email"])

    body = post(
        app_client,
        f"{_USERS}/TransitionUserRole",
        {"userId": created["id"], "makeGuest": {"expiresAt": "2099-06-01T00:00:00Z"}},
    )

    assert body["user"]["expiresAt"] == "2099-06-01T00:00:00Z"
    assert "guest" in keycloak_users.realm_roles(account["id"])


def _update(client: TestClient, user_id: Json, fields: Json, expect: int = 200) -> Json:
    return post(client, f"{_USERS}/UpdateUser", {"userId": user_id, **fields}, expect)


def test_an_email_change_is_stored_and_becomes_the_keycloak_username(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = new_user()
    created = post(app_client, f"{_USERS}/CreateUser", request)["user"]
    [before] = keycloak_users.with_email(request["email"])
    renamed = f"renamed-{uuid4().hex[:12]}@example.com"

    updated = _update(app_client, created["id"], {"email": renamed, "firstName": "New"})["user"]
    fetched = post(app_client, f"{_USERS}/GetUser", {"userId": created["id"]})["user"]

    assert updated == fetched
    assert (fetched["email"], fetched["firstName"]) == (renamed, "New")
    [account] = keycloak_users.with_email(renamed)
    assert account["id"] == before["id"]
    assert (account["username"], account["firstName"]) == (renamed, "New")


def test_another_users_email_is_refused_and_changes_neither_record(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    taken = new_user()
    post(app_client, f"{_USERS}/CreateUser", taken)
    request = new_user()
    created = post(app_client, f"{_USERS}/CreateUser", request)["user"]

    body = _update(app_client, created["id"], {"email": taken["email"]}, 409)

    assert body["code"] == "already_exists"
    assert post(app_client, f"{_USERS}/GetUser", {"userId": created["id"]})["user"] == created
    [account] = keycloak_users.with_email(request["email"])
    assert account["username"] == request["email"]
    assert len(keycloak_users.with_email(taken["email"])) == 1


def test_a_user_cannot_change_their_own_username(
    app_client: TestClient, keycloak_users: KeycloakUsers
) -> None:
    request = new_user()
    post(app_client, f"{_USERS}/CreateUser", request)
    [account] = keycloak_users.with_email(request["email"])
    password = uuid4().hex
    keycloak_users.set_password(account["id"], password)

    response = keycloak_users.rename_as_the_user(
        request["email"], password, f"self-{uuid4().hex[:12]}"
    )

    assert response.status_code == 400, response.text
    assert response.json()["errorMessage"] == "error-user-attribute-read-only"
    [unchanged] = keycloak_users.with_email(request["email"])
    assert unchanged["username"] == request["email"]
