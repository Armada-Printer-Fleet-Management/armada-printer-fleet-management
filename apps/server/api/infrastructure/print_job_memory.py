# Keeps print jobs in process memory, for tests that need a PrintJobRepository without Postgres.
# The server uses SqlPrintJobRepository; both pass
# tests/integration/contract/test_print_job_repository.py.
from collections.abc import Iterable
from dataclasses import replace

from core_domain.ddd import EntityNotFound, Page
from core_domain.ids import PrinterQueueId, PrintJobId, UserId
from core_domain.print_job import PrintJob, PrintJobStatus

from api.domains.print_job.repository import PrintJobRepository
from api.infrastructure.page import newest_first_page


def _matches(
    print_job: PrintJob,
    statuses: frozenset[PrintJobStatus] | None,
    printer_queue_id: PrinterQueueId | None,
) -> bool:
    return (statuses is None or print_job.status in statuses) and (
        printer_queue_id is None or print_job.printer_queue_id == printer_queue_id
    )


class InMemoryPrintJobRepository(PrintJobRepository):
    def __init__(self, print_jobs: Iterable[PrintJob] = ()) -> None:
        self._print_jobs = {print_job.id: print_job for print_job in print_jobs}

    async def get(self, entity_id: PrintJobId) -> PrintJob:
        if entity_id not in self._print_jobs:
            raise EntityNotFound(entity_id)
        # A copy, as a database would return, so a change is only stored once it is saved.
        return replace(self._print_jobs[entity_id])

    async def save(self, entity: PrintJob) -> None:
        self._print_jobs[entity.id] = replace(entity)

    async def page(
        self,
        page_size: int,
        page_token: str,
        statuses: frozenset[PrintJobStatus] | None = None,
        printer_queue_id: PrinterQueueId | None = None,
    ) -> Page[PrintJob]:
        matching = (
            job for job in self._print_jobs.values() if _matches(job, statuses, printer_queue_id)
        )
        return self._copied(newest_first_page(matching, page_size, page_token))

    async def page_for_user(
        self,
        user_id: UserId,
        page_size: int,
        page_token: str,
        statuses: frozenset[PrintJobStatus] | None = None,
        printer_queue_id: PrinterQueueId | None = None,
    ) -> Page[PrintJob]:
        owned = (
            job
            for job in self._print_jobs.values()
            if job.user_id == user_id and _matches(job, statuses, printer_queue_id)
        )
        return self._copied(newest_first_page(owned, page_size, page_token))

    @staticmethod
    def _copied(page: Page[PrintJob]) -> Page[PrintJob]:
        return Page([replace(job) for job in page.items], page.next_page_token)
