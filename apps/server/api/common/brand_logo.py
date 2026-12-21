"""Checks an uploaded brand logo before it is stored and served to every page.

    SVG ──size, DOCTYPE/ENTITY?──▶ parse ──each element and attribute──▶ allowlist, href, url()
                                                                              │
    safe SVG ◀─────────────────── re-serialise (drops comments and processing instructions) ◀┘

    PNG ──size──▶ signature ──▶ IHDR header ──▶ width and height within limits ──▶ stored as sent

Standard library only. A refusal names what it found, so whoever uploaded the logo can fix it.

References:
    [1] W3C, "Portable Network Graphics (PNG) Specification (Third Edition)," W3C Recommendation,
        24 June 2025. https://www.w3.org/TR/png-3/
        - 5.2 PNG signature (#3PNGsignature): the fixed first eight bytes.
        - 5.3 Chunk layout (#5Chunk-layout): a 4-byte length counting the data only, then the
          4-byte chunk type, the data and a CRC. Integers are big-endian (7.1).
        - 11.2.1 IHDR Image header (#11IHDR): "shall be the first chunk"; width and height are
          4-byte unsigned integers and "Zero is an invalid value"; its fields total 13 bytes.
"""

import re
import struct
import xml.etree.ElementTree as ElementTree

from core_domain.brand import BrandLogo
from core_domain.common import Image, ImageFormat

SVG = "http://www.w3.org/2000/svg"
XLINK = "http://www.w3.org/1999/xlink"

# Every page loads the logo, so it is kept small.
MAX_LOGO_BYTES = 256 * 1024
# Far larger than any place a logo is drawn, so only a mistaken upload reaches it.
MAX_LOGO_SIDE_PX = 4096

# The PNG signature [1, 5.2], then the first chunk, which must be IHDR [1, 11.2.1]: a 4-byte length
# (always 13) and the type [1, 5.3], then width and height as 4-byte big-endian integers.
_PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
_PNG_HEADER = struct.Struct(">I4sII")
_PNG_HEADER_LENGTH = 13

ELEMENTS = frozenset(
    {
        "svg", "g", "defs", "symbol", "use", "title", "desc",
        "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
        "text", "tspan",
        "linearGradient", "radialGradient", "stop", "clipPath", "mask",
    }
)  # fmt: skip

ATTRIBUTES = frozenset(
    {
        "id", "version", "viewBox", "preserveAspectRatio", "width", "height", "x", "y",
        "d", "points", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "fr",
        "dx", "dy", "transform", "opacity", "fill", "fill-opacity", "fill-rule", "clip-rule",
        "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin",
        "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset",
        "offset", "stop-color", "stop-opacity",
        "gradientUnits", "gradientTransform", "spreadMethod",
        "clip-path", "mask", "clipPathUnits", "maskUnits", "maskContentUnits",
        "font-family", "font-size", "font-weight", "font-style", "letter-spacing",
        "text-anchor", "dominant-baseline", "href",
    }
)  # fmt: skip

# Matches  url(#gradient)  and  URL( #clip-1 ); anything else inside url() loads a resource.
# CSS function names ignore case, so both checks do too.
_LOCAL_URL = re.compile(r"url\(\s*#[\w.-]+\s*\)", re.IGNORECASE)
# Matches  <!DOCTYPE  and  <!ENTITY  in any case. An entity can expand into a huge document.
_DECLARATION = re.compile(r"<!\s*(?:DOCTYPE|ENTITY)", re.IGNORECASE)

ElementTree.register_namespace("", SVG)
ElementTree.register_namespace("xlink", XLINK)


class UnsafeLogo(ValueError):
    """A logo that cannot be made safe."""


def _local(name: str, namespace: str) -> str | None:
    """The bare name of {namespace}name, or None when it is in another namespace."""
    prefix = f"{{{namespace}}}"
    return name.removeprefix(prefix) if name.startswith(prefix) else None


def _attribute_name(name: str) -> str | None:
    """An attribute's bare name: plain, or xlink:href. None for any other namespace."""
    if not name.startswith("{"):
        return name
    return "href" if _local(name, XLINK) == "href" else None


