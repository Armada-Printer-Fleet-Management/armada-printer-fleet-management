import hashlib
from typing import Literal

from core_domain.brand import Brand, BrandLogo
from core_domain.common import Image, ImageFormat
from fastapi import APIRouter, HTTPException, Request, Response, status

from api.common.consts import API_PREFIX, BRAND_LOGO_PATH, BRAND_STYLESHEET_PATH
from api.domains.brand.service import BrandService
from api.routers.domain_errors import domain_errors_as_http

type LogoTheme = Literal["light", "dark"]

_MEDIA_TYPES = {ImageFormat.SVG: "image/svg+xml", ImageFormat.PNG: "image/png"}


def _digest(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()[:32]


def _css_string(text: str) -> str:
    """A CSS string literal. The entity refuses control characters, so only these two escape."""
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'


def _image(logo: BrandLogo, theme: LogoTheme) -> Image:
    return logo.light if theme == "light" else logo.for_dark()


def _logo_url(logo: BrandLogo, theme: LogoTheme) -> str:
    # The digest changes with the logo, so a browser never shows the old one from its cache.
    path = f"{API_PREFIX}{BRAND_LOGO_PATH}".format(theme=theme)
    return f'url("{path}?v={_digest(_image(logo, theme).content)}")'


def stylesheet(brand: Brand | None) -> str:
    """The --brand-* variables that packages/ui-kit/src/theme/defaults.css reads, and the name
    and logos the apps read. Empty without a brand, so the defaults apply."""
    if brand is None:
        return ""
    declarations: list[str] = []
    if brand.name:
        declarations.append(f"--brand-name: {_css_string(brand.name)};")
    if brand.logo:
        # By URL, because the web app's Content Security Policy blocks data: images.
        declarations.append(f"--brand-logo-light: {_logo_url(brand.logo, 'light')};")
        declarations.append(f"--brand-logo-dark: {_logo_url(brand.logo, 'dark')};")
    if brand.palettes:
        dark = brand.palettes.dark.colours()
        for token, light in brand.palettes.light.colours().items():
            declarations.append(f"--brand-{token}: light-dark({light}, {dark[token]});")
    if not declarations:
        return ""
    body = "\n".join(f"  {declaration}" for declaration in declarations)
    return f"/* The installation's brand, built by the server. */\n:root {{\n{body}\n}}\n"


def _revalidated(request: Request, content: bytes, media_type: str) -> Response:
    """The content with an ETag, or a 304 when the caller already has it. Always revalidated, so a
    change shows on the next load."""
    etag = f'"{_digest(content)}"'
    headers = {"ETag": etag, "Cache-Control": "no-cache"}
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)
    return Response(content, media_type=media_type, headers=headers)


def brand_router(brands: BrandService) -> APIRouter:
    router = APIRouter(
        tags=["Brand"],
        responses={
            status.HTTP_304_NOT_MODIFIED: {"description": "Unchanged since the ETag sent"},
            status.HTTP_503_SERVICE_UNAVAILABLE: {"description": "The database is unavailable"},
        },
    )

    @router.get(
        BRAND_STYLESHEET_PATH,
        response_class=Response,
        responses={
            status.HTTP_200_OK: {"content": {"text/css": {}}, "description": "The brand"},
        },
    )
    async def brand_stylesheet(request: Request) -> Response:
        """The brand as CSS variables, linked by the web app before its first paint and cached
        by the desktop. Empty when no brand is active."""
        with domain_errors_as_http():
            brand = await brands.brand()
        return _revalidated(request, stylesheet(brand).encode(), "text/css")

    @router.get(
        BRAND_LOGO_PATH,
        response_class=Response,
        responses={
            status.HTTP_200_OK: {
                "content": {media_type: {} for media_type in _MEDIA_TYPES.values()},
                "description": "The logo, SVG or PNG",
            },
            status.HTTP_404_NOT_FOUND: {"description": "No brand, or a brand without a logo"},
        },
    )
    async def brand_logo(theme: LogoTheme, request: Request) -> Response:
        """The brand's logo for one theme, which the stylesheet links. Without a dark logo, the
        dark theme gets the light one."""
        with domain_errors_as_http():
            brand = await brands.brand()
        if brand is None or brand.logo is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "No brand logo is in use")
        image = _image(brand.logo, theme)
        return _revalidated(request, image.content, _MEDIA_TYPES[image.format])

    return router
