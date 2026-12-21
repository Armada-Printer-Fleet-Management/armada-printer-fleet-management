from abc import abstractmethod

from core_domain.brand import Brand
from core_domain.ddd import AbstractAsyncRepository
from core_domain.ids import BrandId


class BrandRepository(AbstractAsyncRepository[BrandId, Brand]):
    """Where the server keeps the installation's brand. Implementations live in
    api/infrastructure. get raises EntityNotFound while there is none."""

    @abstractmethod
    async def delete(self, entity_id: BrandId) -> None:
        """Removes the brand, its colours and its logo together. Nothing happens if there is
        none."""
