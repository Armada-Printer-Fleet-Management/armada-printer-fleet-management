"""Event logging: Keycloak stores sign-in events (logins, failed logins, password changes and
resets) and admin events (changes made through the admin API or console) for 90 days, then deletes
them. Admin events leave out the changed representation, which can hold names and email addresses.
"""

from http import HTTPStatus

from identity_keycloak import KeycloakAdminClient

from migrations.identity_provider.keycloak.realm import set_realm_attributes
from migrations.identity_provider.runner import MigrationError

revision = "0002"

RETENTION_SECONDS = 90 * 24 * 60 * 60

# Keycloak changes only the realm fields an update names, so running this again changes nothing.
SETTINGS: dict[str, object] = {
    "eventsEnabled": True,
    "eventsExpiration": RETENTION_SECONDS,
    "adminEventsEnabled": True,
    "adminEventsDetailsEnabled": False,
}
# Admin events have no field of their own for this; Keycloak's event store reads the attribute.
ADMIN_EVENTS_EXPIRATION_ATTRIBUTE = "adminEventsExpiration"


async def upgrade(keycloak: KeycloakAdminClient) -> None:
    response = await keycloak.request("PUT", "", SETTINGS)
    if response.status_code != HTTPStatus.NO_CONTENT:
        raise MigrationError(f"Keycloak refused the event settings ({response.status_code})")
    await set_realm_attributes(
        keycloak, {ADMIN_EVENTS_EXPIRATION_ATTRIBUTE: str(RETENTION_SECONDS)}
    )
