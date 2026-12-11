"""Throttle classes for the per-email login and order-mutation limits (API_PLAN 1.4)."""

import hashlib

from rest_framework.throttling import ScopedRateThrottle, SimpleRateThrottle

SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


class LoginEmailRateThrottle(SimpleRateThrottle):
    """Per-email login limit; the cache key is a SHA-256 digest, never the address."""

    scope = "login_email"

    def get_cache_key(self, request, view):
        email = request.data.get("email") if hasattr(request, "data") else None
        if not isinstance(email, str) or not email.strip():
            return None
        digest = hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()
        return self.cache_format % {"scope": self.scope, "ident": digest}


class OrderMutationRateThrottle(ScopedRateThrottle):
    """Rate-limit order mutations only; order reads stay unthrottled here."""

    def allow_request(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return super().allow_request(request, view)
