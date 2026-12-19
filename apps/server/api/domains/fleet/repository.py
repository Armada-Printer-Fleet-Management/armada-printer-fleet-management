from abc import abstractmethod

from core_domain.ddd import AbstractAsyncReadRepository, Page
from core_domain.fleet import Printer
from core_domain.ids import PrinterId


class PrinterRepository(AbstractAsyncReadRepository[PrinterId, Printer]):
    """Where the server reads printer entities from. Commands go to PrinterInfrastructure."""

    @abstractmethod
    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        """An empty token starts at the first page. Raises InvalidPageToken for a token this
        repository did not issue."""
