"""The generic DDD bases every domain is built on."""

from core_domain.ddd.entity import Entity
from core_domain.ddd.errors import (
    AlreadyExists,
    DomainError,
    EntityNotFound,
    InvalidPageToken,
    InvalidValue,
    RuleViolation,
    Unavailable,
    ValueNotFound,
)
from core_domain.ddd.page import Page
from core_domain.ddd.repository import (
    AbstractAsyncReadRepository,
    AbstractAsyncRepository,
    AbstractReadRepository,
    AbstractRepository,
    AsyncReadRepository,
    AsyncRepository,
    ReadRepository,
    Repository,
)
from core_domain.ddd.service import Service, change, change_async
from core_domain.ddd.typed_id import TypedId

__all__ = [
    "AbstractAsyncReadRepository",
    "AbstractAsyncRepository",
    "AbstractReadRepository",
    "AbstractRepository",
    "AlreadyExists",
    "AsyncReadRepository",
    "AsyncRepository",
    "DomainError",
    "Entity",
    "EntityNotFound",
    "InvalidPageToken",
    "InvalidValue",
    "Page",
    "ReadRepository",
    "Repository",
    "RuleViolation",
    "Service",
    "TypedId",
    "Unavailable",
    "ValueNotFound",
    "change",
    "change_async",
]
