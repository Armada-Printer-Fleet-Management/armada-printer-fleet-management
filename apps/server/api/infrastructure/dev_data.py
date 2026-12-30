"""Development data: what the in-memory repositories start with, what the tests work against, and
what dev_seed.py writes into the development database. One set, so every route to it agrees."""

from dataclasses import dataclass, replace
from datetime import UTC, datetime, timedelta
from uuid import UUID

from core_domain.auth import User, UserRole, UserStatus
from core_domain.brand import INSTALLATION_BRAND, Brand, BrandLogo, BrandPalette, BrandPalettes
from core_domain.common import Image, ImageFormat
from core_domain.content_asset import File, FileType
from core_domain.fleet import Printer, PrinterCapabilities, PrinterStatus
from core_domain.ids import FileId, PrinterId, PrinterQueueId, PrintJobId, UserId
from core_domain.print_job import PrintJob, PrintJobStatus
from core_domain.queue import (
    GENERAL_QUEUE_ID,
    PrinterQueue,
    PrinterQueueMembership,
    PrinterQueueRole,
)

STUB_STUDENT_ID = UserId(UUID("00000000-0000-4000-8000-000000000100"))
STUB_STAFF_ID = UserId(UUID("00000000-0000-4000-8000-000000000101"))
STUB_ADMIN_ID = UserId(UUID("00000000-0000-4000-8000-000000000102"))
# The Keycloak IDs that infra/dev/keycloak-dev-users.sh gives the dev users. Change both together;
# tests/unit/infrastructure/test_dev_data.py fails while they differ.
_STUB_STUDENT_IDENTITY_PROVIDER_REF = "00000000-0000-4000-8000-000000000110"
_STUB_STAFF_IDENTITY_PROVIDER_REF = "00000000-0000-4000-8000-000000000111"
_STUB_ADMIN_IDENTITY_PROVIDER_REF = "00000000-0000-4000-8000-000000000112"
STUB_DRAFT_JOB_ID = PrintJobId(UUID("00000000-0000-4000-8000-000000000001"))
STUB_SUBMITTED_JOB_ID = PrintJobId(UUID("00000000-0000-4000-8000-000000000002"))
STUB_APPROVED_JOB_ID = PrintJobId(UUID("00000000-0000-4000-8000-000000000003"))
STUB_PRINTING_JOB_ID = PrintJobId(UUID("00000000-0000-4000-8000-000000000004"))
STUB_FINISHED_JOB_ID = PrintJobId(UUID("00000000-0000-4000-8000-000000000005"))
STUB_SUBMITTED_FILE_ID = FileId(UUID("00000000-0000-4000-8000-000000000201"))
STUB_APPROVED_FILE_ID = FileId(UUID("00000000-0000-4000-8000-000000000202"))
STUB_PRINTING_FILE_ID = FileId(UUID("00000000-0000-4000-8000-000000000203"))
STUB_FINISHED_FILE_ID = FileId(UUID("00000000-0000-4000-8000-000000000204"))
STUB_IDLE_PRINTER_ID = PrinterId(UUID("00000000-0000-4000-8000-000000000301"))
STUB_SECOND_IDLE_PRINTER_ID = PrinterId(UUID("00000000-0000-4000-8000-000000000302"))
STUB_PRINTING_PRINTER_ID = PrinterId(UUID("00000000-0000-4000-8000-000000000303"))
STUB_FINISHED_PRINTER_ID = PrinterId(UUID("00000000-0000-4000-8000-000000000304"))
STUB_OFFLINE_PRINTER_ID = PrinterId(UUID("00000000-0000-4000-8000-000000000305"))
# The simulated printers report this one as faulted partway through any print.
STUB_FAULTY_PRINTER_ID = PrinterId(UUID("00000000-0000-4000-8000-000000000306"))
# Every installation has General, not only development, so its ID lives in the queue domain.
STUB_PRINTER_QUEUE_ID = GENERAL_QUEUE_ID
STUB_CLUB_QUEUE_ID = PrinterQueueId(UUID("00000000-0000-4000-8000-000000000402"))
STUB_INACTIVE_QUEUE_ID = PrinterQueueId(UUID("00000000-0000-4000-8000-000000000403"))
STUB_FLEET_SECTION_ID = UUID("00000000-0000-4000-8000-000000000601")
_STUB_TIME = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)


# Fleet sections have no domain entity, so they are plain records only the seed reads.
@dataclass(frozen=True)
class StubFleetSection:
    id: UUID
    name: str


