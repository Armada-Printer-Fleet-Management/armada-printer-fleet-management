"""The brand's stylesheet as last fetched from the server, kept so the app starts in its brand
without waiting on the network, and still has it when the server cannot be reached."""

import logging
import os
from collections.abc import Callable
from pathlib import Path

logger = logging.getLogger(__name__)


class BrandStylesheetCache:
    def __init__(self, path: Path, fetch: Callable[[], str]) -> None:
        self._path = path
        self._fetch = fetch

    def has_copy(self) -> bool:
        """Whether the brand was fetched on an earlier launch. False until the first fetch."""
        return self._path.is_file()

    def cached(self) -> str:
        """The last stylesheet fetched, or empty, which draws the default themes."""
        try:
            return self._path.read_text(encoding="utf-8")
        except OSError:
            return ""

    def refresh(self) -> str:
        """Fetches the stylesheet and keeps it. When the server cannot be reached, the cached one
        stays and is returned."""
        try:
            css = self._fetch()
        except Exception:  # noqa: BLE001 -- any failure to fetch means keeping the cached brand
            logger.warning("Could not fetch the brand; drawing the cached one", exc_info=True)
            return self.cached()
        self._path.parent.mkdir(parents=True, exist_ok=True)
        # Written beside the target and swapped in, so a crash never leaves half a file.
        partial = self._path.with_name(f"{self._path.name}.partial")
        partial.write_text(css, encoding="utf-8")
        os.replace(partial, self._path)
        return css
