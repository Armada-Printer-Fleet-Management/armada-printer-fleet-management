"""What every PrintJobRepository must do, whatever stores the jobs. A new adapter joins by adding
its factory to ADAPTERS. A factory is given the test's request, so one that needs a database can
ask for the empty_database fixture."""

import base64
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from core_domain.ddd import EntityNotFound, InvalidPageToken
from core_domain.ids import PrinterQueueId, PrintJobId, UserId
from core_domain.print_job import PrintJob, PrintJobStatus

from api.domains.print_job.repository import PrintJobRepository
from api.infrastructure.postgres_database import PostgresDatabase
from api.infrastructure.print_job_memory import InMemoryPrintJobRepository
from api.infrastructure.print_job_sql import SqlPrintJobRepository

type Factory = Callable[[pytest.FixtureRequest], PrintJobRepository]


def _memory(request: pytest.FixtureRequest) -> PrintJobRepository:
    return InMemoryPrintJobRepository()


def _sql(request: pytest.FixtureRequest) -> PrintJobRepository:
    database: PostgresDatabase = request.getfixturevalue("empty_database")
    return SqlPrintJobRepository(database)


ADAPTERS = [
    pytest.param(_memory, id="memory"),
    pytest.param(_sql, id="sql"),
]
START = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)


@pytest.fixture(params=ADAPTERS)
def repository(request: pytest.FixtureRequest) -> PrintJobRepository:
    factory: Factory = request.param
    return factory(request)


def job(
    minutes: int = 0,
    user_id: UserId | None = None,
    status: PrintJobStatus = PrintJobStatus.DRAFT,
    printer_queue_id: PrinterQueueId | None = None,
) -> PrintJob:
    time = START + timedelta(minutes=minutes)
    owner = UserId.new() if user_id is None else user_id
    return PrintJob(
        PrintJobId.new(), owner, status, time, time, "notes", printer_queue_id=printer_queue_id
    )


async def saved(repository: PrintJobRepository, count: int) -> list[PrintJob]:
    jobs = [job(minutes) for minutes in range(count)]
    for print_job in jobs:
        await repository.save(print_job)
    return jobs


async def test_get_reports_an_unknown_id(repository: PrintJobRepository) -> None:
    with pytest.raises(EntityNotFound):
        await repository.get(PrintJobId.new())


async def test_save_then_get_round_trips_every_field(repository: PrintJobRepository) -> None:
    print_job = job()
    await repository.save(print_job)
    assert vars(await repository.get(print_job.id)) == vars(print_job)


async def test_a_change_is_stored_only_once_saved(repository: PrintJobRepository) -> None:
    print_job = job()
    await repository.save(print_job)

    loaded = await repository.get(print_job.id)
    loaded.user_notes = "changed"
    assert (await repository.get(print_job.id)).user_notes == "notes"

    await repository.save(loaded)
    assert (await repository.get(print_job.id)).user_notes == "changed"


async def test_page_returns_newest_first_and_ends_with_an_empty_token(
    repository: PrintJobRepository,
) -> None:
    jobs = await saved(repository, 5)

    first = await repository.page(2, "")
    second = await repository.page(2, first.next_page_token)
    last = await repository.page(2, second.next_page_token)

    paged = [print_job.id for page in (first, second, last) for print_job in page.items]
    assert paged == [print_job.id for print_job in reversed(jobs)]
    assert first.next_page_token and second.next_page_token
    assert last.next_page_token == ""


async def test_a_page_that_holds_the_rest_has_no_next_token(repository: PrintJobRepository) -> None:
    await saved(repository, 2)
    page = await repository.page(2, "")
    assert len(page.items) == 2
    assert page.next_page_token == ""


async def saved_for(repository: PrintJobRepository, owners: list[UserId]) -> list[PrintJob]:
    """One job per owner in the list, a minute apart in that order."""
    jobs = [job(minutes, owner) for minutes, owner in enumerate(owners)]
    for print_job in jobs:
        await repository.save(print_job)
    return jobs


