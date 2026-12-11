"""Refresh-token cookie handling and token-family revocation (D6, A3, A7)."""

from datetime import datetime, timezone

from django.conf import settings
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)


def track_refresh_token(token):
    """Register an issued refresh token so family revocation can reach it.

    SimpleJWT only creates OutstandingToken rows on blacklist; without this,
    a never-refreshed token would survive reuse detection and password change.
    """
    OutstandingToken.objects.get_or_create(
        jti=token["jti"],
        defaults={
            "user_id": token.payload.get("user_id"),
            "token": str(token),
            "expires_at": datetime.fromtimestamp(token["exp"], tz=timezone.utc),
        },
    )


def set_refresh_cookie(response, token):
    response.set_cookie(
        settings.REFRESH_COOKIE_NAME,
        token,
        max_age=int(settings.SIMPLE_JWT["REFRESH_TOKEN_LIFETIME"].total_seconds()),
        httponly=True,
        secure=settings.REFRESH_COOKIE_SECURE,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
        path=settings.REFRESH_COOKIE_PATH,
    )


def clear_refresh_cookie(response):
    response.delete_cookie(
        settings.REFRESH_COOKIE_NAME,
        path=settings.REFRESH_COOKIE_PATH,
        samesite=settings.REFRESH_COOKIE_SAMESITE,
    )


def revoke_user_refresh_tokens(user_id):
    """Blacklist every outstanding refresh token of a user (reuse / password change)."""
    for outstanding in OutstandingToken.objects.filter(user_id=user_id):
        BlacklistedToken.objects.get_or_create(token=outstanding)