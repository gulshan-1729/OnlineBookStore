"""Phase 3 auth API tests (API_PLAN.md A1–A7, D6/D13/D16)."""

import pytest
from django.contrib.auth.models import AnonymousUser
from rest_framework.test import APIRequestFactory
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.models import User
from apps.core.permissions import IsAdminRole, IsCustomer
from conftest import TEST_PASSWORD

REGISTER_URL = "/api/v1/auth/register/"
LOGIN_URL = "/api/v1/auth/login/"
REFRESH_URL = "/api/v1/auth/refresh/"
LOGOUT_URL = "/api/v1/auth/logout/"
ME_URL = "/api/v1/auth/me/"
PROFILE_URL = "/api/v1/auth/profile/"
CHANGE_PASSWORD_URL = "/api/v1/auth/change-password/"

pytestmark = pytest.mark.django_db


def _register(api_client, email="jane@example.com", password=TEST_PASSWORD, **extra):
    return api_client.post(
        REGISTER_URL,
        {"email": email, "password": password, "full_name": "Jane Doe", **extra},
        format="json",
    )


def _login(api_client, email="customer@example.com", password=TEST_PASSWORD):
    return api_client.post(LOGIN_URL, {"email": email, "password": password}, format="json")


def _csrf(api_client):
    return api_client.cookies["csrftoken"].value


def _bearer(api_client, access):
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")


# ---------------------------------------------------------------- registration


class TestRegister:
    def test_register_success(self, api_client):
        response = _register(api_client, email="Jane@Example.com")
        assert response.status_code == 201
        body = response.json()
        assert body["user"]["email"] == "jane@example.com"
        assert body["user"]["role"] == "CUSTOMER"
        assert body["user"]["full_name"] == "Jane Doe"
        assert body["access"]
        assert "password" not in body["user"]

        user = User.objects.get(email="jane@example.com")
        assert user.password.startswith("argon2")
        assert user.role == User.Role.CUSTOMER
        assert not user.is_staff and not user.is_superuser

    def test_register_sets_cookies(self, api_client):
        response = _register(api_client)
        refresh = response.cookies["refresh"]
        assert refresh.value
        assert refresh["httponly"]
        assert refresh["path"] == "/api/v1/auth/"
        assert refresh["samesite"] == "Lax"
        assert response.cookies["csrftoken"].value

    def test_duplicate_email_rejected(self, api_client, user):
        response = _register(api_client, email="CUSTOMER@example.com")
        assert response.status_code == 400
        assert "email" in response.json()["fields"]

    @pytest.mark.parametrize(
        "payload",
        [
            {"email": "not-an-email", "password": TEST_PASSWORD},
            {"email": "jane@example.com", "password": "Sh0rt-pass"},
            {"email": "jane@example.com", "password": "password1234"},
            {"email": "jane@example.com"},
            {"password": TEST_PASSWORD},
            {"email": "jane@example.com", "password": TEST_PASSWORD, "full_name": "x" * 151},
        ],
    )
    def test_invalid_data_rejected(self, api_client, payload):
        response = api_client.post(REGISTER_URL, payload, format="json")
        assert response.status_code == 400
        assert response.json()["fields"]
        assert not User.objects.filter(email="jane@example.com").exists()


# ----------------------------------------------------------------------- login


class TestLogin:
    def test_login_success(self, api_client, user):
        response = _login(api_client)
        assert response.status_code == 200
        body = response.json()
        assert body["access"]
        assert body["user"]["email"] == user.email
        assert response.cookies["refresh"].value
        assert response.cookies["csrftoken"].value

    def test_login_email_case_insensitive(self, api_client, user):
        response = _login(api_client, email="CUSTOMER@EXAMPLE.COM")
        assert response.status_code == 200

    def test_wrong_password_generic_401(self, api_client, user):
        response = _login(api_client, password="Wrong-Passphrase-99")
        assert response.status_code == 401
        assert response.json()["detail"] == "Invalid email or password."

    def test_unknown_email_same_message(self, api_client, db):
        response = _login(api_client, email="nobody@example.com")
        assert response.status_code == 401
        assert response.json()["detail"] == "Invalid email or password."

    def test_inactive_user_cannot_login(self, api_client, user):
        user.is_active = False
        user.save()
        response = _login(api_client)
        assert response.status_code == 401
        assert response.json()["detail"] == "Invalid email or password."

    def test_login_throttled_after_limit(self, api_client, user):
        for _ in range(10):
            assert _login(api_client, password="Wrong-Passphrase-99").status_code == 401
        assert _login(api_client, password="Wrong-Passphrase-99").status_code == 429


