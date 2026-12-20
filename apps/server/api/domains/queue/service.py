from core_domain.ddd import Page, RuleViolation, Service
from core_domain.ids import PrinterQueueId
from core_domain.queue import GENERAL_QUEUE_ID, PrinterQueue

from api.common.paging import PageSizes
from api.domains.queue.repository import PrinterQueueRepository

PAGE_SIZES = PageSizes(default=50, maximum=100)


class PrinterQueueService(Service[PrinterQueueRepository]):
    async def get(self, printer_queue_id: PrinterQueueId) -> PrinterQueue:
        return await self._repository.get(printer_queue_id)

    async def page(self, page_size: int, page_token: str) -> Page[PrinterQueue]:
        return await self._repository.page(PAGE_SIZES.size(page_size), page_token)

    async def open_queue(self) -> PrinterQueueId:
        """The queue a newly submitted job goes in: General, or the oldest other queue
        while General is not accepting jobs. Refused only when no queue is."""
        oldest: PrinterQueueId | None = None
        page_token = ""
        while True:
            page = await self._repository.page(PAGE_SIZES.maximum, page_token)
            for printer_queue in page.items:
                if not printer_queue.can_accept_jobs():
                    continue
                if printer_queue.id == GENERAL_QUEUE_ID:
                    return printer_queue.id
                # Pages run newest first, so the last one seen is the oldest.
                oldest = printer_queue.id
            page_token = page.next_page_token
            if not page_token:
                break
        if oldest is None:
            raise RuleViolation("No printer queue is accepting print jobs")
        return oldest
