from abc import ABC
from collections.abc import Awaitable, Callable

from core_domain.ddd.repository import AsyncRepository, Repository
from core_domain.ddd.typed_id import TypedId


class Service[RepositoryT](ABC):  # noqa: B024 -- abstract by role; it has no abstract methods
    """Base for every domain service, the public interface of a domain: one method per use case.
    Other code calls a domain only through its service."""

    def __init__(self, repository: RepositoryT) -> None:
        self._repository = repository


def change[IdT: TypedId, EntityT](
    repository: Repository[IdT, EntityT],
    entity_id: IdT,
    rule: Callable[[EntityT], None],
    save: Callable[[EntityT], None] | None = None,
) -> EntityT:
    """The standard flow for a use case that changes an entity: load it, let it apply its own
    rule, persist it. A rule that refuses raises, and nothing is saved. save replaces
    repository.save, for a save that checks something in the same transaction as the write."""
    entity = repository.get(entity_id)
    rule(entity)
    (save or repository.save)(entity)
    return entity


async def change_async[IdT: TypedId, EntityT](
    repository: AsyncRepository[IdT, EntityT],
    entity_id: IdT,
    rule: Callable[[EntityT], Awaitable[None] | None],
    save: Callable[[EntityT], Awaitable[None]] | None = None,
) -> EntityT:
    """`change` for async repositories. The rule may be async, so it can await another domain's
    fact or side effect between its own checks. If any part of it raises, the entity is not
    saved, but a side effect the rule already caused is not undone. save replaces
    repository.save, as for `change`."""
    entity = await repository.get(entity_id)
    pending = rule(entity)
    if pending is not None:
        await pending
    await (save or repository.save)(entity)
    return entity
