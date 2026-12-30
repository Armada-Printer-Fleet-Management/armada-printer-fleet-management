# Keeps printer queues in process memory, for tests that need a PrinterQueueRepository without
# Postgres. The server uses SqlPrinterQueueRepository.
from collections.abc import Iterable
from dataclasses import replace

from core_domain.ddd import AlreadyExists, EntityNotFound, Page
from core_domain.ids import PrinterQueueId
from core_domain.queue import PrinterQueue

from api.domains.queue.repository import PrinterQueueRepository
from api.infrastructure.page import newest_first_page


def _copy(printer_queue: PrinterQueue) -> PrinterQueue:
    """A copy, as a database would return, so a change is only stored once it is saved."""
    return replace(printer_queue, memberships=list(printer_queue.memberships))


class InMemoryPrinterQueueRepository(PrinterQueueRepository):
    def __init__(self, printer_queues: Iterable[PrinterQueue] = ()) -> None:
        self._printer_queues = {queue.id: queue for queue in printer_queues}

    async def get(self, entity_id: PrinterQueueId) -> PrinterQueue:
        if entity_id not in self._printer_queues:
            raise EntityNotFound(entity_id)
        return _copy(self._printer_queues[entity_id])

    async def save(self, entity: PrinterQueue) -> None:
        others = [queue for queue in self._printer_queues.values() if queue.id != entity.id]
        if any(queue.name.lower() == entity.name.lower() for queue in others):
            raise AlreadyExists("printer queue", "name")
        self._printer_queues[entity.id] = _copy(entity)

    async def page(self, page_size: int, page_token: str) -> Page[PrinterQueue]:
        page = newest_first_page(self._printer_queues.values(), page_size, page_token)
        return Page([_copy(queue) for queue in page.items], page.next_page_token)
