from dataclasses import fields
from datetime import UTC

from core_domain import ids
from core_domain.brand import Brand, BrandLogo, BrandPalette, BrandPalettes

from proto_utils.gen.brand.v1 import brand_pb2
from proto_utils.gen.common.v1.time_status_pb2 import TimeStatus
from proto_utils.gen.id.v1.brand_id_pb2 import BrandId
from proto_utils.mapper import ProtoMapper
from proto_utils.mappers.image import ImageMapper

_PALETTE_FIELDS = tuple(field.name for field in fields(BrandPalette))


class BrandMapper(ProtoMapper[Brand, brand_pb2.Brand]):
    def to_proto(self, entity: Brand) -> brand_pb2.Brand:
        message = brand_pb2.Brand(
            id=self.id_to_proto(BrandId, entity.id),
            name=entity.name or "",
            time_status=TimeStatus(created_at=entity.created_at, updated_at=entity.updated_at),
        )
        if entity.logo:
            message.logo.CopyFrom(self.logo_to_proto(entity.logo))
        if entity.palettes:
            message.light.CopyFrom(self.palette_to_proto(entity.palettes.light))
            message.dark.CopyFrom(self.palette_to_proto(entity.palettes.dark))
        return message

    def to_entity(self, message: brand_pb2.Brand) -> Brand:
        light = self.palette_from_proto(message.light) if message.HasField("light") else None
        dark = self.palette_from_proto(message.dark) if message.HasField("dark") else None
        return Brand(
            id=self.id_from_proto(ids.BrandId, message.id),
            name=message.name or None,
            logo=self.logo_from_proto(message.logo) if message.HasField("logo") else None,
            palettes=BrandPalettes(light, dark) if light and dark else None,
            created_at=message.time_status.created_at.ToDatetime(UTC),
            updated_at=message.time_status.updated_at.ToDatetime(UTC),
        )

    @staticmethod
    def palette_to_proto(palette: BrandPalette) -> brand_pb2.BrandPalette:
        return brand_pb2.BrandPalette(**{name: getattr(palette, name) for name in _PALETTE_FIELDS})

    @staticmethod
    def palette_from_proto(message: brand_pb2.BrandPalette) -> BrandPalette:
        """Raises RuleViolation for a colour that is not #rrggbb, including a missing one."""
        return BrandPalette(**{name: getattr(message, name) for name in _PALETTE_FIELDS})

    @staticmethod
    def logo_to_proto(logo: BrandLogo) -> brand_pb2.BrandLogo:
        message = brand_pb2.BrandLogo(light=ImageMapper.to_proto(logo.light))
        if logo.dark:
            message.dark.CopyFrom(ImageMapper.to_proto(logo.dark))
        return message

    @staticmethod
    def logo_from_proto(message: brand_pb2.BrandLogo) -> BrandLogo:
        """The logo as sent, before the server checks its images. Raises ValueError for an image
        with no format."""
        dark = ImageMapper.from_proto(message.dark) if message.HasField("dark") else None
        return BrandLogo(light=ImageMapper.from_proto(message.light), dark=dark)
