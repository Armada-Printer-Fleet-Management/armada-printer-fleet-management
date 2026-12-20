"""The queue domain's entities and rules, shared by every app that handles printer queues."""

from core_domain.queue.entities import (
    GENERAL_QUEUE_ID,
    PrinterQueue,
    PrinterQueueMembership,
    PrinterQueueRole,
)

__all__ = ["GENERAL_QUEUE_ID", "PrinterQueue", "PrinterQueueMembership", "PrinterQueueRole"]
