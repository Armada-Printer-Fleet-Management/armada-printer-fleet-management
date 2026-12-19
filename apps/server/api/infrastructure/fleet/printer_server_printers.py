from core_domain.ddd import Page
from core_domain.fleet import Printer
from core_domain.ids import PrinterId

from api.domains.fleet.printer_server import PrinterInfrastructure
from api.domains.fleet.repository import PrinterRepository


class PrinterServerPrinters(PrinterRepository):
    """Printer entities, read from the printer server. It only reads."""

    def __init__(self, printer_server: PrinterInfrastructure) -> None:
        self._printer_server = printer_server

    async def get(self, entity_id: PrinterId) -> Printer:
        return await self._printer_server.get(entity_id)

    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        return await self._printer_server.page(page_size, page_token)
