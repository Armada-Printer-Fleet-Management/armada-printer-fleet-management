import re
from dataclasses import dataclass, fields
from datetime import datetime
from typing import Self
from uuid import UUID

from core_domain.common import Image
from core_domain.ddd import Entity, RuleViolation
from core_domain.ids import BrandId

# An installation has one brand, so it always has this ID.
INSTALLATION_BRAND = BrandId(UUID("6b1f0c2e-5a0d-4c9e-9f3a-2d7b8e4c1a50"))

NAME_MAX_LENGTH = 80
# Matches  #cf0722  and  #FFFFFF;  refuses  #fff,  red  and  #cf072280
_COLOUR = re.compile(r"#[0-9a-fA-F]{6}")
# Control characters would break the name out of the CSS string brand.css carries it in.
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


@dataclass(frozen=True)
class BrandPalette:
    """One theme's brand colours, the tokens of packages/ui-kit/src/theme/defaults.css that read
    a --brand-* variable. Brands are not checked for contrast; only the default themes are."""

    primary: str
    primary_foreground: str
    accent: str
    accent_foreground: str
    background: str
    foreground: str
    card: str
    secondary: str
    sidebar: str
    muted_foreground: str
    border: str

    def __post_init__(self) -> None:
        for field in fields(self):
            value: str = getattr(self, field.name)
            if not _COLOUR.fullmatch(value):
                raise RuleViolation(f"The brand's {field.name} must be a colour like #2f5d8a")

    def colours(self) -> dict[str, str]:
        """Each token's CSS name, such as primary-foreground, beside its colour."""
        return {field.name.replace("_", "-"): getattr(self, field.name) for field in fields(self)}


@dataclass(frozen=True)
class BrandPalettes:
    light: BrandPalette
    dark: BrandPalette


@dataclass(frozen=True)
class BrandLogo:
    """The logo for the light theme, and optionally a different one for the dark theme. Each image
    is checked by the server before it reaches the entity."""

    light: Image
    dark: Image | None = None

    def for_dark(self) -> Image:
        return self.dark or self.light


@dataclass(eq=False)
class Brand(Entity[BrandId]):
    """What the apps draw instead of the default themes. An installation without one draws the
    defaults."""

    id: BrandId
    name: str | None
    logo: BrandLogo | None
    palettes: BrandPalettes | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def create(
        cls,
        *,
        name: str | None,
        logo: BrandLogo | None,
        light: BrandPalette | None,
        dark: BrandPalette | None,
        now: datetime,
    ) -> Self:
        brand = cls(INSTALLATION_BRAND, None, None, None, now, now)
        brand.update(name=name, logo=logo, light=light, dark=dark, now=now)
        return brand

    def update(
        self,
        *,
        name: str | None,
        logo: BrandLogo | None,
        light: BrandPalette | None,
        dark: BrandPalette | None,
        now: datetime,
    ) -> None:
        """Replaces the whole brand. Both themes get colours or neither does, so a brand never
        draws one theme in its colours and the other in the defaults."""
        if (light is None) != (dark is None):
            raise RuleViolation("Set the brand's light and dark colours together, or neither")
        name = name.strip() if name else None
        if name is not None and (len(name) > NAME_MAX_LENGTH or _CONTROL.search(name)):
            raise RuleViolation(
                f"The brand's name must be at most {NAME_MAX_LENGTH} characters on one line"
            )
        self.name = name or None
        self.logo = logo
        self.palettes = BrandPalettes(light, dark) if light and dark else None
        self.updated_at = now


def require_unchanged(current: Brand | None, expected_updated_at: datetime | None) -> None:
    """Refuses a change made from an out-of-date copy, so one admin never silently undoes
    another's: the caller names the version it started from, or None for no brand at all."""
    current_updated_at = current.updated_at if current else None
    if current_updated_at != expected_updated_at:
        raise RuleViolation("The theme was changed by someone else. Reload to see it.")
