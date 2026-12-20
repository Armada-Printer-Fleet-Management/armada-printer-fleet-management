from collections.abc import Collection
from dataclasses import dataclass
from datetime import datetime
from enum import Enum, auto
from typing import Self

from core_domain.ddd import Entity, RuleViolation
from core_domain.ids import FileId, PrinterId, PrinterQueueId, PrintJobId, UserId


class PrintJobStatus(Enum):
    """Mirrors print_job.v1.PrintJobStatus, without UNSPECIFIED, which is never valid."""

    DRAFT = auto()
    SUBMITTED = auto()
    UNDER_REVIEW = auto()
    APPROVED = auto()
    REJECTED = auto()
    ASSIGNED = auto()
    PRINTING = auto()
    FINISHED = auto()
    COMPLETED = auto()
    FAILED = auto()
    CANCELLED = auto()


class StudentPrintJobStatus(Enum):
    """What a student is told about a job. Its own enum so that a student-only value can never be
    stored. Each name is a print_job.v1.PrintJobStatus value."""

    DRAFT = auto()
    SUBMITTED = auto()
    IN_PROGRESS = auto()
    COMPLETED = auto()
    REJECTED = auto()
    NOT_PRINTED = auto()


# Complete, so that a new stored status fails loudly until someone decides what students see.
_SHOWN_TO_STUDENTS = {
    PrintJobStatus.DRAFT: StudentPrintJobStatus.DRAFT,
    PrintJobStatus.SUBMITTED: StudentPrintJobStatus.SUBMITTED,
    PrintJobStatus.UNDER_REVIEW: StudentPrintJobStatus.IN_PROGRESS,
    PrintJobStatus.APPROVED: StudentPrintJobStatus.IN_PROGRESS,
    PrintJobStatus.REJECTED: StudentPrintJobStatus.REJECTED,
    PrintJobStatus.ASSIGNED: StudentPrintJobStatus.IN_PROGRESS,
    PrintJobStatus.PRINTING: StudentPrintJobStatus.IN_PROGRESS,
    PrintJobStatus.FINISHED: StudentPrintJobStatus.IN_PROGRESS,
    PrintJobStatus.COMPLETED: StudentPrintJobStatus.COMPLETED,
    PrintJobStatus.FAILED: StudentPrintJobStatus.NOT_PRINTED,
    PrintJobStatus.CANCELLED: StudentPrintJobStatus.NOT_PRINTED,
}


def stored_statuses(
    shown: Collection[PrintJobStatus | StudentPrintJobStatus],
) -> frozenset[PrintJobStatus]:
    """The stored statuses behind statuses as someone sees them: a stored status covers itself,
    a student status every stored status shown as it."""
    return frozenset(
        stored
        for stored, student in _SHOWN_TO_STUDENTS.items()
        if stored in shown or student in shown
    )


