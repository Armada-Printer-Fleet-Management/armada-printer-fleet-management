from datetime import UTC, datetime

from connectrpc.code import Code
from connectrpc.errors import ConnectError
from connectrpc.request import RequestContext
from core_domain.brand import BrandLogo, BrandPalette
from google.protobuf.message import Message
from google.protobuf.timestamp_pb2 import Timestamp
from proto_utils.gen.brand.v1 import brand_pb2
from proto_utils.gen.server.v1.brand_service_pb2 import (
    DeleteBrandRequest,
    DeleteBrandResponse,
    GetBrandRequest,
    GetBrandResponse,
    UpdateBrandRequest,
    UpdateBrandResponse,
)
from proto_utils.mappers import BrandMapper

from api.common.brand_logo import UnsafeLogo, checked_logo
from api.domains.brand.service import BrandService
from api.services.domain_errors import domain_errors_as_connect


def _expected(request: Message, timestamp: Timestamp) -> datetime | None:
    """The version a change was made from: unset means it was made while there was no brand."""
    if not request.HasField("expected_updated_at"):
        return None
    return timestamp.ToDatetime(UTC)


class BrandServiceImplementation:
    """The Connect handler for server.v1.BrandService."""

    _mapper = BrandMapper()

    def __init__(self, brands: BrandService) -> None:
        self._brands = brands

    async def get_brand(
        self, request: GetBrandRequest, ctx: RequestContext[GetBrandRequest, GetBrandResponse], /
    ) -> GetBrandResponse:
        with domain_errors_as_connect():
            brand = await self._brands.brand()
        return GetBrandResponse(brand=self._mapper.to_proto(brand) if brand else None)

    async def update_brand(
        self,
        request: UpdateBrandRequest,
        ctx: RequestContext[UpdateBrandRequest, UpdateBrandResponse],
        /,
    ) -> UpdateBrandResponse:
        logo = self._logo(request.logo) if request.HasField("logo") else None
        with domain_errors_as_connect():
            light = self._palette(request, "light")
            dark = self._palette(request, "dark")
            brand = await self._brands.update(
                name=request.name,
                logo=logo,
                light=light,
                dark=dark,
                expected_updated_at=_expected(request, request.expected_updated_at),
            )
        return UpdateBrandResponse(brand=self._mapper.to_proto(brand))

    async def delete_brand(
        self,
        request: DeleteBrandRequest,
        ctx: RequestContext[DeleteBrandRequest, DeleteBrandResponse],
        /,
    ) -> DeleteBrandResponse:
        with domain_errors_as_connect():
            await self._brands.delete(
                expected_updated_at=_expected(request, request.expected_updated_at)
            )
        return DeleteBrandResponse()

    def _palette(self, request: UpdateBrandRequest, theme: str) -> BrandPalette | None:
        if not request.HasField(theme):
            return None
        message: brand_pb2.BrandPalette = getattr(request, theme)
        return self._mapper.palette_from_proto(message)

    def _logo(self, message: brand_pb2.BrandLogo) -> BrandLogo:
        try:
            return checked_logo(self._mapper.logo_from_proto(message))
        except (UnsafeLogo, ValueError) as error:
            raise ConnectError(Code.INVALID_ARGUMENT, f"Logo refused: {error}") from error