async def test_page_for_user_returns_only_that_users_jobs_newest_first(
    repository: PrintJobRepository,
) -> None:
    user, other = UserId.new(), UserId.new()
    jobs = await saved_for(repository, [user, other, user, other, user])

    page = await repository.page_for_user(user, 10, "")

    owned = [print_job.id for print_job in reversed(jobs) if print_job.user_id == user]
    assert [print_job.id for print_job in page.items] == owned
    assert page.next_page_token == ""


async def test_page_for_user_tokens_page_through_only_that_users_jobs(
    repository: PrintJobRepository,
) -> None:
    user, other = UserId.new(), UserId.new()
    jobs = await saved_for(repository, [user, other, other, user, other, user, user])

    paged: list[PrintJobId] = []
    token = ""
    while True:
        page = await repository.page_for_user(user, 2, token)
        paged += [print_job.id for print_job in page.items]
        token = page.next_page_token
        if not token:
            break

    owned = [print_job.id for print_job in reversed(jobs) if print_job.user_id == user]
    assert paged == owned


MATCHING = frozenset({PrintJobStatus.SUBMITTED, PrintJobStatus.FAILED})
STATUSES = [
    PrintJobStatus.SUBMITTED,
    PrintJobStatus.DRAFT,
    PrintJobStatus.FAILED,
    PrintJobStatus.DRAFT,
    PrintJobStatus.PRINTING,
    PrintJobStatus.SUBMITTED,
    PrintJobStatus.FAILED,
]


