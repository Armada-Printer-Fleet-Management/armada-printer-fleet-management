import time
from collections.abc import Callable
from contextlib import suppress
from http import HTTPStatus
from types import TracebackType
from typing import Self, cast
from urllib.parse import urlencode

import httpx2
from plugin_api.identity_directory import (
    AccountDetails,
    AccountExistsError,
    IdentityDirectoryError,
    NewAccount,
)

from identity_keycloak.keycloak_admin_client import (
    Json,
    KeycloakAdminClient,
    KeycloakAdminError,
)
from identity_keycloak.keycloak_admin_client import (
    url_segment as _segment,
)

_KEYCLOAK_USERS_URL = "/users"


def _member(value: object, name: str) -> object:
    """A JSON object's member, or None when value is not an object."""
    if isinstance(value, dict):
        return cast(dict[str, object], value).get(name)
    return None


class KeycloakIdentityDirectory:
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
        self._admin = KeycloakAdminClient(
            base_url=base_url,
            realm=realm,
            client_id=client_id,
            client_secret=client_secret,
            transport=transport,
            clock=clock,
        )

    async def __aenter__(self) -> Self:
        await self._admin.__aenter__()
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        await self._admin.__aexit__(exc_type, exc, tb)

    async def _request(self, method: str, path: str, json: Json | None = None) -> httpx2.Response:
        try:
            return await self._admin.request(method, path, json)
        except KeycloakAdminError as error:
            raise IdentityDirectoryError(str(error)) from error

    async def create_account(self, account: NewAccount) -> str:
        response = await self._request(
            "POST",
            _KEYCLOAK_USERS_URL,
            {
                "username": account.email,
                "email": account.email,
                "firstName": account.first_name,
                "lastName": account.last_name,
                "enabled": True,
            },
        )
        if response.status_code == HTTPStatus.CONFLICT:
            raise AccountExistsError("An account with this email already exists")
        if response.status_code != HTTPStatus.CREATED:
            raise IdentityDirectoryError(f"Keycloak refused the account ({response.status_code})")
        subject = response.headers.get("Location", "").rstrip("/").rpartition("/")[2]
        if not subject:
            subject = await self._subject_of(account.email)

        try:
            await self._assign_realm_role(subject, account.role)
        except Exception:
            # The port promises a failed create leaves nothing behind. A removal that fails too
            # must not hide why the create failed.
            with suppress(IdentityDirectoryError):
                await self.delete_account(subject)
            raise
        return subject

    async def _subject_of(self, username: str) -> str:
        """The subject of the account with exactly this username, for a create whose response did
        not say where the account is."""
        response = await self._request(
            "GET", f"{_KEYCLOAK_USERS_URL}?{urlencode({'username': username, 'exact': 'true'})}"
        )
        if response.status_code != HTTPStatus.OK:
            raise IdentityDirectoryError(
                f"Keycloak refused the user lookup ({response.status_code})"
            )
        try:
            users = cast(object, response.json())
        except ValueError as error:
            raise IdentityDirectoryError("Keycloak returned a malformed user list") from error
        if isinstance(users, list):
            for user in cast(list[object], users):
                subject = _member(user, "id")
                if isinstance(subject, str) and subject:
                    return subject
        raise IdentityDirectoryError("Keycloak created the account but cannot find it")

    async def _realm_role(self, role: str) -> dict[str, object]:
        response = await self._request("GET", f"/roles/{_segment(role)}")
        if response.status_code == HTTPStatus.NOT_FOUND:
            raise IdentityDirectoryError(f"The realm has no role named {role!r}")
        if response.status_code != HTTPStatus.OK:
            raise IdentityDirectoryError(
                f"Keycloak refused the role lookup ({response.status_code})"
            )
        try:
            representation = cast(object, response.json())
        except ValueError as error:
            raise IdentityDirectoryError("Keycloak returned a malformed role") from error
        if not isinstance(representation, dict):
            raise IdentityDirectoryError("Keycloak returned a malformed role")
        return cast(dict[str, object], representation)

    def _role_mappings_url(self, subject: str) -> str:
        return f"{_KEYCLOAK_USERS_URL}/{_segment(subject)}/role-mappings/realm"

    async def _assign_realm_role(self, subject: str, role: str) -> None:
        await self._add_role_mapping(subject, await self._realm_role(role))

    async def _add_role_mapping(self, subject: str, representation: dict[str, object]) -> None:
        response = await self._request("POST", self._role_mappings_url(subject), [representation])
        if response.status_code != HTTPStatus.NO_CONTENT:
            raise IdentityDirectoryError(f"Keycloak refused the role ({response.status_code})")

    async def _remove_role_mapping(self, subject: str, representation: dict[str, object]) -> None:
        response = await self._request("DELETE", self._role_mappings_url(subject), [representation])
        if response.status_code != HTTPStatus.NO_CONTENT:
            raise IdentityDirectoryError(
                f"Keycloak refused to remove the role ({response.status_code})"
            )

    async def set_account_role(self, subject: str, role: str, previous_role: str) -> None:
        new = await self._realm_role(role)
        previous = await self._realm_role(previous_role)
        await self._add_role_mapping(subject, new)
        # Removing the previous role when it is the same one would take away the role just given.
        if role != previous_role:
            await self._remove_previous_role(subject, previous, new)
        await self._end_sessions(subject)

    async def _remove_previous_role(
        self, subject: str, previous: dict[str, object], new: dict[str, object]
    ) -> None:
        try:
            await self._remove_role_mapping(subject, previous)
        except Exception:
            # The port promises a failed swap leaves the roles as they were. A removal that fails
            # too must not hide why the swap failed.
            with suppress(IdentityDirectoryError):
                await self._remove_role_mapping(subject, new)
            raise

    async def delete_account(self, subject: str) -> None:
        response = await self._request("DELETE", f"{_KEYCLOAK_USERS_URL}/{_segment(subject)}")
        if response.status_code not in (HTTPStatus.NO_CONTENT, HTTPStatus.NOT_FOUND):
            raise IdentityDirectoryError(f"Keycloak refused the deletion ({response.status_code})")

    async def update_account(self, subject: str, details: AccountDetails) -> None:
        # Keycloak changes only the fields an update sends, so the email and username are kept.
        response = await self._request(
            "PUT",
            f"{_KEYCLOAK_USERS_URL}/{_segment(subject)}",
            {"firstName": details.first_name, "lastName": details.last_name},
        )
        if response.status_code != HTTPStatus.NO_CONTENT:
            raise IdentityDirectoryError(
                f"Keycloak refused to update the account ({response.status_code})"
            )

    async def _update_enabled(self, subject: str, enabled: bool) -> httpx2.Response:
        # Keycloak changes only the fields an update sends, so the rest of the account is kept.
        return await self._request(
            "PUT", f"{_KEYCLOAK_USERS_URL}/{_segment(subject)}", {"enabled": enabled}
        )

    async def enable_account(self, subject: str) -> None:
        response = await self._update_enabled(subject, True)
        if response.status_code != HTTPStatus.NO_CONTENT:
            raise IdentityDirectoryError(
                f"Keycloak refused to enable the account ({response.status_code})"
            )

    async def disable_account(self, subject: str) -> None:
        response = await self._update_enabled(subject, False)
        if response.status_code == HTTPStatus.NOT_FOUND:
            return
        if response.status_code != HTTPStatus.NO_CONTENT:
            raise IdentityDirectoryError(
                f"Keycloak refused to disable the account ({response.status_code})"
            )
        # Disabling stops new sign-ins; ending the sessions stops their refresh tokens too.
        await self._end_sessions(subject)

    async def _end_sessions(self, subject: str) -> None:
        response = await self._request("POST", f"{_KEYCLOAK_USERS_URL}/{_segment(subject)}/logout")
        if response.status_code not in (HTTPStatus.NO_CONTENT, HTTPStatus.NOT_FOUND):
            raise IdentityDirectoryError(
                f"Keycloak refused to end the account's sessions ({response.status_code})"
            )

    async def health_check(self) -> None:
        try:
            await self._admin.fetch_token()
        except KeycloakAdminError as error:
            raise IdentityDirectoryError(str(error)) from error
