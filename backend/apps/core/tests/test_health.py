import pytest
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


def test_health_reports_ok_when_database_answers():
    response = APIClient().get("/api/v1/health/")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "db": "ok"}


def test_health_reports_degraded_when_database_is_unavailable(monkeypatch):
    monkeypatch.setattr("apps.core.views._database_ready", lambda: False)

    response = APIClient().get("/api/v1/health/")

    assert response.status_code == 503
    assert response.json() == {"status": "degraded", "db": "unavailable"}


def test_health_rejects_non_get_methods():
    response = APIClient().post("/api/v1/health/", {})

    assert response.status_code == 405
    assert response.json()["code"] == "method_not_allowed"
