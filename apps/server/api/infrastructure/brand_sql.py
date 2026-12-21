from dataclasses import fields
from uuid import UUID

import sqlalchemy as sa
from core_domain.brand import Brand, BrandLogo, BrandPalette, BrandPalettes
from core_domain.common import Image
from core_domain.ddd import EntityNotFound
from core_domain.ids import BrandId

from api.domains.brand.repository import BrandRepository
from api.infrastructure.enum_ids import BRAND_THEME_IDS, IMAGE_FORMAT_IDS, by_stored_id
from api.infrastructure.sql_repository import SqlRepository

_COLOURS = tuple(field.name for field in fields(BrandPalette))
_LIGHT, _DARK = BRAND_THEME_IDS["light"], BRAND_THEME_IDS["dark"]
_FORMAT = by_stored_id(IMAGE_FORMAT_IDS)

_metadata = sa.MetaData()
_brands = sa.Table(
    "brands",
    _metadata,
    sa.Column("id", sa.Uuid(), primary_key=True),
    sa.Column("name", sa.Text()),
    sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
)
_palettes = sa.Table(
    "brand_palettes",
    _metadata,
    sa.Column("brand_id", sa.Uuid(), primary_key=True),
    sa.Column("theme", sa.Uuid(), primary_key=True),
    *(sa.Column(colour, sa.Text(), nullable=False) for colour in _COLOURS),
)
_logos = sa.Table(
    "brand_logos",
    _metadata,
    sa.Column("brand_id", sa.Uuid(), primary_key=True),
    sa.Column("theme", sa.Uuid(), primary_key=True),
    sa.Column("format", sa.Uuid(), nullable=False),
    sa.Column("content", sa.LargeBinary(), nullable=False),
)


def _palette(row: sa.RowMapping) -> BrandPalette:
    return BrandPalette(**{colour: row[colour] for colour in _COLOURS})


def _image(row: sa.RowMapping) -> Image:
    return Image(row["content"], _FORMAT[row["format"]])


def _palette_row(brand_id: BrandId, theme: UUID, palette: BrandPalette) -> dict[str, object]:
    return {
        "brand_id": brand_id.value,
        "theme": theme,
        **{colour: getattr(palette, colour) for colour in _COLOURS},
    }


def _logo_row(brand_id: BrandId, theme: UUID, image: Image) -> dict[str, object]:
    return {
        "brand_id": brand_id.value,
        "theme": theme,
        "format": IMAGE_FORMAT_IDS[image.format],
        "content": image.content,
    }


class SqlBrandRepository(SqlRepository, BrandRepository):
    async def get(self, entity_id: BrandId) -> Brand:
        async with self._snapshot() as connection:
            result = await connection.execute(
                sa.select(_brands).where(_brands.c.id == entity_id.value)
            )
            brand = result.mappings().one_or_none()
            result = await connection.execute(
                sa.select(_palettes).where(_palettes.c.brand_id == entity_id.value)
            )
            palettes = {row["theme"]: _palette(row) for row in result.mappings()}
            result = await connection.execute(
                sa.select(_logos).where(_logos.c.brand_id == entity_id.value)
            )
            logos = {row["theme"]: _image(row) for row in result.mappings()}
        if brand is None:
            raise EntityNotFound(entity_id)
        light, dark = palettes.get(_LIGHT), palettes.get(_DARK)
        light_logo = logos.get(_LIGHT)
        return Brand(
            id=entity_id,
            name=brand["name"],
            logo=BrandLogo(light_logo, logos.get(_DARK)) if light_logo else None,
            palettes=BrandPalettes(light, dark) if light and dark else None,
            created_at=brand["created_at"],
            updated_at=brand["updated_at"],
        )

    async def save(self, entity: Brand) -> None:
        row = {
            "id": entity.id.value,
            "name": entity.name,
            "created_at": entity.created_at,
            "updated_at": entity.updated_at,
        }
        palettes = (
            [
                _palette_row(entity.id, _LIGHT, entity.palettes.light),
                _palette_row(entity.id, _DARK, entity.palettes.dark),
            ]
            if entity.palettes
            else []
        )
        logos: list[dict[str, object]] = []
        if entity.logo:
            logos.append(_logo_row(entity.id, _LIGHT, entity.logo.light))
            if entity.logo.dark:
                logos.append(_logo_row(entity.id, _DARK, entity.logo.dark))
        # One transaction, so a failure part way leaves the previous brand whole.
        async with self._transaction() as connection:
            await self._upsert_on(connection, _brands, row, insert_only=("created_at",))
            for table, rows in ((_palettes, palettes), (_logos, logos)):
                await connection.execute(
                    sa.delete(table).where(table.c.brand_id == entity.id.value)
                )
                if rows:
                    await connection.execute(sa.insert(table), rows)

    async def delete(self, entity_id: BrandId) -> None:
        # The colours and logos go with it: their foreign keys cascade.
        async with self._transaction() as connection:
            await connection.execute(sa.delete(_brands).where(_brands.c.id == entity_id.value))
