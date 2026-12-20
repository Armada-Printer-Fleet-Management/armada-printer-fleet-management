"""Strongly typed DDD domain ID for the notification domain. Mirrors id/v1/notification_id.proto."""

from core_domain.ddd.typed_id import TypedId


class NotificationId(TypedId):
    __slots__ = ()
