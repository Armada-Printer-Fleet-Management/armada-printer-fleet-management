from connectrpc.code import Code
from connectrpc.errors import ConnectError
from connectrpc.request import RequestContext
from core_domain.ddd import EntityNotFound
from core_domain.ids import PrinterId, PrintJobId
from proto_utils.gen.common.v1.page_pb2 import PageResponse
from proto_utils.gen.server.v1.printer_service_pb2 import (
    GetPrinterRequest,
    GetPrinterResponse,
    ListPrintersRequest,
    ListPrintersResponse,
    ListPrinterTypesRequest,
    ListPrinterTypesResponse,
    TransitionPrinterRequest,
    TransitionPrinterResponse,
)
from proto_utils.mappers import PrinterMapper, PrinterTypeMapper

from api.domains.fleet.service import PrinterService
from api.domains.print_job.service import PrintJobService
from api.services.domain_errors import domain_errors_as_connect, request_id


class PrinterServiceImplementation:
    """The Connect handler for server.v1.PrinterService. It composes the fleet domain with the
    print_job domain where an operator action on a printer depends on its job."""

    _mapper = PrinterMapper()
    _type_mapper = PrinterTypeMapper()

    def __init__(self, printers: PrinterService, print_jobs: PrintJobService) -> None:
        self._printers = printers
        self._print_jobs = print_jobs

    async def list_printers(
        self,
        request: ListPrintersRequest,
        ctx: RequestContext[ListPrintersRequest, ListPrintersResponse],
        /,
    ) -> ListPrintersResponse:
        with domain_errors_as_connect():
            page = await self._printers.page(request.page.page_size, request.page.page_token)
        return ListPrintersResponse(
            printers=[self._mapper.to_proto(printer) for printer in page.items],
            page=PageResponse(next_page_token=page.next_page_token),
        )

    async def get_printer(
        self,
        request: GetPrinterRequest,
        ctx: RequestContext[GetPrinterRequest, GetPrinterResponse],
        /,
    ) -> GetPrinterResponse:
        printer_id = request_id(PrinterId, request.printer_id)
        with domain_errors_as_connect():
            printer = await self._printers.get(printer_id)
        return GetPrinterResponse(printer=self._mapper.to_proto(printer))

    async def list_printer_types(
        self,
        request: ListPrinterTypesRequest,
        ctx: RequestContext[ListPrinterTypesRequest, ListPrinterTypesResponse],
        /,
    ) -> ListPrinterTypesResponse:
        with domain_errors_as_connect():
            printer_types = await self._printers.types()
        return ListPrinterTypesResponse(
            printer_types=[self._type_mapper.to_proto(each) for each in printer_types]
        )

    async def transition_printer(
        self,
        request: TransitionPrinterRequest,
        ctx: RequestContext[TransitionPrinterRequest, TransitionPrinterResponse],
        /,
    ) -> TransitionPrinterResponse:
        printer_id = request_id(PrinterId, request.printer_id)
        with domain_errors_as_connect():
            match request.WhichOneof("action"):
                case "ready":
                    printer = await self._printers.release(printer_id, self._holds_printer)
                case _:
                    raise ConnectError(Code.INVALID_ARGUMENT, "action must be set")
        return TransitionPrinterResponse(printer=self._mapper.to_proto(printer))

    async def _holds_printer(self, print_job_id: PrintJobId) -> bool:
        try:
            return (await self._print_jobs.print_job(print_job_id)).holds_printer()
        # A job the database lacks cannot be stranded, so it never blocks its printer.
        except EntityNotFound:
            return False
