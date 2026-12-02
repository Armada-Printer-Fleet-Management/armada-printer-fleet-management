from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from connectrpc.code import Code
from connectrpc.errors import ConnectError
from core_domain.ddd import InvalidValue, ValueNotFound
from core_domain.ids import UserId

from api.common.access_policy import STAFF
from api.common.authentication import Role, current_caller
from api.domains.auth.service import UserService


@dataclass(frozen=True)
class RequestUser:
    """The user making the current request, and the roles their access token gives them."""

    user_id: UserId
    roles: frozenset[Role]

    def sees_every_job(self) -> bool:
        """Staff and admin see every print job, as the access policy defines staff."""
        return not self.roles.isdisjoint(STAFF)


type ResolveUser = Callable[[], Awaitable[RequestUser]]


def user_resolver(users: UserService) -> ResolveUser:
    """Finds the user behind the current request's access token. It refuses a request without a
    token even while AUTH_ENFORCE is off, since there is then nobody to act for."""

    async def resolve() -> RequestUser:
        caller = current_caller()
        if caller is None:
            raise ConnectError(Code.UNAUTHENTICATED, "sign in to use this service")
        try:
            user = await users.user_by_identity_provider_ref(caller.subject)
        except (ValueNotFound, InvalidValue) as error:
            raise ConnectError(Code.UNAUTHENTICATED, "no user is linked to this sign-in") from error
        if not user.can_sign_in():
            raise ConnectError(Code.PERMISSION_DENIED, "this account is not active")
        return RequestUser(user.id, caller.roles)

    return resolve
