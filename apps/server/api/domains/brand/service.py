from collections.abc import Callable
from datetime import datetime

from core_domain.brand import (
    INSTALLATION_BRAND,
    Brand,
    BrandLogo,
    BrandPalette,
    require_unchanged,
)
from core_domain.ddd import EntityNotFound, Service

from api.domains.brand.repository import BrandRepository


class BrandService(Service[BrandRepository]):
    def __init__(self, repository: BrandRepository, clock: Callable[[], datetime]) -> None:
        super().__init__(repository)
        self._clock = clock

    async def brand(self) -> Brand | None:
        """The installation's brand, or None, and the apps draw the default themes."""
        try:
            return await self._repository.get(INSTALLATION_BRAND)
        except EntityNotFound:
            return None

    async def update(
        self,
        *,
        name: str | None,
        logo: BrandLogo | None,
        light: BrandPalette | None,
        dark: BrandPalette | None,
        expected_updated_at: datetime | None,
    ) -> Brand:
        """Replaces the brand, or creates it. Raises RuleViolation and saves nothing if it breaks
        a rule, or if someone changed the brand since expected_updated_at."""
        current = await self.brand()
        require_unchanged(current, expected_updated_at)
        now = self._clock()
        if current is None:
            current = Brand.create(name=name, logo=logo, light=light, dark=dark, now=now)
        else:
            current.update(name=name, logo=logo, light=light, dark=dark, now=now)
        await self._repository.save(current)
        return current

    async def delete(self, *, expected_updated_at: datetime | None) -> None:
        """Removes the brand. Raises RuleViolation if someone changed it since
        expected_updated_at."""
        require_unchanged(await self.brand(), expected_updated_at)
        await self._repository.delete(INSTALLATION_BRAND)
