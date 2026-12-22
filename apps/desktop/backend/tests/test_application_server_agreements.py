"""The application server agreement adapter, with the Connect client mocked. The server reads the
user from the access token, so the adapter's requests name no user."""

from collections.abc import Iterator
from datetime import UTC, date, datetime
from unittest.mock import MagicMock, patch

import pytest
from core_domain.ids import AgreementId, UserId
from core_domain.legal import Agreement, LegalDocument, LegalDocumentKind
from proto_utils.gen.legal.v1.legal_document_pb2 import LegalDocument as LegalDocumentMessage
from proto_utils.gen.server.v1.agreement_service_pb2 import (
    AcceptAgreementRequest,
    AcceptAgreementResponse,
    ListOutstandingLegalDocumentsRequest,
    ListOutstandingLegalDocumentsResponse,
)
from proto_utils.mappers import AgreementMapper

from armada_infrastructure.application_server.agreement import ApplicationServerAgreements

TIME = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
TERMS = LegalDocument(LegalDocumentKind.TERMS_OF_SERVICE, date(2026, 11, 16))


@pytest.fixture
def client() -> Iterator[MagicMock]:
    """The AgreementServiceClientSync the adapter builds, replaced by a mock."""
    target = "armada_infrastructure.application_server.agreement.AgreementServiceClientSync"
    with patch(target) as client_type:
        yield client_type.return_value


@pytest.fixture
def agreements(client: MagicMock) -> ApplicationServerAgreements:
    return ApplicationServerAgreements(MagicMock())


def test_outstanding_sends_an_empty_request_and_returns_the_documents(
    client: MagicMock, agreements: ApplicationServerAgreements
) -> None:
    client.list_outstanding_legal_documents.return_value = ListOutstandingLegalDocumentsResponse(
        legal_documents=[
            LegalDocumentMessage(
                kind=AgreementMapper.kind_to_proto(TERMS.kind),
                effective_date=TERMS.effective_date.isoformat(),
            )
        ]
    )

    assert agreements.outstanding() == [TERMS]
    request = client.list_outstanding_legal_documents.call_args.args[0]
    assert request == ListOutstandingLegalDocumentsRequest()


def test_request_accept_sends_only_the_document_and_returns_the_agreement(
    client: MagicMock, agreements: ApplicationServerAgreements
) -> None:
    recorded = Agreement(
        AgreementId.new(), UserId.new(), TERMS.kind, TERMS.effective_date, TIME, TIME
    )
    client.accept_agreement.return_value = AcceptAgreementResponse(
        agreement=AgreementMapper().to_proto(recorded)
    )

    assert vars(agreements.request_accept(TERMS)) == vars(recorded)
    request = client.accept_agreement.call_args.args[0]
    assert request == AcceptAgreementRequest(
        kind=AgreementMapper.kind_to_proto(TERMS.kind), effective_date="2026-11-16"
    )
