from core_domain.ddd import Service
from core_domain.legal import Agreement, LegalDocument

from armada_domains.legal.repository import AgreementRepository


class AgreementService(Service[AgreementRepository]):
    """The signed-in user's agreements."""

    def outstanding(self) -> list[LegalDocument]:
        return self._repository.outstanding()

    def accept(self, document: LegalDocument) -> Agreement:
        return self._repository.request_accept(document)
