"""What every BrandRepository must do, whatever stores the brand. A new adapter joins by adding its
factory to ADAPTERS. A factory is given the test's request, so one that needs a database can ask
for the empty_database fixture."""

from collections.abc import Callable
from dataclasses import replace
from datetime import timedelta

import pytest
import sqlalchemy as sa
from core_domain.brand import INSTALLATION_BRAND, BrandLogo, BrandPalettes
from core_domain.common import Image, ImageFormat
from core_domain.ddd import EntityNotFound, Unavailable

from api.domains.brand.repository import BrandRepository
from api.infrastructure.brand_memory import InMemoryBrandRepository
from api.infrastructure.brand_sql import SqlBrandRepository
from api.infrastructure.postgres_database import PostgresDatabase
from tests.brands import SVG, brand, palette, png

type Factory = Callable[[pytest.FixtureRequest], BrandRepository]


def _memory(request: pytest.FixtureRequest) -> BrandRepository:
    return InMemoryBrandRepository()


def _sql(request: pytest.FixtureRequest) -> BrandRepository:
    database: PostgresDatabase = request.getfixturevalue("empty_database")
    return SqlBrandRepository(database)


ADAPTERS = [
    pytest.param(_memory, id="memory"),
    pytest.param(_sql, id="sql"),
]


@pytest.fixture(params=ADAPTERS)
def repository(request: pytest.FixtureRequest) -> BrandRepository:
    factory: Factory = request.param
    return factory(request)


async def test_there_is_no_brand_until_one_is_saved(repository: BrandRepository) -> None:
    with pytest.raises(EntityNotFound):
        await repository.get(INSTALLATION_BRAND)


async def test_a_brand_with_svg_and_png_logos_comes_back_whole(repository: BrandRepository) -> None:
    saved = brand()
    saved.logo = BrandLogo(Image(SVG, ImageFormat.SVG), Image(png(), ImageFormat.PNG))

    await repository.save(saved)
    loaded = await repository.get(INSTALLATION_BRAND)

    assert (loaded.name, loaded.logo, loaded.palettes) == (saved.name, saved.logo, saved.palettes)
    assert (loaded.created_at, loaded.updated_at) == (saved.created_at, saved.updated_at)


async def test_saving_again_replaces_the_colours_and_logo(repository: BrandRepository) -> None:
    await repository.save(brand())
    changed = replace(brand(), logo=BrandLogo(Image(png(), ImageFormat.PNG)), palettes=None)
    changed.updated_at += timedelta(minutes=1)

    await repository.save(changed)
    loaded = await repository.get(INSTALLATION_BRAND)

    assert loaded.palettes is None
    assert loaded.logo == BrandLogo(Image(png(), ImageFormat.PNG))
    assert loaded.updated_at == changed.updated_at


async def test_deleting_removes_the_colours_and_logos_too(repository: BrandRepository) -> None:
    await repository.save(brand())

    await repository.delete(INSTALLATION_BRAND)
    await repository.delete(INSTALLATION_BRAND)

    with pytest.raises(EntityNotFound):
        await repository.get(INSTALLATION_BRAND)
    await repository.save(brand(logo=False))
    assert (await repository.get(INSTALLATION_BRAND)).logo is None


async def test_a_failed_save_leaves_the_previous_brand_whole(
    empty_database: PostgresDatabase, database_engine: sa.Engine
) -> None:
    repository = SqlBrandRepository(empty_database)
    await repository.save(brand())
    # Refuses the colours, which are written after the brand row in the same save.
    with database_engine.begin() as connection:
        connection.execute(
            sa.text(
                "ALTER TABLE brand_palettes"
                " ADD CONSTRAINT refuse_for_test CHECK (\"primary\" <> '#999999')"
            )
        )
    try:
        broken = replace(brand(logo=False), name="Half saved")
        broken.palettes = BrandPalettes(palette("#999999"), palette("#999999"))

        with pytest.raises(Unavailable):
            await repository.save(broken)
    finally:
        with database_engine.begin() as connection:
            connection.execute(
                sa.text("ALTER TABLE brand_palettes DROP CONSTRAINT refuse_for_test")
            )

    loaded = await repository.get(INSTALLATION_BRAND)
    assert (loaded.name, loaded.logo, loaded.palettes) == (
        brand().name,
        brand().logo,
        brand().palettes,
    )
