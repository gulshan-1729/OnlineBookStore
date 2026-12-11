"""Production security-header baseline and CORS allow-list behavior."""

import pytest
from django.test import Client, override_settings

pytestmark = pytest.mark.django_db

HEALTH_URL = "/api/v1/health/"
LOGIN_URL = "/api/v1/auth/login/"

PROD_BASELINE = {
    "DEBUG": False,
    "SECURE_SSL_REDIRECT": False,
    "SECURE_HSTS_SECONDS": 31536000,
    "SECURE_HSTS_INCLUDE_SUBDOMAINS": True,
    "SECURE_HSTS_PRELOAD": True,
    "SECURE_CONTENT_TYPE_NOSNIFF": True,
    "X_FRAME_OPTIONS": "DENY",
    "SECURE_REFERRER_POLICY": "same-origin",
    "SESSION_COOKIE_SECURE": True,
    "CSRF_COOKIE_SECURE": True,
}


@override_settings(**PROD_BASELINE)
def test_https_response_carries_production_security_headers():
    response = Client().get(HEALTH_URL, secure=True)

    assert response.status_code == 200
    assert (
        response["Strict-Transport-Security"]
        == "max-age=31536000; includeSubDomains; preload"
    )
    assert response["X-Content-Type-Options"] == "nosniff"
    assert response["X-Frame-Options"] == "DENY"
    assert response["Referrer-Policy"] == "same-origin"


@override_settings(DEBUG=False, SECURE_SSL_REDIRECT=True)
def test_plain_http_request_is_redirected_to_https():
    response = Client().get(HEALTH_URL)

    assert response.status_code == 301
    assert response["Location"].startswith("https://")


@override_settings(REFRESH_COOKIE_SECURE=True, CSRF_COOKIE_SECURE=True)
def test_login_cookies_are_secure_httponly_and_scoped(api_client, user):
    response = api_client.post(
        LOGIN_URL,
        {"email": user.email, "password": "Str0ng-Passphrase-2026"},
        format="json",
        secure=True,
    )
    assert response.status_code == 200

    refresh = response.cookies["refresh"]
    assert refresh["httponly"] is True
    assert refresh["secure"] is True
    assert refresh["samesite"] == "Lax"
    assert refresh["path"] == "/api/v1/auth/"

    csrf = response.cookies["csrftoken"]
    assert csrf["secure"] is True
    assert csrf["samesite"] == "Lax"


@override_settings(CORS_ALLOWED_ORIGINS=["http://allowed.example"])
def test_cors_preflight_allows_configured_origin():
    response = Client().options(
        HEALTH_URL,
        HTTP_ORIGIN="http://allowed.example",
        HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
    )

    assert response.status_code == 200
    assert response["Access-Control-Allow-Origin"] == "http://allowed.example"
    assert response["Access-Control-Allow-Credentials"] == "true"


@override_settings(CORS_ALLOWED_ORIGINS=["http://allowed.example"])
def test_cors_preflight_rejects_unknown_origin():
    response = Client().options(
        HEALTH_URL,
        HTTP_ORIGIN="http://evil.example",
        HTTP_ACCESS_CONTROL_REQUEST_METHOD="GET",
    )

    assert "Access-Control-Allow-Origin" not in response


@override_settings(CORS_ALLOWED_ORIGINS=["http://allowed.example"])
def test_simple_request_from_unknown_origin_gets_no_cors_headers():
    response = Client().get(HEALTH_URL, HTTP_ORIGIN="http://evil.example")

    assert response.status_code == 200
    assert "Access-Control-Allow-Origin" not in response
