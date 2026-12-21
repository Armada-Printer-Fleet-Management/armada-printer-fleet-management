from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest

from core_domain.brand import NAME_MAX_LENGTH, Brand, BrandPalette, require_unchanged
from core_domain.ddd import RuleViolation

NOW = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
LATER = NOW + timedelta(minutes=5)


def palette(**changes: str) -> BrandPalette:
    colours = dict.fromkeys(
        (
            "primary",
            "primary_foreground",
            "accent",
            "accent_foreground",
            "background",
            "foreground",
            "card",
            "secondary",
            "sidebar",
            "muted_foreground",
            "border",
        ),
        "#123456",
    )
    return BrandPalette(**(colours | changes))


PALETTE = palette()


def create(
    name: str | None = "Sample Org",
    light: BrandPalette | None = PALETTE,
    dark: BrandPalette | None = PALETTE,
) -> Brand:
    return Brand.create(name=name, logo=None, light=light, dark=dark, now=NOW)


def test_a_brand_with_both_palettes_keeps_them() -> None:
    brand = create()

    assert brand.palettes is not None
    assert brand.palettes.light == palette()


def test_a_brand_with_no_colours_keeps_the_defaults() -> None:
    brand = create(light=None, dark=None)

    assert brand.palettes is None


@pytest.mark.parametrize("missing", ["light", "dark"])
def test_one_palette_without_the_other_is_refused(missing: str) -> None:
    with pytest.raises(RuleViolation, match="together"):
        create(**{missing: None})


@pytest.mark.parametrize("colour", ["#fff", "red", "#12345", "#1234567", "#gggggg", ""])
def test_a_colour_that_is_not_rrggbb_is_refused(colour: str) -> None:
    with pytest.raises(RuleViolation, match="primary"):
        palette(primary=colour)


def test_a_long_name_or_one_with_a_line_break_is_refused() -> None:
    with pytest.raises(RuleViolation, match="name"):
        create(name="x" * (NAME_MAX_LENGTH + 1))
    with pytest.raises(RuleViolation, match="name"):
        create(name="Two\nLines")


def test_a_blank_name_is_no_name() -> None:
    assert create(name="   ").name is None


def test_an_update_replaces_everything_and_moves_the_version_on() -> None:
    brand = create()

    brand.update(name=None, logo=None, light=None, dark=None, now=LATER)

    assert (brand.name, brand.palettes, brand.updated_at) == (None, None, LATER)
    assert brand.created_at == NOW


def test_a_change_from_the_current_version_is_allowed() -> None:
    require_unchanged(create(), NOW)
    require_unchanged(None, None)


@pytest.mark.parametrize(
    ("current", "expected"),
    [
        (create(), LATER),
        (create(), None),
        (None, NOW),
    ],
    ids=["someone saved since", "someone created one", "someone deleted it"],
)
def test_a_change_from_an_old_copy_is_refused(
    current: Brand | None, expected: datetime | None
) -> None:
    with pytest.raises(RuleViolation, match="changed by someone else"):
        require_unchanged(current, expected)


def test_brands_are_equal_by_id() -> None:
    assert create() == replace(create(), name="Other")
