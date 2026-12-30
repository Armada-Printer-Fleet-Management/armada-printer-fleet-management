from abc import abstractmethod

from core_domain.ddd import AbstractAsyncRepository, Page
from core_domain.ids import PrinterQueueId, PrintJobId, UserId
from core_domain.print_job import PrintJob, PrintJobStatus


class PrintJobRepository(AbstractAsyncRepository[PrintJobId, PrintJob]):
    """Where the server keeps print jobs. Implementations live in api/infrastructure, and each
    must pass tests/integration/contract/test_print_job_repository.py. A save must not silently
    overwrite a change saved by another request since this one loaded the job."""

    @abstractmethod
    async def page(
        self,
        page_size: int,
        page_token: str,
        statuses: frozenset[PrintJobStatus] | None = None,
        printer_queue_id: PrinterQueueId | None = None,
    ) -> Page[PrintJob]:
        """Newest first, of only the jobs in statuses when it is given: an empty set matches no
        job. Given a queue as well, only jobs matching both. An empty token starts at the first
        page. Raises InvalidPageToken for a token this repository did not issue."""

    @abstractmethod
    async def page_for_user(
        self,
        user_id: UserId,
        page_size: int,
        page_token: str,
        statuses: frozenset[PrintJobStatus] | None = None,
        printer_queue_id: PrinterQueueId | None = None,
    ) -> Page[PrintJob]:
        """The user's own jobs, paged as page() pages every job."""
