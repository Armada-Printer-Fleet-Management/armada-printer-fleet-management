"""production_parts() builds new parts on each call, so each app holds state of its own."""

from dataclasses import fields

import pytest

from api.main import production_parts


def test_two_calls_share_no_domain_service() -> None:
    first, second = production_parts(), production_parts()

    for field in fields(first.services):
        assert getattr(first.services, field.name) is not getattr(second.services, field.name)


def test_two_calls_share_no_lifespan_resource() -> None:
    first, second = production_parts(), production_parts()

    assert len(first.resources) == len(second.resources)
    for first_resource, second_resource in zip(first.resources, second.resources, strict=True):
        assert first_resource is not second_resource


def test_with_mail_on_the_mail_server_is_a_non_critical_dependency(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("MAIL_FROM", "noreply@example.com")

    check = production_parts().dependency_checks["mail_server"]

    assert check.critical is False


def test_with_mail_off_there_is_no_mail_server_dependency(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("MAIL_FROM", raising=False)

    assert "mail_server" not in production_parts().dependency_checks
