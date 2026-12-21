"""The brand stylesheet the desktop keeps, and how it embeds the logos the server links."""

import base64
from dataclasses import dataclass
from pathlib import Path

import pytest

from armada_infrastructure.application_server.brand_stylesheet import (
    ApplicationServerBrandStylesheet,
)
from armada_infrastructure.application_server.connection import ApplicationServerConnection
from armada_ipc.brand_stylesheet import BrandStylesheetIpc
from armada_runtime.brand_cache import BrandStylesheetCache

SERVER = "http://localhost:8000/api"
LOGO = b'<svg xmlns="http://www.w3.org/2000/svg"/>'
CSS = ':root { --brand-logo-light: url("/api/brand/logo/light?v=1"); }'


@dataclass
class Reply:
    """The parts of an HTTP client response the stylesheet reads."""

    content: bytes
    media_type: str
    status: int = 200

    @property
    def headers(self) -> dict[str, str]:
        return {"content-type": self.media_type}


class FakeHttpClient:
    """The server's answers by URL, in place of the network."""

    def __init__(self) -> None:
        self.replies: dict[str, Reply] = {}

    def get(self, url: str, timeout: float) -> Reply:
        if url not in self.replies:
            raise ConnectionError(f"no route to {url}")
        return self.replies[url]


@pytest.fixture
def server() -> dict[str, Reply]:
    return {}


def stylesheet(replies: dict[str, Reply]) -> ApplicationServerBrandStylesheet:
    connection = ApplicationServerConnection(SERVER, Path("settings"))
    client = FakeHttpClient()
    client.replies = replies
    # The shared client is the process boundary, so the test replaces it with a fake.
    connection.http_client = client  # type: ignore[assignment]
    return ApplicationServerBrandStylesheet(connection)


def test_the_logo_is_embedded_so_the_copy_draws_offline(server: dict[str, Reply]) -> None:
    server[f"{SERVER}/brand.css"] = Reply(CSS.encode(), "text/css")
    server["http://localhost:8000/api/brand/logo/light?v=1"] = Reply(LOGO, "image/svg+xml")

    css = stylesheet(server).fetch()

    embedded = f'url("data:image/svg+xml;base64,{base64.b64encode(LOGO).decode()}")'
    assert css == f":root {{ --brand-logo-light: {embedded}; }}"


def test_a_logo_of_an_unexpected_type_is_not_embedded(server: dict[str, Reply]) -> None:
    server[f"{SERVER}/brand.css"] = Reply(CSS.encode(), "text/css")
    server["http://localhost:8000/api/brand/logo/light?v=1"] = Reply(b"<html>", "text/html")

    with pytest.raises(OSError, match="text/html"):
        stylesheet(server).fetch()


def test_the_cache_starts_empty_and_keeps_what_it_fetched(tmp_path: Path) -> None:
    cache = BrandStylesheetCache(tmp_path / "brand.css", lambda: CSS)

    assert cache.cached() == ""
    assert cache.refresh() == CSS
    assert cache.cached() == CSS
    assert BrandStylesheetCache(tmp_path / "brand.css", lambda: "").cached() == CSS


def test_an_unreachable_server_keeps_the_cached_brand(tmp_path: Path) -> None:
    BrandStylesheetCache(tmp_path / "brand.css", lambda: CSS).refresh()

    def unreachable() -> str:
        raise OSError("connection refused")

    cache = BrandStylesheetCache(tmp_path / "brand.css", unreachable)

    assert cache.refresh() == CSS
    assert cache.cached() == CSS


def test_an_error_status_keeps_the_cached_brand(tmp_path: Path, server: dict[str, Reply]) -> None:
    BrandStylesheetCache(tmp_path / "brand.css", lambda: CSS).refresh()
    server[f"{SERVER}/brand.css"] = Reply(b"Internal Server Error", "text/plain", status=500)

    cache = BrandStylesheetCache(tmp_path / "brand.css", stylesheet(server).fetch)

    assert cache.refresh() == CSS


def test_the_brand_is_reported_cached_only_after_the_first_fetch(tmp_path: Path) -> None:
    ipc = BrandStylesheetIpc(BrandStylesheetCache(tmp_path / "brand.css", lambda: CSS))

    assert not ipc.brand_stylesheet().get("cached", False)
    assert ipc.refresh_brand_stylesheet().get("cached") is True
    assert ipc.brand_stylesheet().get("cached") is True
