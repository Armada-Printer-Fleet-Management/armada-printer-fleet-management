from abc import abstractmethod

from core_domain.ddd import AbstractReadRepository
from core_domain.ids import AgreementId
from core_domain.legal import Agreement, LegalDocument


class AgreementRepository(AbstractReadRepository[AgreementId, Agreement]):
    """The signed-in user's agreements. The application server keeps them, decides who the user
    is from the access token, and records acceptance when asked. Implementations live in
    armada_infrastructure."""

    @abstractmethod
    def outstanding(self) -> list[LegalDocument]:
        """The current documents the user has not accepted."""

    @abstractmethod
    def request_accept(self, document: LegalDocument) -> Agreement:
        """Raises RuleViolation if this version is no longer the current one."""