# ------------------------------------------------------------- access-token auth


class TestAccessTokenAuth:
    def test_me_with_bearer_token(self, api_client, user):
        access = _login(api_client).json()["access"]
        _bearer(api_client, access)
        response = api_client.get(ME_URL)
        assert response.status_code == 200
        body = response.json()
        assert body["email"] == user.email
        assert body["role"] == "CUSTOMER"
        assert "date_joined" in body
        assert "password" not in body

    def test_me_without_token(self, api_client, db):
        assert api_client.get(ME_URL).status_code == 401

    def test_me_with_garbage_token(self, api_client, db):
        _bearer(api_client, "not-a-jwt")
        assert api_client.get(ME_URL).status_code == 401


# --------------------------------------------------------------------- refresh


class TestRefresh:
    def test_refresh_rotates_and_blacklists_old(self, api_client, user):
        login = _login(api_client)
        old_refresh = login.cookies["refresh"].value
        response = api_client.post(REFRESH_URL, HTTP_X_CSRFTOKEN=_csrf(api_client))
        assert response.status_code == 200
        new_refresh = response.cookies["refresh"].value
        assert response.json()["access"]
        assert new_refresh != old_refresh

        old_jti = RefreshToken(old_refresh, verify=False)["jti"]
        outstanding = OutstandingToken.objects.get(jti=old_jti, user=user)
        assert BlacklistedToken.objects.filter(token=outstanding).exists()

        # The new access token works.
        _bearer(api_client, response.json()["access"])
        assert api_client.get(ME_URL).status_code == 200

    def test_refresh_reuse_revokes_family(self, api_client, user):
        login = _login(api_client)
        old_refresh = login.cookies["refresh"].value
        csrf = _csrf(api_client)
        rotated = api_client.post(REFRESH_URL, HTTP_X_CSRFTOKEN=csrf)
        assert rotated.status_code == 200

        api_client.cookies["refresh"] = old_refresh
        reuse = api_client.post(REFRESH_URL, HTTP_X_CSRFTOKEN=csrf)
        assert reuse.status_code == 401

        # Every outstanding token of the user (old + rotated) is blacklisted.
        outstanding_ids = OutstandingToken.objects.filter(user=user).values_list("id", flat=True)
        assert outstanding_ids.count() == 2
        assert BlacklistedToken.objects.filter(token_id__in=outstanding_ids).count() == 2

        # The rotated token is dead too.
        api_client.cookies["refresh"] = rotated.cookies["refresh"].value
        assert api_client.post(REFRESH_URL, HTTP_X_CSRFTOKEN=csrf).status_code == 401

    def test_refresh_without_cookie(self, api_client, db):
        api_client.get("/api/v1/health/")  # no auth cookies yet
        response = api_client.post(REFRESH_URL)
        assert response.status_code in (401, 403)

    def test_refresh_requires_csrf_header(self, api_client, user):
        _login(api_client)
        response = api_client.post(REFRESH_URL)
        assert response.status_code == 403

    def test_refresh_ignores_body_token(self, api_client, user):
        login = _login(api_client)
        raw = login.cookies["refresh"].value
        del api_client.cookies["refresh"]
        response = api_client.post(
            REFRESH_URL, {"refresh": raw}, format="json", HTTP_X_CSRFTOKEN=_csrf(api_client)
        )
        assert response.status_code == 401


# ---------------------------------------------------------------------- logout


class TestLogout:
    def test_logout_blacklists_and_clears_cookie(self, api_client, user):
        login = _login(api_client)
        _bearer(api_client, login.json()["access"])
        response = api_client.post(LOGOUT_URL, HTTP_X_CSRFTOKEN=_csrf(api_client))
        assert response.status_code == 204
        assert response.cookies["refresh"].value == ""

        assert BlacklistedToken.objects.filter(token__user=user).count() == 1
        api_client.cookies["refresh"] = login.cookies["refresh"].value
        assert (
            api_client.post(REFRESH_URL, HTTP_X_CSRFTOKEN=_csrf(api_client)).status_code == 401
        )

    def test_logout_requires_authentication(self, api_client, user):
        _login(api_client)
        response = api_client.post(LOGOUT_URL, HTTP_X_CSRFTOKEN=_csrf(api_client))
        assert response.status_code == 401

    def test_logout_requires_csrf(self, api_client, user):
        login = _login(api_client)
        _bearer(api_client, login.json()["access"])
        assert api_client.post(LOGOUT_URL).status_code == 403


