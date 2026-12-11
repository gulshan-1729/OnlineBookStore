"""Uniform {detail, code, fields?} envelope across every error status."""

import pytest
from rest_framework.settings import api_settings
from rest_framework.throttling import SimpleRateThrottle

from apps.core.exceptions import api_exception_handler

pytestmark = pytest.mark.django_db

ME_URL = "/api/v1/auth/me/"
REGISTER_URL = "/api/v1/auth/register/"
LOGIN_URL = "/api/v1/auth/login/"
BOOKS_URL = "/api/v1/books/"
ADMIN_BOOKS_URL = "/api/v1/admin/books/"
PASSWORD = "Str0ng-Passphrase-2026"


def test_401_envelope(api_client):
    response = api_client.get(ME_URL)

    assert response.status_code == 401
    assert response.data["code"] == "not_authenticated"
    assert set(response.data) == {"detail", "code"}


def test_403_envelope(auth_client):
    response = auth_client.post(ADMIN_BOOKS_URL, {}, format="json")

    assert response.status_code == 403
    assert response.data == {
        "detail": "Administrator access required.",
        "code": "permission_denied",
    }


def test_404_envelope(api_client):
    response = api_client.get(f"{BOOKS_URL}999999/")

    assert response.status_code == 404
    assert response.data == {"detail": "Not found.", "code": "not_found"}


def test_405_envelope(api_client):
    response = api_client.put(BOOKS_URL, {})

    assert response.status_code == 405
    assert response.data["code"] == "method_not_allowed"
    assert set(response.data) == {"detail", "code"}


def test_400_validation_envelope_keeps_fields(user):
    from rest_framework.test import APIClient

    response = APIClient().post(
        REGISTER_URL,
        {"email": user.email, "password": PASSWORD, "full_name": "Dup"},
        format="json",
    )

    assert response.status_code == 400
    assert response.data["detail"] == "Validation error."
    assert response.data["code"] == "invalid"
    assert response.data["fields"]["email"] == [
        "An account with this email already exists."
    ]


def test_429_envelope(monkeypatch):
    from rest_framework.test import APIClient

    rates = dict(api_settings.DEFAULT_THROTTLE_RATES)
    rates["auth"] = "2/min"
    monkeypatch.setattr(SimpleRateThrottle, "THROTTLE_RATES", rates)

    client = APIClient()
    for attempt in range(3):
        response = client.post(
            LOGIN_URL,
            {"email": f"probe{attempt}@example.com", "password": PASSWORD},
            format="json",
        )

    assert response.status_code == 429
    assert response.data["code"] == "throttled"
    assert set(response.data) == {"detail", "code"}


def test_unhandled_exception_handler_returns_generic_500():
    response = api_exception_handler(RuntimeError("secret stack detail"), {})

    assert response.status_code == 500
    assert response.data == {
        "detail": "An internal server error occurred.",
        "code": "server_error",
    }


def test_unhandled_view_exception_returns_generic_json(api_client, monkeypatch):
    def boom(self):
        raise RuntimeError("mysql://root:password@db leaked")

    monkeypatch.setattr("apps.books.views.BookListAPIView.get_queryset", boom)

    response = api_client.get(BOOKS_URL)

    assert response.status_code == 500
    assert response["Content-Type"].startswith("application/json")
    assert response.json() == {
        "detail": "An internal server error occurred.",
        "code": "server_error",
    }
    assert "password" not in response.content.decode()
    assert "RuntimeError" not in response.content.decode()