def stub_users() -> list[User]:
    def stub(
        user_id: UserId, identity_provider_ref: str, email: str, first_name: str, role: UserRole
    ) -> User:
        return User(
            user_id,
            identity_provider_ref,
            email,
            first_name,
            "",
            role,
            UserStatus.ACTIVE,
            _STUB_TIME,
            _STUB_TIME,
        )

    return [
        stub(
            STUB_STUDENT_ID,
            _STUB_STUDENT_IDENTITY_PROVIDER_REF,
            "student@example.com",
            "Stub Student",
            UserRole.STUDENT,
        ),
        stub(
            STUB_STAFF_ID,
            _STUB_STAFF_IDENTITY_PROVIDER_REF,
            "staff@example.com",
            "Stub Staff",
            UserRole.STAFF,
        ),
        stub(
            STUB_ADMIN_ID,
            _STUB_ADMIN_IDENTITY_PROVIDER_REF,
            "admin@example.com",
            "Stub Admin",
            UserRole.ADMIN,
        ),
    ]


def stub_fleet_sections() -> list[StubFleetSection]:
    return [StubFleetSection(STUB_FLEET_SECTION_ID, "Default section")]


def stub_print_jobs() -> list[PrintJob]:
    def stub(
        minutes: int,
        print_job_id: PrintJobId,
        status: PrintJobStatus,
        file_id: FileId | None,
        printer_id: PrinterId | None = None,
    ) -> PrintJob:
        time = _STUB_TIME + timedelta(minutes=minutes)
        notes = f"Stub {status.name.lower()} job"
        printer_queue_id = None if status is PrintJobStatus.DRAFT else STUB_PRINTER_QUEUE_ID
        return PrintJob(
            print_job_id,
            STUB_STUDENT_ID,
            status,
            time,
            time,
            notes,
            printer_queue_id=printer_queue_id,
            file_id=file_id,
            printer_id=printer_id,
        )

    return [
        stub(
            -2,
            STUB_FINISHED_JOB_ID,
            PrintJobStatus.FINISHED,
            STUB_FINISHED_FILE_ID,
            STUB_FINISHED_PRINTER_ID,
        ),
        stub(
            -1,
            STUB_PRINTING_JOB_ID,
            PrintJobStatus.PRINTING,
            STUB_PRINTING_FILE_ID,
            STUB_PRINTING_PRINTER_ID,
        ),
        stub(0, STUB_APPROVED_JOB_ID, PrintJobStatus.APPROVED, STUB_APPROVED_FILE_ID),
        stub(1, STUB_SUBMITTED_JOB_ID, PrintJobStatus.SUBMITTED, STUB_SUBMITTED_FILE_ID),
        stub(2, STUB_DRAFT_JOB_ID, PrintJobStatus.DRAFT, None),
    ]


def stub_files() -> list[File]:
    def stub(file_id: FileId, filename: str) -> File:
        return File(
            file_id,
            STUB_STUDENT_ID,
            filename,
            FileType.GCODE,
            1024,
            "0" * 64,
            _STUB_TIME,
            _STUB_TIME,
        )

    return [
        stub(STUB_SUBMITTED_FILE_ID, "stub-submitted.gcode"),
        stub(STUB_APPROVED_FILE_ID, "stub-approved.gcode"),
        stub(STUB_PRINTING_FILE_ID, "stub-printing.gcode"),
        stub(STUB_FINISHED_FILE_ID, "stub-finished.gcode"),
    ]


def stub_printer_queues() -> list[PrinterQueue]:
    club_time, inactive_time = (_STUB_TIME + timedelta(minutes=minutes) for minutes in (1, 2))
    return [
        # As the migration adds it, so a seeded database and the in-memory queues agree.
        PrinterQueue(
            id=STUB_PRINTER_QUEUE_ID,
            name="General",
            type="general",
            is_active=True,
            requires_approval=True,
            created_at=_STUB_TIME,
            updated_at=_STUB_TIME,
        ),
        PrinterQueue(
            id=STUB_CLUB_QUEUE_ID,
            name="Robotics club",
            type="club",
            is_active=True,
            requires_approval=False,
            created_at=club_time,
            updated_at=club_time,
            description="Parts for the robotics club's projects",
            user_id=STUB_ADMIN_ID,
            max_jobs_per_user=3,
            join_code="ROBO-4KX2",
            memberships=[
                PrinterQueueMembership(STUB_STUDENT_ID, PrinterQueueRole.MEMBER),
                PrinterQueueMembership(STUB_STAFF_ID, PrinterQueueRole.MANAGER),
            ],
        ),
        PrinterQueue(
            id=STUB_INACTIVE_QUEUE_ID,
            name="Design course",
            type="course",
            is_active=False,
            requires_approval=True,
            created_at=inactive_time,
            updated_at=inactive_time,
            description="Closed until the course starts again",
            user_id=STUB_STAFF_ID,
        ),
    ]


