"""Shared pytest fixtures for model and API tests."""

from decimal import Decimal

import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.books.models import Book
from apps.cart.models import Cart
from apps.genres.models import Genre
from apps.inventory.models import Stock
from apps.orders.models import Order, OrderStatus

TEST_PASSWORD = "Str0ng-Passphrase-2026"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture(autouse=True)
def _ensure_order_statuses(request):
    # Transactional tests truncate migration-seeded rows; recreate the catalog.
    marker = request.node.get_closest_marker("django_db")
    if marker and marker.kwargs.get("transaction"):
        for index, (code, name) in enumerate(OrderStatus.Code.choices, start=1):
            OrderStatus.objects.get_or_create(
                code=code, defaults={"name": name, "sort_order": index}
            )
    yield


@pytest.fixture
def api_client():
    # Real CSRF enforcement so cookie-based refresh/logout checks run in tests.
    return APIClient(enforce_csrf_checks=True)


@pytest.fixture
def auth_client(api_client, user):
    api_client.force_authenticate(user=user)
    return api_client


@pytest.fixture
def admin_client(api_client, admin_user):
    api_client.force_authenticate(user=admin_user)
    return api_client


@pytest.fixture
def user(db):
    return User.objects.create_user(
        email="customer@example.com",
        password=TEST_PASSWORD,
        full_name="Customer One",
    )


@pytest.fixture
def admin_user(db):
    return User.objects.create_superuser(
        email="admin@example.com",
        password=TEST_PASSWORD,
        full_name="Admin One",
    )


@pytest.fixture
def genre(db):
    return Genre.objects.create(name="Romance")


@pytest.fixture
def book(db, genre):
    return Book.objects.create(
        title="Pride and Prejudice",
        author="Jane Austen",
        price=Decimal("12.99"),
        genre=genre,
    )


@pytest.fixture
def stock(db, book):
    return Stock.objects.create(book=book, quantity=10)


@pytest.fixture
def media_root(settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    return tmp_path


@pytest.fixture
def cart(db, user):
    return Cart.objects.create(user=user)


@pytest.fixture
def pending_status(db):
    return OrderStatus.objects.get(code=OrderStatus.Code.PENDING)


@pytest.fixture
def order(db, user, pending_status):
    return Order.objects.create(
        order_number="ORD-20261126-000001",
        user=user,
        status=pending_status,
        customer_name="Customer One",
        customer_email="customer@example.com",
        customer_phone="9876543210",
        shipping_address="12 Main Street, Springfield",
        payment_method=Order.PaymentMethod.COD,
    )
