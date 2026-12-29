"""The auth domain's entity and rules, shared by every app that handles users."""

from core_domain.auth.entities import (
    Session,
    User,
    UserRole,
    UserStatus,
    require_an_admin_remains,
)

__all__ = ["Session", "User", "UserRole", "UserStatus", "require_an_admin_remains"]
