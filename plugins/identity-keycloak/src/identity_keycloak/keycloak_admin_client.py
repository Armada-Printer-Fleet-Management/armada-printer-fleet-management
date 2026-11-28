import time
from collections.abc import Callable, Mapping
from http import HTTPStatus
from types import TracebackType
from typing import Self, cast
from urllib.parse import quote

import httpx2

# Renew a little before the token's own expiry, so a request never carries one that lapses in
# flight.
_TOKEN_RENEWAL_MARGIN_SECONDS = 30.0
type Json = Mapping[str, object] | list[object]


class KeycloakAdminError(Exception):
    """Keycloak could not be reached, or would not issue an admin token."""


def url_segment(value: str) -> str:
    return quote(value, safe="")


class KeycloakAdminClient:
    """Calls one realm's Admin REST API as a confidential client's service account."""

    def __init__(
        self,
        *,
        base_url: str,
        realm: str,
        client_id: str,
        client_secret: str,
        transport: httpx2.AsyncBaseTransport | None = None,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        base = base_url.rstrip("/")
        self._token_url = f"{base}/realms/{url_segment(realm)}/protocol/openid-connect/token"
        self._admin_url = f"{base}/admin/realms/{url_segment(realm)}"
        self._client_id = client_id
        self._client_secret = client_secret
        self._transport = transport
        self._clock = clock
        self._client: httpx2.AsyncClient | None = None
        self._token: str | None = None
        self._token_expires_at = 0.0

    def _http(self) -> httpx2.AsyncClient:
        if self._client is None:
            raise KeycloakAdminError("Keycloak client is not initialized")
        return self._client

    async def __aenter__(self) -> Self:
        self._client = httpx2.AsyncClient(
            transport=self._transport, timeout=httpx2.Timeout(5.0, connect=3.0)
        )
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        client, self._client = self._client, None
        self._token = None
        if client is not None:
            await client.aclose()

    async def fetch_token(self) -> str:
        """A new admin token, also proving the client's credentials work."""
        try:
            response = await self._http().post(
                self._token_url,
                data={
                    "grant_type": "client_credentials",
                    "client_id": self._client_id,
                    "client_secret": self._client_secret,
                },
            )
            response.raise_for_status()
            body = cast(object, response.json())
        except (httpx2.HTTPError, ValueError) as error:
            raise KeycloakAdminError("Failed to get a Keycloak admin token") from error
        if not isinstance(body, dict):
            raise KeycloakAdminError("Keycloak returned a malformed token response")
        token = cast(dict[str, object], body).get("access_token")
        expires_in = cast(dict[str, object], body).get("expires_in")
        if not isinstance(token, str) or not isinstance(expires_in, int):
            raise KeycloakAdminError("Keycloak returned a malformed token response")
        self._token = token
        self._token_expires_at = self._clock() + expires_in - _TOKEN_RENEWAL_MARGIN_SECONDS
        return token

    async def _access_token(self) -> str:
        if self._token is not None and self._clock() < self._token_expires_at:
            return self._token
        return await self.fetch_token()

    async def request(self, method: str, path: str, json: Json | None = None) -> httpx2.Response:
        """A request to the realm's admin API, path relative to it. A 401 means the cached token
        was revoked or expired early, so it is renewed and the request tried once more."""
        url = f"{self._admin_url}{path}"
        try:
            token = await self._access_token()
            response = await self._http().request(
                method, url, json=json, headers={"Authorization": f"Bearer {token}"}
            )
            if response.status_code == HTTPStatus.UNAUTHORIZED:
                token = await self.fetch_token()
                response = await self._http().request(
                    method, url, json=json, headers={"Authorization": f"Bearer {token}"}
                )
        except httpx2.HTTPError as error:
            raise KeycloakAdminError(f"Keycloak {method} request failed") from error
        return response
