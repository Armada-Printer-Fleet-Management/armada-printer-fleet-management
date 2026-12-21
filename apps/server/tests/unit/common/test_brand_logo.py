import pytest
from core_domain.common import Image, ImageFormat

from api.common.brand_logo import MAX_LOGO_BYTES, MAX_LOGO_SIDE_PX, UnsafeLogo, checked_image
from tests.brands import png

NAMESPACE = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"'


def svg(body: str) -> Image:
    return Image(f"<svg {NAMESPACE}>{body}</svg>".encode(), ImageFormat.SVG)


def test_a_clean_svg_logo_comes_through_rebuilt() -> None:
    logo = svg(
        "<!-- a comment --><defs><linearGradient id='g'><stop offset='0' stop-color='#f00'/>"
        "</linearGradient></defs><g><path d='M0 0h8v8H0z' fill='url(#g)'/>"
        "<use xlink:href='#g'/></g>"
    )

    checked = checked_image(logo)

    text = checked.content.decode()
    assert checked.format is ImageFormat.SVG
    assert "linearGradient" in text and 'fill="url(#g)"' in text and "#g" in text
    assert "a comment" not in text


@pytest.mark.parametrize(
    "declaration",
    ['<!DOCTYPE svg [<!ENTITY big "x">]>', '<!ENTITY big "x">', "<!doctype svg>"],
)
def test_a_doctype_or_entity_is_refused(declaration: str) -> None:
    logo = Image(f"{declaration}<svg {NAMESPACE}/>".encode(), ImageFormat.SVG)

    with pytest.raises(UnsafeLogo, match="DOCTYPE and ENTITY"):
        checked_image(logo)


@pytest.mark.parametrize(
    ("body", "found"),
    [
        ("<script>alert(1)</script>", "script"),
        ("<foreignObject><p>hi</p></foreignObject>", "foreignObject"),
        ("<rect onload='alert(1)'/>", "onload"),
    ],
)
def test_script_content_is_refused(body: str, found: str) -> None:
    with pytest.raises(UnsafeLogo, match=found):
        checked_image(svg(body))


@pytest.mark.parametrize(
    "body",
    [
        "<use xlink:href='https://localhost/evil.svg#x'/>",
        "<use href='/api/other'/>",
        "<rect fill='url(https://localhost/a.png)'/>",
    ],
)
def test_a_link_outside_the_logo_is_refused(body: str) -> None:
    with pytest.raises(UnsafeLogo):
        checked_image(svg(body))


def test_a_png_logo_is_kept_exactly_as_sent() -> None:
    content = png(40, 20)

    checked = checked_image(Image(content, ImageFormat.PNG))

    assert checked == Image(content, ImageFormat.PNG)


@pytest.mark.parametrize(
    "content",
    [b"<svg/>", b"\x89PNG\r\n\x1a\n", b"\x89PNG\r\n\x1a\n" + png()[16:]],
    ids=["not a png", "signature only", "no header"],
)
def test_a_file_that_is_not_a_png_is_refused(content: bytes) -> None:
    with pytest.raises(UnsafeLogo, match="PNG"):
        checked_image(Image(content, ImageFormat.PNG))


@pytest.mark.parametrize(
    ("width", "height"), [(MAX_LOGO_SIDE_PX + 1, 1), (1, MAX_LOGO_SIDE_PX + 1)]
)
def test_a_png_too_large_a_side_is_refused(width: int, height: int) -> None:
    with pytest.raises(UnsafeLogo, match="pixels"):
        checked_image(Image(png(width, height), ImageFormat.PNG))


def test_a_png_over_the_size_limit_is_refused() -> None:
    oversized = png() + b"\x00" * MAX_LOGO_BYTES

    with pytest.raises(UnsafeLogo, match="bytes"):
        checked_image(Image(oversized, ImageFormat.PNG))
