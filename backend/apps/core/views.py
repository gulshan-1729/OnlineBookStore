from django.db import DatabaseError, connection
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

_HealthSerializer = inline_serializer(
    name="Health",
    fields={"status": serializers.CharField(), "db": serializers.CharField()},
)


def _database_ready() -> bool:
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        return False
    return True


@extend_schema(responses={200: _HealthSerializer, 503: _HealthSerializer})
@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health(request):
    """Liveness/readiness probe. No auth, no sensitive detail (API_PLAN.md section 11)."""
    database_ok = _database_ready()
    return Response(
        {"status": "ok" if database_ok else "degraded", "db": "ok" if database_ok else "unavailable"},
        status=200 if database_ok else 503,
    )
