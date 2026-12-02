import pytest
from connectrpc.code import Code
from connectrpc.errors import ConnectError
from core_domain.ddd import AlreadyExists
from fastapi import HTTPException, status

from api.routers.domain_errors import domain_errors_as_http


def test_a_duplicate_is_a_conflict() -> None:
    with pytest.raises(HTTPException) as raised, domain_errors_as_http():
        raise AlreadyExists("user", "email")

    assert raised.value.status_code == status.HTTP_409_CONFLICT


@pytest.mark.parametrize(
    ("code", "expected"),
    [
        (Code.UNAUTHENTICATED, status.HTTP_401_UNAUTHORIZED),
        (Code.PERMISSION_DENIED, status.HTTP_403_FORBIDDEN),
    ],
)
def test_a_refused_sign_in_keeps_its_meaning_and_message(code: Code, expected: int) -> None:
    with pytest.raises(HTTPException) as raised, domain_errors_as_http():
        raise ConnectError(code, "refused")

    assert (raised.value.status_code, raised.value.detail) == (expected, "refused")


def test_any_other_connect_error_is_not_reported_as_a_refused_sign_in() -> None:
    with pytest.raises(ConnectError), domain_errors_as_http():
        raise ConnectError(Code.INTERNAL, "unexpected")
