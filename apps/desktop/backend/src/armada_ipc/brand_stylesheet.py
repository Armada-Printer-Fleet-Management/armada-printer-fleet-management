"""The brand's CSS variables, which the frontend applies before its first paint."""

from proto_utils.gen.desktop.v1.brand_stylesheet_pb2 import BrandStylesheet

from armada_ipc._base import IpcModule, proto_response
from armada_runtime.brand_cache import BrandStylesheetCache


class BrandStylesheetIpc(IpcModule):
    def __init__(self, cache: BrandStylesheetCache) -> None:
        self._cache = cache

    @proto_response
    def brand_stylesheet(self) -> BrandStylesheet:
        """The cached stylesheet, so start-up never waits on the network."""
        return BrandStylesheet(css=self._cache.cached(), cached=self._cache.has_copy())

    @proto_response
    def refresh_brand_stylesheet(self) -> BrandStylesheet:
        """Fetches the stylesheet now and keeps it, falling back to the cache when the server
        cannot be reached. The frontend asks for it straight after start-up."""
        css = self._cache.refresh()
        return BrandStylesheet(css=css, cached=self._cache.has_copy())
