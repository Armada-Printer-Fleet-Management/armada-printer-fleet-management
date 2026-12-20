from datetime import UTC, datetime

from core_domain.ids import PrinterQueueId, UserId
from core_domain.queue import PrinterQueue, PrinterQueueMembership, PrinterQueueRole

from proto_utils.gen.queue.v1 import printer_queue_pb2
from proto_utils.mappers import PrinterQueueMapper

MAPPER = PrinterQueueMapper()

TIME = datetime(2026, 10, 1, 9, 0, tzinfo=UTC)


def every_field_set() -> PrinterQueue:
    """Every field the message carries. Memberships and the join code hash are never sent."""
    return PrinterQueue(
        id=PrinterQueueId.new(),
        name="Robotics club",
        type="club",
        is_active=True,
        requires_approval=True,
        created_at=TIME,
        updated_at=TIME,
        description="Prints for the robotics club",
        user_id=UserId.new(),
        max_jobs_per_user=3,
    )


def test_to_proto_maps_every_field_of_the_message() -> None:
    """Fails when a field is added to queue.v1.PrinterQueue without being mapped."""
    message = PrinterQueueMapper().to_proto(every_field_set())
    mapped = {field.name for field, _ in message.ListFields()}
    assert mapped == {field.name for field in printer_queue_pb2.PrinterQueue.DESCRIPTOR.fields}


def test_to_entity_reverses_to_proto() -> None:
    printer_queue = every_field_set()
    round_tripped = PrinterQueueMapper().to_entity(PrinterQueueMapper().to_proto(printer_queue))
    assert vars(round_tripped) == vars(printer_queue)


def test_memberships_and_the_join_code_hash_are_never_sent() -> None:
    printer_queue = every_field_set()
    printer_queue.join_code_hash = "hash"
    printer_queue.memberships = [PrinterQueueMembership(UserId.new(), PrinterQueueRole.MEMBER)]

    message = MAPPER.to_proto(printer_queue)
    round_tripped = MAPPER.to_entity(message)

    assert "hash" not in str(message)
    assert (round_tripped.join_code_hash, round_tripped.memberships) == (None, [])


def test_no_owner_and_no_job_limit_stay_unset() -> None:
    printer_queue = every_field_set()
    printer_queue.user_id = None
    printer_queue.max_jobs_per_user = None

    message = MAPPER.to_proto(printer_queue)
    round_tripped = MAPPER.to_entity(message)

    assert not message.HasField("user_id")
    assert not message.HasField("max_jobs_per_user")
    assert (round_tripped.user_id, round_tripped.max_jobs_per_user) == (None, None)