async def saved_with(
    repository: PrintJobRepository, user_id: UserId, other: UserId
) -> list[PrintJob]:
    """Each of STATUSES twice, once for user_id and once for other, a minute apart."""
    owners = [user_id, other]
    jobs = [
        job(minutes, owners[minutes % 2], STATUSES[(minutes // 2) % len(STATUSES)])
        for minutes in range(2 * len(STATUSES))
    ]
    for print_job in jobs:
        await repository.save(print_job)
    return jobs


async def test_a_filtered_page_tokens_reach_every_matching_job_newest_first(
    repository: PrintJobRepository,
) -> None:
    jobs = await saved_with(repository, UserId.new(), UserId.new())

    paged: list[PrintJobId] = []
    token = ""
    while True:
        page = await repository.page(2, token, MATCHING)
        paged += [print_job.id for print_job in page.items]
        token = page.next_page_token
        if not token:
            break

    assert paged == [print_job.id for print_job in reversed(jobs) if print_job.status in MATCHING]


async def test_a_filtered_page_for_user_tokens_reach_every_matching_job_newest_first(
    repository: PrintJobRepository,
) -> None:
    user = UserId.new()
    jobs = await saved_with(repository, user, UserId.new())

    paged: list[PrintJobId] = []
    token = ""
    while True:
        page = await repository.page_for_user(user, 2, token, MATCHING)
        paged += [print_job.id for print_job in page.items]
        token = page.next_page_token
        if not token:
            break

    assert paged == [
        print_job.id
        for print_job in reversed(jobs)
        if print_job.user_id == user and print_job.status in MATCHING
    ]


async def test_an_empty_set_of_statuses_returns_no_jobs(repository: PrintJobRepository) -> None:
    user = UserId.new()
    await saved_with(repository, user, UserId.new())

    every_job = await repository.page(10, "", frozenset())
    own_jobs = await repository.page_for_user(user, 10, "", frozenset())

    assert (every_job.items, every_job.next_page_token) == ([], "")
    assert (own_jobs.items, own_jobs.next_page_token) == ([], "")


async def saved_in(
    repository: PrintJobRepository, queues: list[PrinterQueueId | None]
) -> list[PrintJob]:
    """One submitted job per queue in the list, a minute apart in that order."""
    jobs = [
        job(minutes, status=PrintJobStatus.SUBMITTED, printer_queue_id=queue)
        for minutes, queue in enumerate(queues)
    ]
    for print_job in jobs:
        await repository.save(print_job)
    return jobs


async def test_a_queues_page_holds_only_that_queues_jobs_newest_first(
    repository: PrintJobRepository,
) -> None:
    queue, other = PrinterQueueId.new(), PrinterQueueId.new()
    jobs = await saved_in(repository, [queue, other, None, queue, other])

    page = await repository.page(10, "", printer_queue_id=queue)

    assert [print_job.id for print_job in page.items] == [jobs[3].id, jobs[0].id]
    assert page.next_page_token == ""


async def test_a_queues_page_tokens_reach_each_of_its_jobs_once(
    repository: PrintJobRepository,
) -> None:
    queue, other = PrinterQueueId.new(), PrinterQueueId.new()
    jobs = await saved_in(repository, [queue, other, queue, queue, other, other, queue, queue])

    paged: list[PrintJobId] = []
    token = ""
    while True:
        page = await repository.page(2, token, printer_queue_id=queue)
        paged += [print_job.id for print_job in page.items]
        token = page.next_page_token
        if not token:
            break

    assert paged == [
        print_job.id for print_job in reversed(jobs) if print_job.printer_queue_id == queue
    ]


async def test_a_queue_and_statuses_together_return_only_jobs_matching_both(
    repository: PrintJobRepository,
) -> None:
    queue, other = PrinterQueueId.new(), PrinterQueueId.new()
    wanted = job(0, status=PrintJobStatus.SUBMITTED, printer_queue_id=queue)
    wrong_status = job(1, status=PrintJobStatus.PRINTING, printer_queue_id=queue)
    wrong_queue = job(2, status=PrintJobStatus.SUBMITTED, printer_queue_id=other)
    for print_job in (wanted, wrong_status, wrong_queue):
        await repository.save(print_job)

    page = await repository.page(10, "", MATCHING, printer_queue_id=queue)

    assert [print_job.id for print_job in page.items] == [wanted.id]


async def test_page_for_user_in_a_queue_returns_only_that_users_jobs_in_it(
    repository: PrintJobRepository,
) -> None:
    user, other_user = UserId.new(), UserId.new()
    queue, other_queue = PrinterQueueId.new(), PrinterQueueId.new()
    wanted = job(0, user, printer_queue_id=queue)
    wrong_queue = job(1, user, printer_queue_id=other_queue)
    wrong_user = job(2, other_user, printer_queue_id=queue)
    for print_job in (wanted, wrong_queue, wrong_user):
        await repository.save(print_job)

    page = await repository.page_for_user(user, 10, "", printer_queue_id=queue)

    assert [print_job.id for print_job in page.items] == [wanted.id]


async def test_a_page_stays_put_when_the_job_it_starts_after_leaves(
    repository: PrintJobRepository,
) -> None:
    queue = PrinterQueueId.new()
    submitted = frozenset({PrintJobStatus.SUBMITTED})
    jobs = await saved_in(repository, [queue] * 5)
    first = await repository.page(2, "", submitted, printer_queue_id=queue)

    leaving = first.items[-1]
    leaving.status = PrintJobStatus.REJECTED
    await repository.save(leaving)
    second = await repository.page(2, first.next_page_token, submitted, printer_queue_id=queue)

    assert [print_job.id for print_job in second.items] == [jobs[2].id, jobs[1].id]


async def test_page_of_an_empty_repository(repository: PrintJobRepository) -> None:
    page = await repository.page(10, "")
    assert (page.items, page.next_page_token) == ([], "")


@pytest.mark.parametrize(
    "token",
    [
        "not a token",
        "bm9wZQ==",
        "%%%",
        # A timestamp with no UTC offset.
        base64.urlsafe_b64encode(f"2026-10-01T09:00:00|{uuid4()}".encode()).decode(),
    ],
)
async def test_page_rejects_a_token_it_did_not_issue(
    repository: PrintJobRepository, token: str
) -> None:
    with pytest.raises(InvalidPageToken):
        await repository.page(10, token)