@dataclass(eq=False)
class PrintJob(Entity[PrintJobId]):
    """A request to print one file. Shared by every app; only the remote server persists a change
    to one, so on a client these rules are advisory."""

    id: PrintJobId
    user_id: UserId
    status: PrintJobStatus
    created_at: datetime
    updated_at: datetime
    user_notes: str = ""
    printer_queue_id: PrinterQueueId | None = None
    file_id: FileId | None = None
    status_reason: str | None = None
    printer_id: PrinterId | None = None

    @classmethod
    def create(cls, user_id: UserId, user_notes: str, now: datetime) -> Self:
        return cls(PrintJobId.new(), user_id, PrintJobStatus.DRAFT, now, now, user_notes)

    def visible_to(self, user_id: UserId, sees_every_job: bool) -> bool:
        """Whether the user may see this job: their own, or any job when they see every job."""
        return sees_every_job or self.user_id == user_id

    def visible_status(self, sees_every_status: bool) -> PrintJobStatus | StudentPrintJobStatus:
        """The status to show: the real one to someone who sees every status, otherwise what a
        student is told."""
        if sees_every_status:
            return self.status
        return _SHOWN_TO_STUDENTS[self.status]

    def can_attach_file(self) -> bool:
        return self.status is PrintJobStatus.DRAFT

    def require_can_attach_file(self) -> None:
        if not self.can_attach_file():
            # Fixed text, since students reach this and must not learn the stored status.
            raise RuleViolation(
                "This print job is no longer a draft, so its file cannot be changed"
            )

    def attach_file(self, file_id: FileId, now: datetime) -> None:
        self.require_can_attach_file()
        self.file_id = file_id
        self.updated_at = now

    def draft_file(self) -> FileId:
        """The draft's file, whose bytes may be uploaded or deleted. Raises RuleViolation past
        draft, so a job under review keeps the bytes it was submitted with, or with no file."""
        self.require_can_attach_file()
        if self.file_id is None:
            raise RuleViolation("This print job has no file")
        return self.file_id

    def detach_file(self, now: datetime) -> None:
        self.draft_file()
        self.file_id = None
        self.updated_at = now

    def can_submit(self, file_uploaded: bool) -> bool:
        return self.status is PrintJobStatus.DRAFT and self.file_id is not None and file_uploaded

    def submit(self, file_uploaded: bool, printer_queue_id: PrinterQueueId, now: datetime) -> None:
        if self.status is not PrintJobStatus.DRAFT:
            raise RuleViolation("This print job is no longer a draft, so it cannot be submitted")
        if not self.can_submit(file_uploaded):
            raise RuleViolation("A print job cannot be submitted until its file is uploaded")
        self.status = PrintJobStatus.SUBMITTED
        self.printer_queue_id = printer_queue_id
        self.updated_at = now

    def can_move_to_queue(self) -> bool:
        return self.status in (
            PrintJobStatus.SUBMITTED,
            PrintJobStatus.UNDER_REVIEW,
            PrintJobStatus.APPROVED,
        )

    def move_to_queue(self, printer_queue_id: PrinterQueueId, now: datetime) -> None:
        if not self.can_move_to_queue():
            raise RuleViolation(f"A {self.status.name} print job cannot change queue")
        self.printer_queue_id = printer_queue_id
        self.updated_at = now

    def can_start_review(self) -> bool:
        return self.status is PrintJobStatus.SUBMITTED

    def start_review(self, now: datetime) -> None:
        if not self.can_start_review():
            raise RuleViolation(f"A {self.status.name} print job cannot be put under review")
        self.status = PrintJobStatus.UNDER_REVIEW
        self.updated_at = now

    def can_approve(self) -> bool:
        return self.status is PrintJobStatus.UNDER_REVIEW

    def approve(self, now: datetime) -> None:
        if not self.can_approve():
            raise RuleViolation(f"A {self.status.name} print job cannot be approved")
        self.status = PrintJobStatus.APPROVED
        self.updated_at = now

    def can_reject(self) -> bool:
        return self.status is PrintJobStatus.UNDER_REVIEW

    def reject(self, reason: str, now: datetime) -> None:
        if not self.can_reject():
            raise RuleViolation(f"A {self.status.name} print job cannot be rejected")
        if not reason.strip():
            raise RuleViolation("A print job cannot be rejected without a reason")
        self.status = PrintJobStatus.REJECTED
        self.status_reason = reason
        self.updated_at = now

    def can_assign(self) -> bool:
        return self.status is PrintJobStatus.APPROVED

    def require_can_assign(self) -> None:
        if not self.can_assign():
            raise RuleViolation(f"A {self.status.name} print job cannot be assigned")

    def assign(self, printer_id: PrinterId, dispatched: bool, now: datetime) -> None:
        """dispatched is the printer server's confirmation that it accepted the job."""
        self.require_can_assign()
        if not dispatched:
            raise RuleViolation("A print job cannot be assigned until its printer accepts it")
        self.status = PrintJobStatus.ASSIGNED
        self.printer_id = printer_id
        self.updated_at = now

    def holds_printer(self) -> bool:
        """Whether its printer must stay as it is until this job settles as Finished or Failed."""
        return self.status in (PrintJobStatus.ASSIGNED, PrintJobStatus.PRINTING)

    def can_start_printing(self, printer_printing: bool) -> bool:
        return self.status is PrintJobStatus.ASSIGNED and printer_printing

    def start_printing(self, printer_printing: bool, now: datetime) -> None:
        """printer_printing is the printer server's report that this job's print started."""
        if self.status is not PrintJobStatus.ASSIGNED:
            raise RuleViolation(f"A {self.status.name} print job cannot start printing")
        if not printer_printing:
            raise RuleViolation("A print job cannot start printing until its printer reports it")
        self.status = PrintJobStatus.PRINTING
        self.updated_at = now

    def can_finish(self, printer_finished: bool) -> bool:
        return self.status is PrintJobStatus.PRINTING and printer_finished

    def finish(self, printer_finished: bool, now: datetime) -> None:
        """printer_finished is the printer server's report that this job's print ended."""
        if self.status is not PrintJobStatus.PRINTING:
            raise RuleViolation(f"A {self.status.name} print job cannot finish")
        if not printer_finished:
            raise RuleViolation("A print job cannot finish until its printer reports it")
        self.status = PrintJobStatus.FINISHED
        self.updated_at = now

    def can_complete(self) -> bool:
        return self.status is PrintJobStatus.FINISHED

    def complete(self, now: datetime) -> None:
        """Staff checked the finished print and accept it; a printer never completes a job."""
        if not self.can_complete():
            raise RuleViolation(f"A {self.status.name} print job cannot be completed")
        self.status = PrintJobStatus.COMPLETED
        self.updated_at = now

    def can_fail(self) -> bool:
        return self.status in (
            PrintJobStatus.ASSIGNED,
            PrintJobStatus.PRINTING,
            PrintJobStatus.FINISHED,
        )

    def fail(self, reason: str, now: datetime) -> None:
        """Staff decide a print failed; a printer reporting an error never fails a job itself."""
        if not self.can_fail():
            raise RuleViolation(f"A {self.status.name} print job cannot be failed")
        if not reason.strip():
            raise RuleViolation("A print job cannot be failed without a reason")
        self.status = PrintJobStatus.FAILED
        self.status_reason = reason
        self.updated_at = now
