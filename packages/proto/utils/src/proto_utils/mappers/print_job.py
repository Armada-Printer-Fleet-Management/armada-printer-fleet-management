from datetime import UTC
from typing import cast

from core_domain import ids
from core_domain.print_job import PrintJob, PrintJobStatus, StudentPrintJobStatus

from proto_utils.gen.common.v1.time_status_pb2 import TimeStatus
from proto_utils.gen.id.v1.file_id_pb2 import FileId
from proto_utils.gen.id.v1.print_job_id_pb2 import PrintJobId
from proto_utils.gen.id.v1.printer_id_pb2 import PrinterId
from proto_utils.gen.id.v1.printer_queue_id_pb2 import PrinterQueueId
from proto_utils.gen.id.v1.user_id_pb2 import UserId
from proto_utils.gen.print_job.v1 import print_job_pb2
from proto_utils.mapper import ProtoMapper

_STATUS_PREFIX = "PRINT_JOB_STATUS_"


class PrintJobMapper(ProtoMapper[PrintJob, print_job_pb2.PrintJob]):
    @staticmethod
    def status_to_proto(
        status: PrintJobStatus | StudentPrintJobStatus,
    ) -> print_job_pb2.PrintJobStatus:
        # The generated stubs type Value() as a plain int, though it returns this enum's number.
        return cast(
            print_job_pb2.PrintJobStatus,
            print_job_pb2.PrintJobStatus.Value(_STATUS_PREFIX + status.name),
        )

    @staticmethod
    def status_from_proto(
        value: int, sees_every_status: bool
    ) -> PrintJobStatus | StudentPrintJobStatus | None:
        """The status a caller asked for: a stored one for someone who sees every status, otherwise
        a student one. None for a real value this caller is never shown. Raises ValueError for
        UNSPECIFIED or a number the enum does not have."""
        try:
            name = print_job_pb2.PrintJobStatus.Name(value).removeprefix(_STATUS_PREFIX)
        except ValueError:
            raise ValueError(f"{value} is not a print job status") from None
        if name == "UNSPECIFIED":
            raise ValueError("A print job status must be set")
        statuses = PrintJobStatus if sees_every_status else StudentPrintJobStatus
        return statuses.__members__.get(name)

    def to_proto(self, entity: PrintJob) -> print_job_pb2.PrintJob:
        return print_job_pb2.PrintJob(
            id=self.id_to_proto(PrintJobId, entity.id),
            user_id=self.id_to_proto(UserId, entity.user_id),
            printer_queue_id=self.optional_id_to_proto(PrinterQueueId, entity.printer_queue_id),
            file_id=self.optional_id_to_proto(FileId, entity.file_id),
            status=self.status_to_proto(entity.status),
            user_notes=entity.user_notes,
            status_reason=entity.status_reason,
            printer_id=self.optional_id_to_proto(PrinterId, entity.printer_id),
            time_status=TimeStatus(created_at=entity.created_at, updated_at=entity.updated_at),
        )

    def to_entity(self, message: print_job_pb2.PrintJob) -> PrintJob:
        status_name = print_job_pb2.PrintJobStatus.Name(message.status)
        if status_name not in {_STATUS_PREFIX + s.name for s in PrintJobStatus}:
            raise ValueError(f"{status_name} is not a valid print job status")
        return PrintJob(
            id=self.id_from_proto(ids.PrintJobId, message.id),
            user_id=self.id_from_proto(ids.UserId, message.user_id),
            status=PrintJobStatus[status_name.removeprefix(_STATUS_PREFIX)],
            created_at=message.time_status.created_at.ToDatetime(UTC),
            updated_at=message.time_status.updated_at.ToDatetime(UTC),
            user_notes=message.user_notes,
            printer_queue_id=self.optional_id_from_proto(
                ids.PrinterQueueId, message.printer_queue_id
            ),
            file_id=self.optional_id_from_proto(ids.FileId, message.file_id),
            status_reason=message.status_reason if message.HasField("status_reason") else None,
            printer_id=self.optional_id_from_proto(ids.PrinterId, message.printer_id),
        )
