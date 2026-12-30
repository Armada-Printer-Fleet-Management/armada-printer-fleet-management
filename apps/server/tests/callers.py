"""A token check for tests, where the token is the role: "Bearer staff" is signed in as staff."""

from api.common.authentication import Caller, InvalidAccessToken, Role

AS_STAFF = {"Authorization": "Bearer staff"}


async def token_is_role(token: str) -> Caller:
    if token not in Role:
        raise InvalidAccessToken
    return Caller(token, frozenset({Role(token)}))
