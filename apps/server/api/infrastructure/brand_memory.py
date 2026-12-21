# Keeps the brand in process memory, for tests that need a BrandRepository without Postgres.
# The server uses SqlBrandRepository.
from dataclasses import replace

from core_domain.brand import Brand
from core_domain.ddd import EntityNotFound
from core_domain.ids import BrandId

from api.domains.brand.repository import BrandRepository


class InMemoryBrandRepository(BrandRepository):
    def __init__(self, brand: Brand | None = None) -> None:
        self._brands = {brand.id: brand} if brand else {}

    async def get(self, entity_id: BrandId) -> Brand:
        if entity_id not in self._brands:
            raise EntityNotFound(entity_id)
        return replace(self._brands[entity_id])

    async def save(self, entity: Brand) -> None:
        self._brands[entity.id] = replace(entity)

    async def delete(self, entity_id: BrandId) -> None:
        self._brands.pop(entity_id, None)
