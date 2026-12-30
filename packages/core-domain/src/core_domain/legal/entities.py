from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime
from enum import Enum, auto
from typing import Self

from core_domain.ddd import Entity, RuleViolation
from core_domain.ids import AgreementId, UserId


class LegalDocumentKind(Enum):
    """Mirrors legal.v1.LegalDocumentKind, without UNSPECIFIED, which is never valid."""

    LICENSE = auto()
    TERMS_OF_SERVICE = auto()
    PRIVACY_POLICY = auto()
    THIRD_PARTY_LICENSE = auto()


# Notices are shown, never accepted: no licence asks anyone to accept it to use the software.
_NOTICES = {LegalDocumentKind.LICENSE, LegalDocumentKind.THIRD_PARTY_LICENSE}


@dataclass(frozen=True)
class LegalDocument:
    """One version of a legal document. A later effective date is a new version that every user
    must accept again."""

    kind: LegalDocumentKind
    effective_date: date

    def requires_acceptance(self) -> bool:
        return self.kind not in _NOTICES


@dataclass(eq=False)
class Agreement(Entity[AgreementId]):
    """A user's acceptance of one version of a legal document. Its created_at is when they
    accepted."""

    id: AgreementId
    user_id: UserId
    kind: LegalDocumentKind
    effective_date: date
    created_at: datetime
    updated_at: datetime

    @classmethod
    def accept(
        cls,
        user_id: UserId,
        document: LegalDocument,
        current: Iterable[LegalDocument],
        now: datetime,
    ) -> Self:
        """Only the current version can be accepted, so a user is never recorded as agreeing to
        text they were not shown."""
        if document not in set(current):
            raise RuleViolation(
                f"The {document.kind.name.lower()} effective {document.effective_date} is not the"
                " current version"
            )
        return cls(AgreementId.new(), user_id, document.kind, document.effective_date, now, now)

    def belongs_to(self, user_id: UserId) -> bool:
        return self.user_id == user_id

    def covers(self, document: LegalDocument) -> bool:
        """Whether this acceptance still counts for the document's version."""
        return self.kind == document.kind and self.effective_date >= document.effective_date


def outstanding(
    current: Iterable[LegalDocument], agreements: Iterable[Agreement]
) -> list[LegalDocument]:
    """The current documents a user must accept before using the software and none of their
    agreements cover."""
    accepted = list(agreements)
    return [
        d for d in current if d.requires_acceptance() and not any(a.covers(d) for a in accepted)
    ]
