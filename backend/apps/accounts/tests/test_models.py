"""User model tests."""

import pytest
from django.db import IntegrityError, transaction

from apps.accounts.models import User

PASSWORD = "Str0ng-Passphrase-2026"


@pytest.mark.django_db
def test_create_user_normalizes_email_and_sets_defaults():
    user = User.objects.create_user("Mixed.Case@Example.COM", PASSWORD)

    assert user.email == "mixed.case@example.com"
    assert user.role == User.Role.CUSTOMER
    assert user.is_active is True
    assert user.is_staff is False
    assert user.is_superuser is False
    assert user.password != PASSWORD
    assert user.check_password(PASSWORD)


@pytest.mark.django_db
def test_create_user_requires_email():
    with pytest.raises(ValueError):
        User.objects.create_user("", PASSWORD)


@pytest.mark.django_db
def test_create_superuser_gets_admin_role_and_flags():
    user = User.objects.create_superuser("root@example.com", PASSWORD)

    assert user.role == User.Role.ADMIN
    assert user.is_staff is True
    assert user.is_superuser is True


@pytest.mark.django_db
def test_save_lowercases_directly_created_email():
    user = User(email="Upper@Example.COM")
    user.set_password(PASSWORD)
    user.save()

    user.refresh_from_db()
    assert user.email == "upper@example.com"


@pytest.mark.django_db
def test_email_is_unique_case_insensitively():
    User.objects.create_user("same@example.com", PASSWORD)

    with pytest.raises(IntegrityError), transaction.atomic():
        User.objects.create_user("SAME@example.com", PASSWORD)


@pytest.mark.django_db
def test_display_helpers():
    user = User(email="jane@example.com", full_name="Jane Doe")

    assert str(user) == "jane@example.com"
    assert user.get_full_name() == "Jane Doe"
    assert user.get_short_name() == "Jane"