def _check(element: ElementTree.Element) -> None:
    tag = _local(element.tag, SVG)
    if tag is None or tag not in ELEMENTS:
        raise UnsafeLogo(f"the <{element.tag}> element is not allowed in a logo")
    for raw_name, value in element.attrib.items():
        name = _attribute_name(raw_name)
        if name is not None and name.lower().startswith("on"):
            raise UnsafeLogo(f"the {name} event attribute is not allowed in a logo")
        if name is None or name not in ATTRIBUTES:
            raise UnsafeLogo(f"the {raw_name} attribute on <{tag}> is not allowed in a logo")
        if name == "href" and not value.startswith("#"):
            raise UnsafeLogo(f"<{tag}> links to {value!r}; a logo may only link inside itself")
        if "url(" in _LOCAL_URL.sub("", value).lower():
            raise UnsafeLogo(f"<{tag}> {name} loads {value!r}; a logo may only refer to itself")
    for child in element:
        _check(child)


def sanitise_logo(svg: str) -> str:
    """The logo rebuilt from its parsed elements, or UnsafeLogo naming the first problem."""
    size = len(svg.encode("utf-8"))
    if size > MAX_LOGO_BYTES:
        raise UnsafeLogo(f"the logo is {size} bytes; the limit is {MAX_LOGO_BYTES}")
    if _DECLARATION.search(svg):
        raise UnsafeLogo("DOCTYPE and ENTITY declarations are not allowed in a logo")
    try:
        root = ElementTree.fromstring(svg)
    except ElementTree.ParseError as error:
        raise UnsafeLogo(f"the logo is not valid SVG: {error}") from error
    if _local(root.tag, SVG) != "svg":
        raise UnsafeLogo("the logo must be an <svg> element in the SVG namespace")
    _check(root)
    return ElementTree.tostring(root, encoding="unicode")


def _checked_png(content: bytes) -> bytes:
    """The PNG as sent, once its header shows a real PNG of a sensible size. Browsers draw PNGs
    in a sandbox that runs nothing, so the pixels themselves need no checking."""
    if len(content) > MAX_LOGO_BYTES:
        raise UnsafeLogo(f"the logo is {len(content)} bytes; the limit is {MAX_LOGO_BYTES}")
    header = content[len(_PNG_SIGNATURE) : len(_PNG_SIGNATURE) + _PNG_HEADER.size]
    if not content.startswith(_PNG_SIGNATURE) or len(header) < _PNG_HEADER.size:
        raise UnsafeLogo("the logo is not a PNG file")
    length, chunk, width, height = _PNG_HEADER.unpack(header)
    if length != _PNG_HEADER_LENGTH or chunk != b"IHDR":
        raise UnsafeLogo("the logo is not a valid PNG file")
    if not (0 < width <= MAX_LOGO_SIDE_PX and 0 < height <= MAX_LOGO_SIDE_PX):
        raise UnsafeLogo(
            f"the logo is {width} by {height} pixels; the limit is {MAX_LOGO_SIDE_PX} a side"
        )
    return content


def checked_image(image: Image) -> Image:
    """The image ready to store: an SVG rebuilt safe, a PNG as sent. Raises UnsafeLogo."""
    if image.format is ImageFormat.PNG:
        return Image(_checked_png(image.content), ImageFormat.PNG)
    try:
        svg = image.content.decode("utf-8")
    except UnicodeDecodeError as error:
        raise UnsafeLogo("the logo is not an SVG file") from error
    return Image(sanitise_logo(svg).encode("utf-8"), ImageFormat.SVG)


def checked_logo(logo: BrandLogo) -> BrandLogo:
    """Both of the logo's images ready to store. Raises UnsafeLogo, naming the theme."""
    try:
        light = checked_image(logo.light)
    except UnsafeLogo as error:
        raise UnsafeLogo(f"light logo: {error}") from error
    try:
        dark = checked_image(logo.dark) if logo.dark else None
    except UnsafeLogo as error:
        raise UnsafeLogo(f"dark logo: {error}") from error
    return BrandLogo(light, dark)
