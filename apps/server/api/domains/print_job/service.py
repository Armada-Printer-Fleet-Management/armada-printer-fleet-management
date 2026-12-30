from collections.abc import Awaitable, Callable, Collection
from datetime import datetime

from core_domain.ddd import EntityNotFound, Page, Service, change_async
from core_domain.ids import FileId, PrinterId, PrinterQueueId, PrintJobId, UserId
from core_domain.print_job import (
    PrintJob,
    PrintJobStatus,
    StudentPrintJobStatus,
    stored_statuses,
)

from api.common.paging import PageSizes
from api.domains.print_job.repository import PrintJobRepository

PAGE_SIZES = PageSizes(default=50, maximum=100)


def _require_visible(print_job: PrintJob, user_id: UserId, sees_every_job: bool) -> None:
    """Reports a job the user may not see exactly as an unknown one, so other users' job IDs
    cannot be probed."""
    if not print_job.visible_to(user_id, sees_every_job):
        raise EntityNotFound(print_job.id)


class PrintJobService(Service[PrintJobRepository]):
    def __init__(self, repository: PrintJobRepository, clock: Callable[[], datetime]) -> None:
        super().__init__(repository)
        self._clock = clock

    async def print_job(self, print_job_id: PrintJobId) -> PrintJob:
        return await self._repository.get(print_job_id)

    async def print_job_for(
        self, print_job_id: PrintJobId, user_id: UserId, sees_every_job: bool
    ) -> PrintJob:
        """The job, if the user may see it."""
        print_job = await self._repository.get(print_job_id)
        _require_visible(print_job, user_id, sees_every_job)
        return print_job

    async def page(self, page_size: int, page_token: str) -> Page[PrintJob]:
        return await self._repository.page(PAGE_SIZES.size(page_size), page_token)

    async def page_visible_to(
        self,
        user_id: UserId,
        sees_every_job: bool,
        page_size: int,
        page_token: str,
        shown: Collection[PrintJobStatus | StudentPrintJobStatus] | None = None,
        printer_queue_id: PrinterQueueId | None = None,
    ) -> Page[PrintJob]:
        """Every job for someone who sees every job, otherwise only the user's own. Given shown,
        only jobs whose status, as the user sees it, is one of those: a status the user is never
        shown matches nothing, so a student cannot find jobs by a staff-only status. Given a
        queue, only the jobs in it."""
        size = PAGE_SIZES.size(page_size)
        statuses = None
        if shown is not None:
            statuses = stored_statuses(
                [status for status in shown if isinstance(status, PrintJobStatus) == sees_every_job]
            )
        if sees_every_job:
            return await self._repository.page(size, page_token, statuses, printer_queue_id)
        return await self._repository.page_for_user(
            user_id, size, page_token, statuses, printer_queue_id
        )

    async def create(self, user_id: UserId, user_notes: str) -> PrintJob:
        print_job = PrintJob.create(user_id, user_notes, self._clock())
        await self._repository.save(print_job)
        return print_job

    async def attach_new_file(
        self,
        print_job_id: PrintJobId,
        user_id: UserId,
        sees_every_job: bool,
        new_file: Callable[[], Awaitable[FileId]],
    ) -> PrintJob:
        """Attaches the file new_file creates. It is called only once the user is known to see the
        job and the job to accept a file, so a refusal leaves no file behind."""
        now = self._clock()

        async def rule(print_job: PrintJob) -> None:
            _require_visible(print_job, user_id, sees_every_job)
            print_job.require_can_attach_file()
            print_job.attach_file(await new_file(), now)

        return await change_async(self._repository, print_job_id, rule)

    async def draft_file(
        self, print_job_id: PrintJobId, user_id: UserId, sees_every_job: bool
    ) -> FileId:
        return (await self.print_job_for(print_job_id, user_id, sees_every_job)).draft_file()

    async def detach_file(
        self, print_job_id: PrintJobId, user_id: UserId, sees_every_job: bool
    ) -> PrintJob:
        now = self._clock()

        def rule(print_job: PrintJob) -> None:
            _require_visible(print_job, user_id, sees_every_job)
            print_job.detach_file(now)

        return await change_async(self._repository, print_job_id, rule)

    async def submit(
        self,
        print_job_id: PrintJobId,
        user_id: UserId,
        sees_every_job: bool,
        is_uploaded: Callable[[FileId], Awaitable[bool]],
        printer_queue_id: PrinterQueueId,
    ) -> PrintJob:
        """Submits the job into the queue, checking the upload of the file on the same copy that
        is saved."""
        now = self._clock()

        async def rule(print_job: PrintJob) -> None:
            _require_visible(print_job, user_id, sees_every_job)
            file_id = print_job.file_id
            uploaded = file_id is not None and await is_uploaded(file_id)
            print_job.submit(uploaded, printer_queue_id, now)

        return await change_async(self._repository, print_job_id, rule)

    async def start_review(self, print_job_id: PrintJobId) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository, print_job_id, lambda print_job: print_job.start_review(now)
        )

    async def approve(self, print_job_id: PrintJobId) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository, print_job_id, lambda print_job: print_job.approve(now)
        )

    async def reject(self, print_job_id: PrintJobId, reason: str) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository, print_job_id, lambda print_job: print_job.reject(reason, now)
        )

    async def assign(
        self,
        print_job_id: PrintJobId,
        printer_id: PrinterId,
        dispatch: Callable[[], Awaitable[bool]],
    ) -> PrintJob:
        """Assigns the job once dispatch confirms the printer accepted it. dispatch is called only
        once the job is known to be assignable, so a refused job never reaches a printer."""
        now = self._clock()

        async def rule(print_job: PrintJob) -> None:
            print_job.require_can_assign()
            print_job.assign(printer_id, await dispatch(), now)

        return await change_async(self._repository, print_job_id, rule)

    async def start_printing(self, print_job_id: PrintJobId, printer_printing: bool) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository,
            print_job_id,
            lambda print_job: print_job.start_printing(printer_printing, now),
        )

    async def finish(self, print_job_id: PrintJobId, printer_finished: bool) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository,
            print_job_id,
            lambda print_job: print_job.finish(printer_finished, now),
        )

    async def complete(self, print_job_id: PrintJobId) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository, print_job_id, lambda print_job: print_job.complete(now)
        )

    async def fail(self, print_job_id: PrintJobId, reason: str) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository, print_job_id, lambda print_job: print_job.fail(reason, now)
        )

    async def move_to_queue(
        self, print_job_id: PrintJobId, printer_queue_id: PrinterQueueId
    ) -> PrintJob:
        now = self._clock()
        return await change_async(
            self._repository,
            print_job_id,
            lambda print_job: print_job.move_to_queue(printer_queue_id, now),
        )
