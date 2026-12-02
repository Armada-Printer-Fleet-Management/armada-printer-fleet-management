"""Adds the server users that infra/dev/keycloak-dev-users.sh's Keycloak users sign in as, since a
deploy stack is never seeded. Run inside the server container of a throwaway target only:

    docker compose ... exec -T server python - < apps/server/e2e/link_users.py

Safe to rerun: a user that already exists is written again with the same values."""

import asyncio

from sqlalchemy.ext.asyncio import create_async_engine

from api.common.settings import database_url
from api.infrastructure.dev_data import stub_users
from api.infrastructure.postgres_database import PostgresDatabase
from api.infrastructure.user_sql import SqlUserRepository


async def link_users() -> None:
    async with PostgresDatabase(lambda: create_async_engine(database_url())) as database:
        users = SqlUserRepository(database)
        for user in stub_users():
            await users.save(user)
            print(f"linked {user.role.name.lower()} user")


if __name__ == "__main__":
    asyncio.run(link_users())
