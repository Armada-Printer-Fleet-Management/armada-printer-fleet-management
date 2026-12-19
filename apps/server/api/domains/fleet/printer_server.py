from typing import Protocol

from core_domain.ddd import Page
from core_domain.fleet import Printer
from core_domain.ids import CommandId, FileId, PrinterId, PrintJobId


class PrinterInfrastructure(Protocol):
    """
    The application server's way to the printer server. Implementations are in api/infrastructure.

    Reads take no command ID, because reading twice does no harm.

    Every command that changes a printer takes a command ID. Make one ID for each action, such as
    one click on Dispatch. A retry of that action sends the same ID. When the printer server has
    seen the ID before, it returns the result it recorded and does nothing else, so a retry never
    starts a print twice.
    """

    async def get(self, printer_id: PrinterId) -> Printer:
        """The printer with its latest status. Raises EntityNotFound for an unknown printer."""
        ...

    async def page(self, page_size: int, page_token: str) -> Page[Printer]:
        """An empty token starts at the first page. Raises InvalidPageToken for a token this
        printer server did not issue."""
        ...

    async def dispatch(
        self,
        command_id: CommandId,
        printer_id: PrinterId,
        print_job_id: PrintJobId,
        file_id: FileId,
    ) -> Printer:
        """Sends the job's file to the printer and starts it. The printer server checks the file's
        size and SHA-256 before it uploads it."""
        ...

    async def cancel(
        self, command_id: CommandId, printer_id: PrinterId, print_job_id: PrintJobId
    ) -> Printer:
        """Cancels the job's print. The cancel stays pending until the printer confirms it has
        stopped. Raises RuleViolation when the printer is not holding that job, so a late cancel
        never stops the next print."""
        ...

    async def release(self, command_id: CommandId, printer_id: PrinterId) -> Printer:
        """Marks a Finished or Error printer as ready for its next job.

        To confirm, see ARM-270: this may only be Armada's own record, not a printer command."""
        ...
