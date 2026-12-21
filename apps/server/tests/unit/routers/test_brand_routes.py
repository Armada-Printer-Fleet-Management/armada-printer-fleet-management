import pytest
from core_domain.brand import Brand, BrandLogo
from core_domain.common import Image, ImageFormat
from core_domain.ddd import Unavailable
from core_domain.ids import BrandId
from fastapi.testclient import TestClient

from api.common.consts import API_PREFIX
from api.infrastructure.brand_memory import InMemoryBrandRepository
from tests.brands import DARK_SVG, SVG, brand, png
from tests.fake_app import FakeApp, fake_services

STYLESHEET = f"{API_PREFIX}/brand.css"


def logo_url(theme: str) -> str:
    return f"{API_PREFIX}/brand/logo/{theme}"


class BrokenBrands(InMemoryBrandRepository):
    async def get(self, entity_id: BrandId) -> Brand:
        raise Unavailable("database is unavailable")


@pytest.fixture
def branded(fake_app: FakeApp) -> TestClient:
    return fake_app(fake_services(brands=InMemoryBrandRepository(brand())))


def test_the_stylesheet_sets_every_colour_the_name_and_the_logos(branded: TestClient) -> None:
    response = branded.get(STYLESHEET)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/css")
    css = response.text
    assert "--brand-primary: light-dark(#112233, #aabbcc);" in css
    assert css.count("light-dark(") == 11
    assert '--brand-name: "Sample Org";' in css
    assert f'--brand-logo-light: url("{logo_url("light")}?v=' in css
    assert f'--brand-logo-dark: url("{logo_url("dark")}?v=' in css


def test_without_a_brand_the_stylesheet_is_empty(client: TestClient) -> None:
    response = client.get(STYLESHEET)

    assert response.status_code == 200
    assert response.text == ""


def test_an_unchanged_stylesheet_is_not_sent_again(branded: TestClient) -> None:
    etag = branded.get(STYLESHEET).headers["etag"]

    response = branded.get(STYLESHEET, headers={"If-None-Match": etag})

    assert response.status_code == 304
    assert response.headers["cache-control"] == "no-cache"


def test_each_theme_gets_its_own_logo(branded: TestClient) -> None:
    light, dark = branded.get(logo_url("light")), branded.get(logo_url("dark"))

    assert light.headers["content-type"] == "image/svg+xml"
    assert light.content == SVG
    assert dark.content == DARK_SVG


def test_a_png_logo_is_served_as_png_and_dark_falls_back_to_light(fake_app: FakeApp) -> None:
    content = png()
    stored = brand()
    stored.logo = BrandLogo(Image(content, ImageFormat.PNG))
    client = fake_app(fake_services(brands=InMemoryBrandRepository(stored)))

    for theme in ("light", "dark"):
        response = client.get(logo_url(theme))
        assert response.headers["content-type"] == "image/png"
        assert response.content == content


def test_a_logo_is_not_found_without_a_brand_or_without_a_logo(
    client: TestClient, fake_app: FakeApp
) -> None:
    no_logo = fake_app(fake_services(brands=InMemoryBrandRepository(brand(logo=False))))

    assert client.get(logo_url("light")).status_code == 404
    assert no_logo.get(logo_url("light")).status_code == 404


def test_a_theme_that_does_not_exist_is_refused(branded: TestClient) -> None:
    assert branded.get(logo_url("blue")).status_code == 422


@pytest.mark.parametrize("path", [STYLESHEET, logo_url("light")])
def test_a_database_outage_is_unavailable(fake_app: FakeApp, path: str) -> None:
    client = fake_app(fake_services(brands=BrokenBrands()))

    assert client.get(path).status_code == 503
