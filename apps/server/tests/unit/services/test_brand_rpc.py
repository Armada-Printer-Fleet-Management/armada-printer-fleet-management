import base64

import pytest
from fastapi.testclient import TestClient

from api.common.authentication import Caller, InvalidAccessToken, Role
from api.common.consts import API_PREFIX
from api.infrastructure.brand_memory import InMemoryBrandRepository
from tests.brands import brand, png
from tests.fake_app import FakeApp, fake_services
from tests.rpc import Json, post

SERVICE = f"{API_PREFIX}/server.v1.BrandService"
CALLERS = {
    "admin": Caller("admin", frozenset({Role.ADMIN})),
    "staff": Caller("staff", frozenset({Role.STAFF})),
}


async def verify(token: str) -> Caller:
    if token not in CALLERS:
        raise InvalidAccessToken
    return CALLERS[token]


@pytest.fixture
def app(fake_app: FakeApp) -> TestClient:
    """A branded app that knows an admin and a staff token, with access only logged, as on a
    server where AUTH_ENFORCE is off."""
    return fake_app(fake_services(brands=InMemoryBrandRepository(brand())), verify=verify)


def as_admin(client: TestClient) -> TestClient:
    client.headers["Authorization"] = "Bearer admin"
    return client


def current(client: TestClient) -> Json:
    stored: Json = post(client, f"{SERVICE}/GetBrand", {}).get("brand", {})
    return stored


def update(stored: Json, **changes: object) -> Json:
    body: Json = {key: stored[key] for key in ("name", "logo", "light", "dark") if key in stored}
    return body | {"expectedUpdatedAt": stored["timeStatus"]["updatedAt"]} | changes


@pytest.mark.parametrize(
    ("token", "status"), [(None, 401), ("staff", 403)], ids=["signed out", "staff"]
)
@pytest.mark.parametrize("method", ["UpdateBrand", "DeleteBrand"])
def test_only_admins_change_the_brand_even_when_access_is_not_enforced(
    app: TestClient, token: str | None, status: int, method: str
) -> None:
    if token:
        app.headers["Authorization"] = f"Bearer {token}"
    body = update(current(app)) if method == "UpdateBrand" else {}

    assert app.post(f"{SERVICE}/{method}", json=body).status_code == status
    assert current(app)["name"] == "Sample Org"


def test_reading_the_brand_needs_no_sign_in(app: TestClient) -> None:
    assert current(app)["name"] == "Sample Org"
    assert app.get(f"{API_PREFIX}/brand.css").status_code == 200
    assert app.get(f"{API_PREFIX}/brand/logo/light").status_code == 200


def test_an_admin_saves_a_png_logo(app: TestClient) -> None:
    logo = {"light": {"content": base64.b64encode(png()).decode(), "format": "IMAGE_FORMAT_PNG"}}

    saved = post(as_admin(app), f"{SERVICE}/UpdateBrand", update(current(app), logo=logo))

    assert saved["brand"]["logo"]["light"]["format"] == "IMAGE_FORMAT_PNG"
    assert app.get(f"{API_PREFIX}/brand/logo/dark").content == png()


def test_a_save_from_an_old_copy_is_refused_and_changes_nothing(app: TestClient) -> None:
    stale = update(current(app), name="Changed", expectedUpdatedAt="2020-01-01T00:00:00Z")

    refused = post(as_admin(app), f"{SERVICE}/UpdateBrand", stale, expect=400)

    assert refused["code"] == "failed_precondition"
    assert "changed by someone else" in refused["message"]
    assert current(app)["name"] == "Sample Org"


def test_an_unsafe_logo_is_refused_naming_the_theme(app: TestClient) -> None:
    logo = {
        "light": {"content": base64.b64encode(png()).decode(), "format": "IMAGE_FORMAT_PNG"},
        "dark": {"content": base64.b64encode(b"<svg/>").decode(), "format": "IMAGE_FORMAT_PNG"},
    }

    refused = post(
        as_admin(app), f"{SERVICE}/UpdateBrand", update(current(app), logo=logo), expect=400
    )

    assert refused["code"] == "invalid_argument"
    assert "dark logo" in refused["message"]


def test_deleting_brings_back_the_defaults_and_undo_restores_the_brand(app: TestClient) -> None:
    before = current(app)
    as_admin(app)

    post(app, f"{SERVICE}/DeleteBrand", {"expectedUpdatedAt": before["timeStatus"]["updatedAt"]})
    assert current(app) == {}
    assert app.get(f"{API_PREFIX}/brand.css").text == ""

    undo = {key: before[key] for key in ("name", "logo", "light", "dark")}
    restored = post(app, f"{SERVICE}/UpdateBrand", undo)["brand"]
    assert restored["name"] == before["name"]
    assert restored["light"] == before["light"]


def test_deleting_from_an_old_copy_is_refused(app: TestClient) -> None:
    refused = post(
        as_admin(app),
        f"{SERVICE}/DeleteBrand",
        {"expectedUpdatedAt": "2020-01-01T00:00:00Z"},
        expect=400,
    )

    assert "changed by someone else" in refused["message"]
    assert current(app)["name"] == "Sample Org"
