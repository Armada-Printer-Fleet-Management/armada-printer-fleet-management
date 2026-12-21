"""Strongly typed DDD domain ID for the brand domain. Mirrors id/v1/brand_id.proto."""

from core_domain.ddd.typed_id import TypedId


class BrandId(TypedId):
    __slots__ = ()
