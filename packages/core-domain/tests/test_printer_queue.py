from datetime import UTC, datetime

from core_domain.ids import PrinterQueueId
from core_domain.queue import PrinterQueue

TIME = datetime(2026, 10, 1, tzinfo=UTC)


def test_repr_leaves_out_the_join_code_hash() -> None:
    printer_queue = PrinterQueue(
        PrinterQueueId.new(), "Club", "club", True, True, TIME, TIME, join_code_hash="secret-hash"
    )
    assert "secret-hash" not in repr(printer_queue)
