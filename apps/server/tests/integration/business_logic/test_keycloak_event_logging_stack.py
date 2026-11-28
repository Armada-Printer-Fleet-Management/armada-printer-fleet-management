"""Keycloak realm migration 0002, event logging, on the integration stack's realm, which the
session migrates as a deployment's is."""

from typing import cast

from identity_keycloak import KeycloakAdminClient

NINETY_DAYS_IN_SECONDS = 7_776_000


async def test_the_realm_keeps_sign_in_and_admin_events_for_ninety_days(
    realm_migrate_client: KeycloakAdminClient,
) -> None:
    response = await realm_migrate_client.request("GET", "")
    response.raise_for_status()
    realm = cast(dict[str, object], response.json())
    attributes = cast(dict[str, str], realm["attributes"])

    assert {
        "eventsEnabled": realm.get("eventsEnabled"),
        "eventsExpiration": realm.get("eventsExpiration"),
        "adminEventsEnabled": realm.get("adminEventsEnabled"),
        "adminEventsDetailsEnabled": realm.get("adminEventsDetailsEnabled"),
        "adminEventsExpiration": attributes.get("adminEventsExpiration"),
    } == {
        "eventsEnabled": True,
        "eventsExpiration": NINETY_DAYS_IN_SECONDS,
        "adminEventsEnabled": True,
        "adminEventsDetailsEnabled": False,
        "adminEventsExpiration": str(NINETY_DAYS_IN_SECONDS),
    }
