"""KeycloakAdminClient against a fake token endpoint and admin API served through
httpx2.MockTransport, so no request reaches a network."""

import asyncio
from collections.abc import Callable, Coroutine

import httpx2
import pytest

from identity_keycloak import KeycloakAdminClient, KeycloakAdminError

BASE_URL = "http://localhost:8080/auth"
REALM = "test-realm"
CLIENT_ID = "test-client"
CLIENT_SECRET = "test-secret"
TOKEN_LIFETIME_SECONDS = 300
TOKEN_PATH = f"/auth/realms/{REALM}/protocol/openid-connect/token"
ADMIN_PATH = f"/auth/admin/realms/{REALM}"

type Handler = Callable[[httpx2.Request], httpx2.Response]


class FakeKeycloak:
    """Issues numbered tokens to the right credentials, and answers the admin API with 200 for any
    token it issued and has not revoked. Assign `on_token` or `on_admin` to answer differently."""

    def __init__(self) -> None:
        self.issued_tokens: list[str] = []
        self.revoked_tokens: set[str] = set()
        self.admin_bearers: list[str] = []
        self.now = 0.0
        self.on_token: Handler | None = None
        self.on_admin: Handler | None = None

    def handle(self, request: httpx2.Request) -> httpx2.Response:
        if request.url.path == TOKEN_PATH:
            if self.on_token is not None:
                return self.on_token(request)
            return self._token(request)
        bearer = request.headers.get("Authorization", "").removeprefix("Bearer ")
        self.admin_bearers.append(bearer)
        if self.on_admin is not None:
            return self.on_admin(request)
        if bearer not in self.issued_tokens or bearer in self.revoked_tokens:
            return httpx2.Response(401)
        return httpx2.Response(200, json={"path": request.url.path})

    def _token(self, request: httpx2.Request) -> httpx2.Response:
        form = dict(pair.split("=", 1) for pair in request.content.decode().split("&"))
        expected = {
            "grant_type": "client_credentials",
            "client_id": CLIENT_ID,
            "client_secret": CLIENT_SECRET,
        }
        if form != expected:
            return httpx2.Response(401, json={"error": "unauthorized_client"})
        token = f"token-{len(self.issued_tokens) + 1}"
        self.issued_tokens.append(token)
        return httpx2.Response(
            200, json={"access_token": token, "expires_in": TOKEN_LIFETIME_SECONDS}
        )

    def client(self, client_secret: str = CLIENT_SECRET) -> KeycloakAdminClient:
        return KeycloakAdminClient(
            base_url=BASE_URL,
            realm=REALM,
            client_id=CLIENT_ID,
            client_secret=client_secret,
            transport=httpx2.MockTransport(self.handle),
            clock=lambda: self.now,
        )


type Use[T] = Callable[[KeycloakAdminClient], Coroutine[object, object, T]]


def run[T](keycloak: FakeKeycloak, use: Use[T], client_secret: str = CLIENT_SECRET) -> T:
    """Opens a client over the fake Keycloak and runs `use` with it."""

    async def opened() -> T:
        async with keycloak.client(client_secret) as client:
            return await use(client)

    return asyncio.run(opened())


def refused(request: httpx2.Request) -> httpx2.Response:
    raise httpx2.ConnectError("connection refused", request=request)


# Tokens


def test_a_token_is_reused_until_it_nearly_expires_then_renewed() -> None:
    keycloak = FakeKeycloak()

    async def use(client: KeycloakAdminClient) -> None:
        await client.request("GET", "/users")
        keycloak.now = 100.0
        await client.request("GET", "/users")
        keycloak.now = TOKEN_LIFETIME_SECONDS - 1.0
        await client.request("GET", "/users")

    run(keycloak, use)

    assert keycloak.admin_bearers == ["token-1", "token-1", "token-2"]


def test_requests_go_to_the_realms_admin_api() -> None:
    keycloak = FakeKeycloak()

    async def use(client: KeycloakAdminClient) -> httpx2.Response:
        return await client.request("GET", "/users")

    assert run(keycloak, use).json() == {"path": f"{ADMIN_PATH}/users"}


# A refused token


def test_a_refused_token_is_renewed_and_the_request_retried_once() -> None:
    keycloak = FakeKeycloak()

    async def use(client: KeycloakAdminClient) -> httpx2.Response:
        await client.request("GET", "/users")
        keycloak.revoked_tokens.add("token-1")
        return await client.request("GET", "/users")

    response = run(keycloak, use)

    assert response.status_code == 200
    assert keycloak.admin_bearers == ["token-1", "token-1", "token-2"]


def test_a_second_refusal_is_returned_as_it_is() -> None:
    keycloak = FakeKeycloak()
    keycloak.on_admin = lambda request: httpx2.Response(401)

    async def use(client: KeycloakAdminClient) -> httpx2.Response:
        return await client.request("GET", "/users")

    response = run(keycloak, use)

    assert response.status_code == 401
    assert keycloak.admin_bearers == ["token-1", "token-2"]


# Errors


def test_an_unreachable_keycloak_is_an_admin_error() -> None:
    keycloak = FakeKeycloak()
    keycloak.on_token = refused

    async def use(client: KeycloakAdminClient) -> httpx2.Response:
        return await client.request("GET", "/users")

    with pytest.raises(KeycloakAdminError):
        run(keycloak, use)


def test_an_admin_api_that_cannot_be_reached_is_an_admin_error() -> None:
    keycloak = FakeKeycloak()
    keycloak.on_admin = refused

    async def use(client: KeycloakAdminClient) -> httpx2.Response:
        return await client.request("GET", "/users")

    with pytest.raises(KeycloakAdminError):
        run(keycloak, use)


def test_wrong_client_credentials_are_an_admin_error() -> None:
    async def use(client: KeycloakAdminClient) -> str:
        return await client.fetch_token()

    with pytest.raises(KeycloakAdminError):
        run(FakeKeycloak(), use, client_secret="wrong-secret")


@pytest.mark.parametrize(
    "body",
    [
        [],
        {"expires_in": TOKEN_LIFETIME_SECONDS},
        {"access_token": "token-1"},
        {"access_token": "token-1", "expires_in": "soon"},
    ],
)
def test_a_malformed_token_response_is_an_admin_error(body: object) -> None:
    keycloak = FakeKeycloak()
    keycloak.on_token = lambda request: httpx2.Response(200, json=body)

    async def use(client: KeycloakAdminClient) -> str:
        return await client.fetch_token()

    with pytest.raises(KeycloakAdminError):
        run(keycloak, use)


def test_a_token_response_that_is_not_json_is_an_admin_error() -> None:
    keycloak = FakeKeycloak()
    keycloak.on_token = lambda request: httpx2.Response(200, content=b"not json")

    async def use(client: KeycloakAdminClient) -> str:
        return await client.fetch_token()

    with pytest.raises(KeycloakAdminError):
        run(keycloak, use)
