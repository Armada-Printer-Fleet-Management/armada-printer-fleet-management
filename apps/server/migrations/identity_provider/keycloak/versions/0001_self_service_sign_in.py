"""Self-service sign-in: people register themselves and verify their email address, sign in with
that address as their username, reset a forgotten password, and are locked out after repeated
failed sign-ins. A password needs at least 8 characters, with an upper case letter, a lower case
letter and a digit.

Verification and reset emails need the realm's SMTP settings, which this migration does not set.
"""

from http import HTTPStatus

from identity_keycloak import KeycloakAdminClient

from migrations.identity_provider.runner import MigrationError

revision = "0001"

# Keycloak changes only the realm fields an update names, so running this again changes nothing.
SETTINGS: dict[str, object] = {
    "registrationAllowed": True,
    "verifyEmail": True,
    "registrationEmailAsUsername": True,
    "loginWithEmailAllowed": True,
    "duplicateEmailsAllowed": False,
    "resetPasswordAllowed": True,
    "bruteForceProtected": True,
    "passwordPolicy": "length(8) and upperCase(1) and lowerCase(1) and digits(1)",
}


async def upgrade(keycloak: KeycloakAdminClient) -> None:
    response = await keycloak.request("PUT", "", SETTINGS)
    if response.status_code != HTTPStatus.NO_CONTENT:
        raise MigrationError(f"Keycloak refused the sign-in settings ({response.status_code})")
