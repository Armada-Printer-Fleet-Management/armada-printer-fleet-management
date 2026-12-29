from collections.abc import Callable

import sqlalchemy as sa
from core_domain.auth import User, UserRole, UserStatus
from core_domain.ddd import EntityNotFound, Page
from core_domain.ids import UserId

from api.domains.auth.repository import UserRepository
from api.infrastructure.enum_ids import USER_ROLE_IDS, USER_STATUS_IDS, by_stored_id
from api.infrastructure.sql_repository import SqlRepository, UniqueFields

_USER_ROLE = by_stored_id(USER_ROLE_IDS)
_USER_STATUS = by_stored_id(USER_STATUS_IDS)
# Postgres's default names for the table's unique constraints.
_UNIQUE: UniqueFields = {
    "users_email_key": ("user", "email"),
    "users_identity_provider_ref_key": ("user", "identity provider reference"),
}


_users = sa.Table(
    "users",
    sa.MetaData(),
    sa.Column("id", sa.Uuid(), primary_key=True),
    sa.Column("identity_provider_ref", sa.Text(), nullable=False),
    sa.Column("email", sa.Text(), nullable=False),
    sa.Column("first_name", sa.Text(), nullable=False),
    sa.Column("last_name", sa.Text(), nullable=False),
    sa.Column("role", sa.Uuid(), nullable=False),
    sa.Column("status", sa.Uuid(), nullable=False),
    sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
)
_ACTIVE_ADMIN = sa.and_(
    _users.c.role == USER_ROLE_IDS[UserRole.ADMIN],
    _users.c.status == USER_STATUS_IDS[UserStatus.ACTIVE],
)


def _row(user: User) -> dict[str, object]:
    return {
        "id": user.id.value,
        "identity_provider_ref": user.identity_provider_ref,
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": USER_ROLE_IDS[user.role],
        "status": USER_STATUS_IDS[user.status],
        "expires_at": user.expires_at,
        "last_login_at": user.last_login_at,
        "deleted_at": user.deleted_at,
        "created_at": user.created_at,
        "updated_at": user.updated_at,
    }


def _user(row: sa.RowMapping) -> User:
    return User(
        id=UserId(row["id"]),
        identity_provider_ref=row["identity_provider_ref"],
        email=row["email"],
        first_name=row["first_name"],
        last_name=row["last_name"],
        role=_USER_ROLE[row["role"]],
        status=_USER_STATUS[row["status"]],
        expires_at=row["expires_at"],
        last_login_at=row["last_login_at"],
        deleted_at=row["deleted_at"],
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


class SqlUserRepository(SqlRepository, UserRepository):
    async def get(self, entity_id: UserId) -> User:
        async with self._transaction() as connection:
            result = await connection.execute(
                sa.select(_users).where(_users.c.id == entity_id.value)
            )
            row = result.mappings().one_or_none()
        if row is None:
            raise EntityNotFound(entity_id)
        return _user(row)

    async def user_by_identity_provider_ref(self, identity_provider_ref: str) -> User | None:
        async with self._transaction() as connection:
            result = await connection.execute(
                sa.select(_users).where(_users.c.identity_provider_ref == identity_provider_ref)
            )
            row = result.mappings().one_or_none()
        return None if row is None else _user(row)

    async def save(self, entity: User) -> None:
        await self._upsert(_users, _row(entity), unique=_UNIQUE)

    async def other_active_admins(self, user_id: UserId) -> int:
        async with self._transaction() as connection:
            result = await connection.execute(
                sa.select(sa.func.count())
                .select_from(_users)
                .where(_ACTIVE_ADMIN, _users.c.id != user_id.value)
            )
            return result.scalar_one()

    async def save_with_admin_count(self, entity: User, check: Callable[[int], None]) -> None:
        async with self._transaction() as connection:
            # Locked in one order, so concurrent saves queue rather than deadlock. A save that
            # waited re-reads the rows it locks, so it sees an admin the first one took away.
            result = await connection.execute(
                sa.select(_users.c.id).where(_ACTIVE_ADMIN).order_by(_users.c.id).with_for_update()
            )
            check(sum(1 for admin_id in result.scalars() if admin_id != entity.id.value))
            await self._upsert_on(connection, _users, _row(entity), unique=_UNIQUE)

    async def page(self, page_size: int, page_token: str) -> Page[User]:
        return await self._newest_first_page(_users, _user, page_size, page_token)
