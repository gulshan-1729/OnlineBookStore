"""Uniform API error envelope: { detail, code, fields? }."""

import logging

from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import APIException, NotFound
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)


class Conflict(APIException):
    """Business-rule conflict (409), e.g. deleting a genre that books use (D5)."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "Conflict."
    default_code = "conflict"


def api_exception_handler(exc, context):
    if isinstance(exc, Http404):
        # Generic body keeps the envelope code stable and hides model names.
        exc = NotFound()
    response = drf_exception_handler(exc, context)
    if response is None:
        # Unhandled exceptions become a generic 500 envelope; details stay server-side.
        logger.error(
            "Unhandled API exception: %s", exc.__class__.__name__, exc_info=exc
        )
        return Response(
            {"detail": "An internal server error occurred.", "code": "server_error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    data = response.data
    fields = None
    if isinstance(data, dict) and "detail" not in data:
        fields = data
        detail = "Validation error."
    elif isinstance(data, dict):
        detail = str(data.get("detail"))
    else:
        detail = str(data)

    payload = {"detail": detail, "code": getattr(exc, "default_code", "error")}
    if fields is not None:
        payload["fields"] = fields
    response.data = payload
    return response
