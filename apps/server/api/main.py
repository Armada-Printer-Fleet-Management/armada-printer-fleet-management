from collections.abc import Callable, Iterable
from datetime import datetime, timedelta

from core_domain.fleet import Printer
from core_domain.ids import PrinterId
from organization_info import read
from proto_utils.gen.organization.v1 import organization_info_pb2
from proto_utils.mappers import AgreementMapper
from sqlalchemy.ext.asyncio import create_async_engine

from api.app import AppParts, AppServices, build_app
from api.common.clock import clock
from api.common.health import raising_probe
from api.common.models import DependencyCheck
from api.common.settings import DevDataSettings, database_url
from api.domains.auth.service import UserService
from api.domains.brand.service import BrandService
from api.domains.content_asset.service import FileService
from api.domains.fleet.service import PrinterService
from api.domains.legal.service import AgreementService
from api.domains.notification.service import NotificationService
from api.domains.print_job.service import PrintJobService
from api.domains.print_preparation.service import SlicerConfigurationService
from api.domains.queue.service import PrinterQueueService
from api.infrastructure.agreement_sql import SqlAgreementRepository
from api.infrastructure.auth.identity_directory_accounts import IdentityDirectoryAccounts
from api.infrastructure.auth.identity_directory_settings import IdentitySettings
from api.infrastructure.auth.oidc_access_tokens import OidcAccessTokens
from api.infrastructure.auth.token_verifier_settings import AuthSettings
from api.infrastructure.brand_sql import SqlBrandRepository
from api.infrastructure.content_asset.file_store_files import FileStoreFiles
from api.infrastructure.content_asset.file_store_settings import FileStoreSettings
from api.infrastructure.dev_data import (
    STUB_FAULTY_PRINTER_ID,
    stub_idle_printers,
    stub_printers,
)
from api.infrastructure.file_sql import SqlFileRepository
from api.infrastructure.fleet.local_printer_server import (
    LocalPrinterServer,
    printer_key,
    starting_report,
)
from api.infrastructure.fleet.printer_server_printers import PrinterServerPrinters
from api.infrastructure.fleet.simulated_printer_server_plugin import SimulatedPrinterServerPlugin
from api.infrastructure.notification.delivery_reports_mailbox import DeliveryReportsMailbox
from api.infrastructure.notification.email_sender_emails import EmailSenderEmails
from api.infrastructure.notification.email_sender_settings import MailSettings
from api.infrastructure.notification_sql import SqlNotificationRepository
from api.infrastructure.postgres_database import PostgresDatabase
from api.infrastructure.print_job_sql import SqlPrintJobRepository
from api.infrastructure.printer_queue_sql import SqlPrinterQueueRepository
from api.infrastructure.slice_profile_stub import StubSliceProfiles
from api.infrastructure.user_sql import SqlUserRepository
from api.plugins import (
    build_delivery_reports,
    build_email_sender,
    build_file_store,
    build_identity_directory,
    build_token_verifier,
)
from api.services.delivery_report_poller import DeliveryReportPoller
from api.services.printer_poller import PrinterPoller
from api.services.request_user import user_resolver


def simulated_printer_server(
    printers: Iterable[Printer],
    clock: Callable[[], datetime],
    faulty_printer_ids: Iterable[PrinterId] = (),
) -> LocalPrinterServer:
    """These printers, simulated behind the in-process printer server."""
    printers = list(printers)
    plugin = SimulatedPrinterServerPlugin(
        {printer_key(printer.id): starting_report(printer) for printer in printers},
        clock,
        [printer_key(printer_id) for printer_id in faulty_printer_ids],
    )
    return LocalPrinterServer(plugin, printers, clock)


def production_parts() -> AppParts:
    """Everything the production app runs on, built new on each call."""
    # Infrastructure
    files = FileStoreFiles(lambda: build_file_store(FileStoreSettings()))  # Built at lifespan
    database = PostgresDatabase(lambda: create_async_engine(database_url()))  # Built at lifespan
    access_tokens = OidcAccessTokens(
        lambda: build_token_verifier(AuthSettings())
    )  # Built at lifespan
    accounts = IdentityDirectoryAccounts(
        lambda: build_identity_directory(IdentitySettings())
    )  # Built at lifespan
    mail = MailSettings()
    emails = EmailSenderEmails(
        (lambda: build_email_sender(mail)) if mail.enabled() else None
    )  # Built at lifespan
    delivery_reports = DeliveryReportsMailbox(lambda: build_delivery_reports(mail))

    # Services (note difference from an RPC service, this is the domain service)

    print_job_service = PrintJobService(SqlPrintJobRepository(database), clock)
    file_service = FileService(SqlFileRepository(database), files, clock)
    # In memory services need to seeded directly unlike the SQL databases.
    dev_data = DevDataSettings().dev_data
    printer_server = simulated_printer_server(
        stub_printers() if dev_data else stub_idle_printers(),
        clock,
        faulty_printer_ids=[STUB_FAULTY_PRINTER_ID],
    )
    printer_service = PrinterService(PrinterServerPrinters(printer_server), printer_server, clock)
    printer_queue_service = PrinterQueueService(SqlPrinterQueueRepository(database))

    user_service = UserService(SqlUserRepository(database), accounts, clock)
    printer_poller = PrinterPoller(printer_service, print_job_service, timedelta(seconds=1))
    agreement_service = AgreementService(
        SqlAgreementRepository(database),
        [
            AgreementMapper.legal_document_from_proto(document)
            for document in read(organization_info_pb2.OrganizationInfo()).legal_documents
        ],
        clock,
    )
    slicer_configuration_service = SlicerConfigurationService(StubSliceProfiles())
    brand_service = BrandService(SqlBrandRepository(database), clock)
    notification_service = NotificationService(
        SqlNotificationRepository(database), emails, delivery_reports, clock
    )
    background = [printer_poller.run]
    # Reports are read only where the mail server writes them, which the dev stack's mail catcher
    # does not.
    if mail.reads_reports():
        poller = DeliveryReportPoller(
            notification_service, timedelta(seconds=mail.reports_interval)
        )
        background.append(poller.run)

    dependency_checks = {
        "file_storage": DependencyCheck(raising_probe(files.health_check)),
        "database": DependencyCheck(raising_probe(database.health_check)),
        # Requests without a token still work while the identity provider is down.
        "identity_provider": DependencyCheck(
            raising_probe(access_tokens.health_check), critical=False
        ),
        # The provider's account management, signed in with the server's own client. Only
        # creating users needs it, so everything else works while it is down.
        "identity_provider_accounts": DependencyCheck(
            raising_probe(accounts.health_check), critical=False
        ),
    }
    if mail.enabled():
        # Only sending email needs it, and a failed send is recorded rather than lost.
        dependency_checks["mail_server"] = DependencyCheck(
            raising_probe(emails.health_check), critical=False
        )

    return AppParts(
        services=AppServices(
            print_jobs=print_job_service,
            files=file_service,
            printers=printer_service,
            printer_queues=printer_queue_service,
            agreements=agreement_service,
            slicer_configuration=slicer_configuration_service,
            users=user_service,
            brands=brand_service,
        ),
        caller=user_resolver(user_service),
        verify=access_tokens.verify,
        enforce=AuthSettings().enforce,
        dependency_checks=dependency_checks,
        resources=[files, database, access_tokens, accounts, printer_server, emails],
        background=background,
    )


app = build_app(production_parts())
