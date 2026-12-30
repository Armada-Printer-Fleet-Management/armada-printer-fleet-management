from datetime import UTC

from core_domain import ids
from core_domain.queue import PrinterQueue

from proto_utils.gen.common.v1.time_status_pb2 import TimeStatus
from proto_utils.gen.id.v1.printer_queue_id_pb2 import PrinterQueueId
from proto_utils.gen.id.v1.user_id_pb2 import UserId
from proto_utils.gen.queue.v1 import printer_queue_pb2
from proto_utils.mapper import ProtoMapper


class PrinterQueueMapper(ProtoMapper[PrinterQueue, printer_queue_pb2.PrinterQueue]):
    def to_proto(self, entity: PrinterQueue) -> printer_queue_pb2.PrinterQueue:
        return printer_queue_pb2.PrinterQueue(
            id=self.id_to_proto(PrinterQueueId, entity.id),
            name=entity.name,
            type=entity.type,
            description=entity.description,
            user_id=self.optional_id_to_proto(UserId, entity.user_id),
            is_active=entity.is_active,
            max_jobs_per_user=entity.max_jobs_per_user,
            requires_approval=entity.requires_approval,
            join_code=entity.join_code,
            time_status=TimeStatus(created_at=entity.created_at, updated_at=entity.updated_at),
        )

    def to_entity(self, message: printer_queue_pb2.PrinterQueue) -> PrinterQueue:
        """memberships are never sent, so the entity comes back without them."""
        return PrinterQueue(
            id=self.id_from_proto(ids.PrinterQueueId, message.id),
            name=message.name,
            type=message.type,
            description=message.description,
            user_id=self.optional_id_from_proto(ids.UserId, message.user_id),
            is_active=message.is_active,
            max_jobs_per_user=(
                message.max_jobs_per_user if message.HasField("max_jobs_per_user") else None
            ),
            requires_approval=message.requires_approval,
            join_code=message.join_code if message.HasField("join_code") else None,
            created_at=message.time_status.created_at.ToDatetime(UTC),
            updated_at=message.time_status.updated_at.ToDatetime(UTC),
        )
