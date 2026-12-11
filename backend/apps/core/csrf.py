"""CSRF enforcement for cookie-authenticated DRF views.

DRF APIViews are csrf_exempt, so Django's middleware never checks them.
Views that trust the refresh cookie must opt in with this mixin.
"""

from django.middleware.csrf import CsrfViewMiddleware
from rest_framework import exceptions


class _CsrfCheck(CsrfViewMiddleware):
    def _reject(self, request, reason):
        return reason


class CookieCsrfRequiredMixin:
    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        check = _CsrfCheck(lambda req: None)
        check.process_request(request._request)
        reason = check.process_view(request._request, None, (), {})
        if reason:
            raise exceptions.PermissionDenied(
                detail=f"CSRF verification failed: {reason}", code="csrf_failed"
            )