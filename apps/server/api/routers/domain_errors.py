from collections.abc import Generator
from contextlib import contextmanager

import structlog
from connectrpc.code import Code
from connectrpc.errors import ConnectError
from core_domain.ddd import (
    AlreadyExists,
    EntityNotFound,
    InvalidValue,
    RuleViolation,
    Unavailable,
)
from fastapi import HTTPException, status

logger = structlog.stdlib.get_logger(__name__)


# What finding the signed-in user raises, shared with the RPC handlers.
_SIGN_IN_STATUS = {
    Code.UNAUTHENTICATED: status.HTTP_401_UNAUTHORIZED,
    Code.PERMISSION_DENIED: status.HTTP_403_FORBIDDEN,
}


@contextmanager
def domain_errors_as_http() -> Generator[None]:
    """Reports the domain's errors, and a refused sign-in, to REST clients with the matching
    status, as domain_errors_as_connect does for RPC clients."""
    try:
        yield
    except ConnectError as error:
        if error.code not in _SIGN_IN_STATUS:
            raise
        raise HTTPException(_SIGN_IN_STATUS[error.code], error.message) from error
    except EntityNotFound as error:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(error)) from error
    except InvalidValue as error:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(error)) from error
    except (AlreadyExists, RuleViolation) as error:
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from error
    except Unavailable as error:
        # Only the message is reported; the cause is logged because it can name internal hosts.
        logger.warning("dependency unavailable", exc_info=error)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(error)) from error
