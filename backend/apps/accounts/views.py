"""Authentication endpoints (API_PLAN.md A1–A7)."""

from django.conf import settings
from django.middleware.csrf import get_token
from drf_spectacular.utils import OpenApiResponse, extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    UserSerializer,
)
from apps.accounts.tokens import (
    clear_refresh_cookie,
    revoke_user_refresh_tokens,
    set_refresh_cookie,
    track_refresh_token,
)
from apps.core.csrf import CookieCsrfRequiredMixin
from apps.core.throttling import LoginEmailRateThrottle

AccessResponse = inline_serializer(
    name="AccessResponse", fields={"access": serializers.CharField()}
)
AuthResponse = inline_serializer(
    name="AuthResponse",
    fields={"access": serializers.CharField(), "user": UserSerializer()},
)
DetailResponse = inline_serializer(
    name="DetailResponse", fields={"detail": serializers.CharField()}
)


def _auth_response(user, status_code):
    refresh = RefreshToken.for_user(user)
    track_refresh_token(refresh)
    response = Response(
        {"user": UserSerializer(user).data, "access": str(refresh.access_token)},
        status=status_code,
    )
    set_refresh_cookie(response, str(refresh))
    return response


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    @extend_schema(
        request=RegisterSerializer,
        responses={201: AuthResponse},
        description="Create a customer account; sets the refresh and csrftoken cookies.",
    )
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        get_token(request)  # issue the readable csrftoken cookie
        return _auth_response(user, status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle, LoginEmailRateThrottle]
    throttle_scope = "auth"

    @extend_schema(
        request=LoginSerializer,
        responses={200: AuthResponse, 401: DetailResponse},
        description="Obtain an access token; sets the refresh and csrftoken cookies.",
    )
    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        get_token(request)
        return _auth_response(serializer.validated_data["user"], status.HTTP_200_OK)


class RefreshView(CookieCsrfRequiredMixin, APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=None,
        responses={200: AccessResponse, 401: DetailResponse, 403: DetailResponse},
        description=(
            "Rotate the refresh cookie into a new access token. Requires the "
            "X-CSRFToken header; a JSON body token is not accepted."
        ),
    )
    def post(self, request):
        raw = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if not raw:
            raise AuthenticationFailed("Refresh token is missing.")
        try:
            # With the blacklist app installed, construction also rejects reused tokens.
            token = RefreshToken(raw)
        except TokenError as exc:
            raise self._rejection(raw, exc) from exc

        token.blacklist()
        token.set_jti()
        token.set_exp()
        token.set_iat()
        track_refresh_token(token)
        get_token(request)
        response = Response({"access": str(token.access_token)})
        set_refresh_cookie(response, str(token))
        return response

    @staticmethod
    def _rejection(raw, exc):
        """Map a rejected refresh token to 401, revoking the family on reuse (A3).

        The jti is read from an unverified decode only to look up the server-side
        blacklist record; revocation targets the recorded owner, never the claim.
        """
        jti = None
        try:
            jti = RefreshToken(raw, verify=False).payload.get(api_settings.JTI_CLAIM)
        except TokenError:
            pass
        outstanding = OutstandingToken.objects.filter(jti=jti).first() if jti else None
        if outstanding and BlacklistedToken.objects.filter(token=outstanding).exists():
            revoke_user_refresh_tokens(outstanding.user_id)
            return AuthenticationFailed("Refresh token has been revoked.")
        return AuthenticationFailed("Invalid or expired refresh token.")


class LogoutView(CookieCsrfRequiredMixin, APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=None,
        responses={204: OpenApiResponse(description="Refresh token blacklisted and cookie cleared.")},
    )
    def post(self, request):
        raw = request.COOKIES.get(settings.REFRESH_COOKIE_NAME)
        if raw:
            try:
                RefreshToken(raw).blacklist()
            except TokenError:
                pass  # already blacklisted or expired; still clear the cookie
        response = Response(status=status.HTTP_204_NO_CONTENT)
        clear_refresh_cookie(response)
        return response


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses={200: UserSerializer})
    def get(self, request):
        return Response(UserSerializer(request.user).data)


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=ProfileUpdateSerializer,
        responses={200: UserSerializer},
        description="Update full_name/phone_number. Email and role are immutable.",
    )
    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            instance=request.user, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    @extend_schema(
        request=ChangePasswordSerializer,
        responses={200: DetailResponse},
        description="Change password; blacklists all refresh tokens and clears the cookie.",
    )
    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save()
        revoke_user_refresh_tokens(user.pk)
        response = Response({"detail": "Password updated."})
        clear_refresh_cookie(response)
        return response