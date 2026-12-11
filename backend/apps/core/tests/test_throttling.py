"""Rate-limit enforcement for every configured throttle scope."""

import pytest
from django.core.cache import cache
from rest_framework.settings import api_settings
from rest_framework.throttling import SimpleRateThrottle

from apps.inventory.models import Stock

pytestmark = pytest.mark.django_db

LOGIN_URL = "/api/v1/auth/login/"
CART_ITEMS_URL = "/api/v1/cart/items/"
ORDERS_URL = "/api/v1/orders/"
ADMIN_STOCK_URL = "/api/v1/admin/stock/"
BOOKS_URL = "/api/v1/books/"
PASSWORD = "Str0ng-Passphrase-2026"
WRONG_PASSWORD = "Wrong-Passphrase-000"

CHECKOUT_PAYLOAD = {
    "customer_name": "Customer One",
    "customer_email": "customer@example.com",
    "customer_phone": "9876543210",
    "shipping_address": "12 Main Street",
    "payment_method": "COD",
}


def set_rates(monkeypatch, **overrides):
    rates = dict(api_settings.DEFAULT_THROTTLE_RATES)
    rates.update(overrides)
    monkeypatch.setattr(SimpleRateThrottle, "THROTTLE_RATES", rates)


def login(client, email, password=WRONG_PASSWORD):
    return client.post(LOGIN_URL, {"email": email, "password": password}, format="json")


@pytest.fixture
def deep_stock(db, book):
    stock, _ = Stock.objects.update_or_create(book=book, defaults={"quantity": 1000})
    return stock


def test_configured_rates_match_the_api_contract():
    rates = api_settings.DEFAULT_THROTTLE_RATES

    assert rates["auth"] == "10/min"
    assert rates["login_email"] == "10/min"
    assert rates["cart"] == "60/min"
    assert rates["order"] == "60/min"
    assert rates["admin_write"] == "120/min"
    assert rates["anon"] == "100/min"


def test_login_is_throttled_per_ip(monkeypatch, api_client):
    set_rates(monkeypatch, login_email="1000/min")

    for attempt in range(10):
        assert login(api_client, f"ip{attempt}@example.com").status_code == 401

    assert login(api_client, "ip10@example.com").status_code == 429


def test_login_is_throttled_per_normalized_email(monkeypatch, api_client, user):
    set_rates(monkeypatch, auth="1000/min")
    variants = [user.email, user.email.upper(), f"  {user.email}  "]

    for attempt in range(10):
        assert login(api_client, variants[attempt % len(variants)]).status_code == 401

    assert login(api_client, user.email).status_code == 429
    assert login(api_client, "someone-else@example.com").status_code == 401


def test_login_email_cache_keys_never_contain_the_raw_address(api_client, user):
    login(api_client, user.email)

    assert any(key.startswith(":1:throttle_login_email_") for key in cache._cache)
    assert all(user.email not in key for key in cache._cache)


def test_cart_add_is_throttled_at_sixty_per_minute(auth_client, book, deep_stock):
    payload = {"book_id": book.pk, "quantity": 1}

    for _ in range(60):
        response = auth_client.post(CART_ITEMS_URL, payload, format="json")
        assert response.status_code in (200, 201)

    blocked = auth_client.post(CART_ITEMS_URL, payload, format="json")
    assert blocked.status_code == 429
    assert blocked.data["code"] == "throttled"


def test_order_creation_is_throttled_at_sixty_per_minute(
    auth_client, book, deep_stock
):
    for _ in range(60):
        add = auth_client.post(
            CART_ITEMS_URL, {"book_id": book.pk, "quantity": 1}, format="json"
        )
        assert add.status_code in (200, 201)
        created = auth_client.post(ORDERS_URL, CHECKOUT_PAYLOAD, format="json")
        assert created.status_code == 201

    blocked = auth_client.post(ORDERS_URL, CHECKOUT_PAYLOAD, format="json")
    assert blocked.status_code == 429


def test_order_reads_are_not_throttled_by_the_mutation_scope(auth_client):
    for _ in range(65):
        assert auth_client.get(ORDERS_URL).status_code == 200


def test_admin_writes_are_throttled_at_one_hundred_twenty_per_minute(
    admin_client, book
):
    for quantity in range(120):
        response = admin_client.put(
            f"{ADMIN_STOCK_URL}{book.pk}/", {"quantity": quantity}, format="json"
        )
        assert response.status_code == 200

    blocked = admin_client.put(
        f"{ADMIN_STOCK_URL}{book.pk}/", {"quantity": 500}, format="json"
    )
    assert blocked.status_code == 429


def test_anonymous_requests_are_throttled_at_one_hundred_per_minute(api_client):
    for _ in range(100):
        assert api_client.get(BOOKS_URL).status_code == 200

    assert api_client.get(BOOKS_URL).status_code == 429
