"""create_admin management command tests."""

from io import StringIO

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from apps.accounts.models import User

PASSWORD = "Str0ng-Passphrase-2026"


def _patch_prompts(monkeypatch, responses):
    answers = iter(responses)
    monkeypatch.setattr(
        "apps.accounts.management.commands.create_admin.getpass.getpass",
        lambda prompt="": next(answers),
    )


@pytest.mark.django_db
def test_create_admin_creates_hashed_admin(monkeypatch):
    _patch_prompts(monkeypatch, [PASSWORD, PASSWORD])
    out = StringIO()

    call_command(
        "create_admin",
        "--email",
        "Admin@Example.com",
        "--full-name",
        "Site Admin",
        stdout=out,
    )

    user = User.objects.get(email="admin@example.com")
    assert user.role == User.Role.ADMIN
    assert user.is_staff is True
    assert user.is_superuser is True
    assert user.full_name == "Site Admin"
    assert user.check_password(PASSWORD)
    assert PASSWORD not in out.getvalue()


@pytest.mark.django_db
def test_create_admin_does_not_touch_existing_user(monkeypatch):
    existing = User.objects.create_user("admin@example.com", PASSWORD)

    def fail_if_prompted(prompt=""):
        raise AssertionError("password should not be prompted for an existing user")

    monkeypatch.setattr(
        "apps.accounts.management.commands.create_admin.getpass.getpass",
        fail_if_prompted,
    )

    call_command("create_admin", "--email", "ADMIN@example.com", stdout=StringIO())

    existing.refresh_from_db()
    assert User.objects.count() == 1
    assert existing.check_password(PASSWORD)


@pytest.mark.django_db
def test_create_admin_rejects_mismatched_passwords(monkeypatch):
    _patch_prompts(monkeypatch, [PASSWORD, "Different-Passphrase-2026"])

    with pytest.raises(CommandError, match="do not match"):
        call_command("create_admin", "--email", "admin@example.com", stdout=StringIO())

    assert not User.objects.exists()


@pytest.mark.django_db
def test_create_admin_rejects_weak_password(monkeypatch):
    _patch_prompts(monkeypatch, ["short", "short"])

    with pytest.raises(CommandError, match="Password rejected"):
        call_command("create_admin", "--email", "admin@example.com", stdout=StringIO())

    assert not User.objects.exists()
