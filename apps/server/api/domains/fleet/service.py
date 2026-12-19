import asyncio
from collections.abc import Awaitable, Callable
from datetime import datetime

from core_domain.ddd import Page, RuleViolation, Service, Unavailable
from core_domain.fleet import Printer, PrinterType, printer_types
from core_domain.ids import CommandId, FileId, PrinterId, PrintJobId

from api.common.paging import PageSizes
from api.domains.fleet.printer_server import PrinterInfrastructure
from api.domains.fleet.repository import PrinterRepository

PAGE_SIZES = PageSizes(default=50, maximum=100)
# Bounds on reading the whole fleet, so a repository that keeps returning pages, or answers
# slowly, cannot hold the request open: 50 pages of the largest page size.
_MAX_PAGES = 50
_TIMEOUT_S = 10.0


class PrinterService(Service[PrinterRepository]):
    """Reads printers through the repository and sends commands through the printer server."""

    def __init__(
        self,
        repository: PrinterRepository,
        printer_server: PrinterInfrastructure,
        clock: Callable[[], datetime],
    ) -> None:
        super().__init__(repository)
        self._printer_server = printer_server
        self._clock = clock

    async def get(self, printer_id: PrinterId) -> Printer:
        return await self._repository.get(printer_id)

    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        return await self._repository.page(PAGE_SIZES.size(page_size), page_token)

    async def types(self) -> list[PrinterType]:
        """The distinct kinds of printer in the fleet, which is all a student may learn of it.
        Raises Unavailable when the fleet cannot be read within the page and time bounds."""
        printers: list[Printer] = []
        token = ""
        try:
            async with asyncio.timeout(_TIMEOUT_S):
                for _ in range(_MAX_PAGES):
                    page = await self._repository.page(PAGE_SIZES.maximum, token)
                    printers.extend(page.items)
                    if not page.next_page_token:
                        return printer_types(printers)
                    token = page.next_page_token
        except TimeoutError as error:
            raise Unavailable("the printer fleet") from error
        raise Unavailable("the printer fleet")

    async def dispatch(
        self, printer_id: PrinterId, print_job_id: PrintJobId, file_id: FileId
    ) -> Printer:
        """Starts the job on the printer. Raises RuleViolation, sending nothing, if the printer
        cannot take a job. One call is one action, so it gets one command ID."""
        printer = await self._repository.get(printer_id)
        printer.dispatch(print_job_id, self._clock())
        return await self._printer_server.dispatch(
            CommandId.new(), printer_id, print_job_id, file_id
        )

    async def release(
        self,
        printer_id: PrinterId,
        holds_printer: Callable[[PrintJobId], Awaitable[bool]],
    ) -> Printer:
        """Readies a Finished or Error printer for its next job. Raises RuleViolation, sending
        nothing, for any other printer, or while holds_printer says its job is not settled: a
        released printer reports no job, so that job could never move on."""
        printer = await self._repository.get(printer_id)
        print_job_id = printer.print_job_id
        printer.release(self._clock())
        if print_job_id is not None and await holds_printer(print_job_id):
            raise RuleViolation(
                "This printer's print job is still in progress. "
                "Mark the job finished or failed before readying the printer"
            )
        return await self._printer_server.release(CommandId.new(), printer_id)
