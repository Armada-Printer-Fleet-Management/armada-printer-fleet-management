"""Made-up brands and logo files for the brand tests."""

import struct
import zlib

from core_domain.brand import INSTALLATION_BRAND, Brand, BrandLogo, BrandPalette, BrandPalettes
from core_domain.common import Image
from core_domain.common import ImageFormat as Format

from tests.samples import NOW

SVG = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8v8H0z"/></svg>'
DARK_SVG = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle r="4"/></svg>'


def png(width: int = 2, height: int = 2) -> bytes:
    """A real PNG of solid red, made with the standard library."""

    def chunk(kind: bytes, data: bytes) -> bytes:
        checksum = struct.pack(">I", zlib.crc32(kind + data))
        return struct.pack(">I", len(data)) + kind + data + checksum

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    pixels = b"".join(b"\x00" + b"\xff\x00\x00" * width for _ in range(height))
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(pixels))
        + chunk(b"IEND", b"")
    )


def palette(primary: str = "#112233") -> BrandPalette:
    return BrandPalette(
        primary=primary,
        primary_foreground="#ffffff",
        accent="#445566",
        accent_foreground="#ffffff",
        background="#f0f0f0",
        foreground="#101010",
        card="#fafafa",
        secondary="#e0e0e0",
        sidebar="#dddddd",
        muted_foreground="#555555",
        border="#cccccc",
    )


def brand(*, dark_logo: bool = True, logo: bool = True) -> Brand:
    """A complete brand: name, light and dark colours, and an SVG logo for each theme."""
    image = BrandLogo(Image(SVG, Format.SVG), Image(DARK_SVG, Format.SVG) if dark_logo else None)
    return Brand(
        INSTALLATION_BRAND,
        "Sample Org",
        image if logo else None,
        BrandPalettes(palette(), palette("#aabbcc")),
        NOW,
        NOW,
    )
