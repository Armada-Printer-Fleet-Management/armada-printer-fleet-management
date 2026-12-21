import base64
import re
from urllib.parse import urljoin

from armada_infrastructure.application_server.connection import ApplicationServerConnection

# Short, because a first launch shows a setup dialog until it finishes.
FETCH_TIMEOUT_SECONDS = 5
HTTP_ERROR_STATUS = 400
# Only these are embedded, so nothing else the server sent can reach the page as a data: URL.
_LOGO_MEDIA_TYPES = frozenset({"image/svg+xml", "image/png"})

# Matches  url("/api/brand/logo/light?v=1a2b"), the form the server links its logos in.
_LINKED_LOGO = re.compile(r'url\("(/[^"]+)"\)')


class ApplicationServerBrandStylesheet:
    """GET /api/brand.css, the brand's CSS variables, which the server builds from its database.
    It needs no sign-in, so no token is sent. It goes through the connection's shared HTTP client
    because urllib waits about two seconds per request on Windows when a name such as localhost
    resolves to IPv6 first and the server listens on IPv4 only."""

    def __init__(self, server: ApplicationServerConnection) -> None:
        self._server = server

    def fetch(self) -> str:
        """The stylesheet with the logos it links embedded, because the frontend never calls the
        server and the cached copy has to draw offline. Raises ServerNotConfigured without an
        address, and OSError when the server cannot be reached or answers with an error."""
        css = self._get(f"{self._server.address()}/brand.css")[0].decode("utf-8")
        return _LINKED_LOGO.sub(lambda match: self._embedded(match[1]), css)

    def _embedded(self, path: str) -> str:
        image, media_type = self._get(urljoin(self._server.address(), path))
        if media_type not in _LOGO_MEDIA_TYPES:
            raise OSError(f"The server sent a logo of type {media_type!r}")
        return f'url("data:{media_type};base64,{base64.b64encode(image).decode("ascii")}")'

    def _get(self, url: str) -> tuple[bytes, str]:
        response = self._server.http_client.get(url, timeout=FETCH_TIMEOUT_SECONDS)
        if response.status >= HTTP_ERROR_STATUS:
            raise OSError(f"The server answered {response.status} for {url}")
        content_type = response.headers.get("content-type") or ""
        return response.content, content_type.split(";")[0].strip().lower()
