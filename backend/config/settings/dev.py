"""Local development settings."""

from .base import *  # noqa: F401,F403

DEBUG = True

# Cross-origin dev server (Vite) talks to this API directly when no proxy is used.
CORS_ALLOWED_ORIGINS = env.list(  # noqa: F405
    "CORS_ALLOWED_ORIGINS", default=["http://localhost:5173", "http://127.0.0.1:5173"]
)
CSRF_TRUSTED_ORIGINS = env.list(  # noqa: F405
    "CSRF_TRUSTED_ORIGINS", default=["http://localhost:5173", "http://127.0.0.1:5173"]
)
# Plain HTTP locally; production keeps the base default (True).
REFRESH_COOKIE_SECURE = env.bool("REFRESH_COOKIE_SECURE", default=False)  # noqa: F405
