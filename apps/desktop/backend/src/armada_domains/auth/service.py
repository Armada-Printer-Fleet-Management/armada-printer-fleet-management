from core_domain.auth import Session, User
from core_domain.ddd import Service

from armada_domains.auth.errors import SignInRequired
from armada_domains.auth.repository import SessionRepository, UserRepository


class SessionService(Service[SessionRepository]):
    def sign_in(self) -> Session:
        return self._repository.sign_in()

    def sign_out(self) -> None:
        self._repository.sign_out()

    def session(self) -> Session | None:
        return self._repository.session()


class UserService(Service[UserRepository]):
    def __init__(self, repository: UserRepository, sessions: SessionService) -> None:
        super().__init__(repository)
        self._sessions = sessions

    def signed_in_user(self) -> User:
        """The operator's own user, found by the identity provider's subject for their session."""
        session = self._sessions.session()
        if session is None:
            raise SignInRequired("This needs you to be signed in.")
        return self._repository.user_by_identity_provider_ref(session.identity_provider_ref)