# Real printer models with their published specifications, so slices of the development fleet are
# realistic: build volume in millimetres (X, Y, Z), nozzle and filament diameters.
_MK4S = ("Original Prusa MK4S", PrinterCapabilities(250, 210, 220, 0.4, 1.75))
_CORE_ONE = ("Prusa CORE One", PrinterCapabilities(250, 220, 270, 0.4, 1.75))
_XL = ("Original Prusa XL", PrinterCapabilities(360, 360, 360, 0.4, 1.75))


def stub_printers() -> list[Printer]:
    def stub(
        number: int,
        printer_id: PrinterId,
        model: tuple[str, PrinterCapabilities],
        status: PrinterStatus,
        print_job_id: PrintJobId | None = None,
        progress_percent: int | None = None,
    ) -> Printer:
        return Printer(
            id=printer_id,
            name=f"Stub printer {number}",
            model=model[0],
            capabilities=model[1],
            status=status,
            created_at=_STUB_TIME,
            updated_at=_STUB_TIME,
            print_job_id=print_job_id,
            progress_percent=progress_percent,
        )

    return [
        stub(1, STUB_IDLE_PRINTER_ID, _MK4S, PrinterStatus.IDLE),
        stub(2, STUB_SECOND_IDLE_PRINTER_ID, _CORE_ONE, PrinterStatus.IDLE),
        stub(3, STUB_PRINTING_PRINTER_ID, _MK4S, PrinterStatus.PRINTING, STUB_PRINTING_JOB_ID, 0),
        stub(4, STUB_FINISHED_PRINTER_ID, _MK4S, PrinterStatus.FINISHED, STUB_FINISHED_JOB_ID, 100),
        stub(5, STUB_OFFLINE_PRINTER_ID, _XL, PrinterStatus.OFFLINE),
        stub(6, STUB_FAULTY_PRINTER_ID, _CORE_ONE, PrinterStatus.IDLE),
    ]


def stub_idle_printers() -> list[Printer]:
    """The stub printers, every one idle and holding no job. For a deployment, whose database has
    none of the seeded jobs a busy stub printer would point at."""
    return [
        replace(printer, status=PrinterStatus.IDLE, print_job_id=None, progress_percent=None)
        for printer in stub_printers()
    ]


def _stub_logo(hexagon: str, letter: str) -> Image:
    """A hexagon holding a T, so the test brand's logo is never mistaken for the default one."""
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
        f'<path fill="{hexagon}" d="M32 2 58 17v30L32 62 6 47V17z"/>'
        f'<path fill="{letter}" d="M18 18h28v8H36v22h-8V26H18z"/>'
        "</svg>"
    )
    return Image(svg.encode(), ImageFormat.SVG)


def stub_brand() -> Brand:
    """A red and gold test brand with warm surfaces and a made-up name and logo, so the dev stack
    shows a brand that differs from the defaults everywhere."""
    logo = BrandLogo(light=_stub_logo("#d6001c", "#ffffff"), dark=_stub_logo("#ffcd00", "#1a1416"))
    light = BrandPalette(
        primary="#d6001c",
        primary_foreground="#ffffff",
        accent="#ffcd00",
        accent_foreground="#000000",
        background="#fffaf0",
        foreground="#000000",
        card="#ffffff",
        secondary="#fff1c2",
        sidebar="#f6f1e9",
        muted_foreground="#6d6e71",
        border="#c7c8ca",
    )
    dark = BrandPalette(
        primary="#d6001c",
        primary_foreground="#ffffff",
        accent="#ffcd00",
        accent_foreground="#000000",
        background="#1a1416",
        foreground="#f4f4f4",
        card="#241b1d",
        secondary="#3a1620",
        sidebar="#9c0534",
        muted_foreground="#c7c8ca",
        border="#6d6e71",
    )
    return Brand(
        INSTALLATION_BRAND,
        "Test Makerspace",
        logo,
        BrandPalettes(light, dark),
        _STUB_TIME,
        _STUB_TIME,
    )