# --------------------------------------------------------------------- profile


class TestProfile:
    def test_get_profile(self, auth_client, user):
        response = auth_client.get(ME_URL)
        assert response.status_code == 200
        assert response.json()["full_name"] == "Customer One"

    def test_update_profile(self, auth_client, user):
        response = auth_client.patch(
            PROFILE_URL,
            {"full_name": "Updated Name", "phone_number": "+919876543210"},
            format="json",
        )
        assert response.status_code == 200
        user.refresh_from_db()
        assert user.full_name == "Updated Name"
        assert user.phone_number == "+919876543210"

    @pytest.mark.parametrize(
        "payload",
        [
            {"email": "new@example.com"},
            {"role": "ADMIN"},
            {"is_staff": True},
            {"is_superuser": True},
            {"is_active": False},
            {"password": "Another-Passphrase-99"},
        ],
    )
    def test_forbidden_fields_rejected(self, auth_client, user, payload):
        response = auth_client.patch(
            PROFILE_URL, {"full_name": "Hacker", **payload}, format="json"
        )
        assert response.status_code == 400
        assert response.json()["fields"]
        user.refresh_from_db()
        assert user.email == "customer@example.com"
        assert user.role == User.Role.CUSTOMER
        assert user.full_name == "Customer One"
        assert not user.is_staff and not user.is_superuser and user.is_active
        assert user.check_password(TEST_PASSWORD)

    def test_profile_requires_auth(self, api_client, db):
        assert api_client.patch(PROFILE_URL, {}, format="json").status_code == 401


# -------------------------------------------------------------- change password


class TestChangePassword:
    def test_change_password_success_revokes_sessions(self, api_client, user):
        login = _login(api_client)
        _bearer(api_client, login.json()["access"])
        response = api_client.post(
            CHANGE_PASSWORD_URL,
            {"current_password": TEST_PASSWORD, "new_password": "Brand-New-Passphrase-77"},
            format="json",
        )
        assert response.status_code == 200
        assert response.json()["detail"] == "Password updated."
        assert response.cookies["refresh"].value == ""

        user.refresh_from_db()
        assert user.check_password("Brand-New-Passphrase-77")
        assert BlacklistedToken.objects.filter(token__user=user).count() == 1

        api_client.cookies["refresh"] = login.cookies["refresh"].value
        assert (
            api_client.post(REFRESH_URL, HTTP_X_CSRFTOKEN=_csrf(api_client)).status_code == 401
        )
        assert _login(api_client).status_code == 401
        assert _login(api_client, password="Brand-New-Passphrase-77").status_code == 200

    def test_wrong_current_password(self, auth_client, user):
        response = auth_client.post(
            CHANGE_PASSWORD_URL,
            {"current_password": "Wrong-Passphrase-99", "new_password": "Brand-New-Passphrase-77"},
            format="json",
        )
        assert response.status_code == 400
        assert "current_password" in response.json()["fields"]
        user.refresh_from_db()
        assert user.check_password(TEST_PASSWORD)

    def test_weak_new_password(self, auth_client, user):
        response = auth_client.post(
            CHANGE_PASSWORD_URL,
            {"current_password": TEST_PASSWORD, "new_password": "short"},
            format="json",
        )
        assert response.status_code == 400
        assert "new_password" in response.json()["fields"]

    def test_requires_auth(self, api_client, db):
        response = api_client.post(CHANGE_PASSWORD_URL, {}, format="json")
        assert response.status_code == 401


# ------------------------------------------------------------ role permissions


class TestRolePermissions:
    def _request(self, user=None):
        request = APIRequestFactory().get("/api/v1/health/")
        request.user = user if user is not None else AnonymousUser()
        return request

    def test_is_admin_role(self, admin_user, user):
        permission = IsAdminRole()
        assert permission.has_permission(self._request(admin_user), None)
        assert not permission.has_permission(self._request(user), None)
        assert not permission.has_permission(self._request(), None)

    def test_is_customer(self, admin_user, user):
        permission = IsCustomer()
        assert permission.has_permission(self._request(user), None)
        assert not permission.has_permission(self._request(admin_user), None)
        assert not permission.has_permission(self._request(), None)