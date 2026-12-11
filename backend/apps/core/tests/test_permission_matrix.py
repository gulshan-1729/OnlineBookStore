"""Permission matrix and IDOR checks across every existing protected endpoint."""

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.cart.models import CartItem
from apps.orders.models import Order

pytestmark = pytest.mark.django_db

PASSWORD = "Str0ng-Passphrase-2026"

ME_URL = "/api/v1/auth/me/"
PROFILE_URL = "/api/v1/auth/profile/"
CHANGE_PASSWORD_URL = "/api/v1/auth/change-password/"
CART_URL = "/api/v1/cart/"
CART_ITEMS_URL = "/api/v1/cart/items/"
ORDERS_URL = "/api/v1/orders/"
ADMIN_BOOKS_URL = "/api/v1/admin/books/"
ADMIN_GENRES_URL = "/api/v1/admin/genres/"
ADMIN_STOCK_URL = "/api/v1/admin/stock/"
ADMIN_ORDERS_URL = "/api/v1/admin/orders/"
ADMIN_REPORTS_URL = "/api/v1/admin/reports/top-selling/"
ADMIN_STATUSES_URL = "/api/v1/admin/order-statuses/"
ADMIN_DASHBOARD_URL = "/api/v1/admin/dashboard/"


def client_for(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def other_user(db):
    return User.objects.create_user(
        email="other@example.com", password=PASSWORD, full_name="Other Customer"
    )


def make_order(user, order_number, status):
    return Order.objects.create(
        order_number=order_number,
        user=user,
        status=status,
        customer_name="Customer",
        customer_email=user.email,
        customer_phone="9876543210",
        shipping_address="12 Main Street",
        payment_method=Order.PaymentMethod.COD,
    )


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", ME_URL),
        ("patch", PROFILE_URL),
        ("post", CHANGE_PASSWORD_URL),
        ("get", CART_URL),
        ("post", CART_ITEMS_URL),
        ("get", ORDERS_URL),
        ("post", ORDERS_URL),
        ("get", ADMIN_STOCK_URL),
        ("get", ADMIN_ORDERS_URL),
        ("get", ADMIN_REPORTS_URL),
        ("get", ADMIN_STATUSES_URL),
        ("get", ADMIN_DASHBOARD_URL),
    ],
)
def test_anonymous_gets_401_on_protected_endpoints(api_client, method, path):
    response = getattr(api_client, method)(path)

    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    assert response.data["code"] == "not_authenticated"


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("post", ADMIN_BOOKS_URL),
        ("post", ADMIN_GENRES_URL),
        ("get", ADMIN_STOCK_URL),
        ("put", ADMIN_STOCK_URL + "1/"),
        ("get", ADMIN_ORDERS_URL),
        ("patch", ADMIN_ORDERS_URL + "1/status/"),
        ("patch", ADMIN_ORDERS_URL + "1/payment/"),
        ("get", ADMIN_REPORTS_URL),
        ("get", ADMIN_STATUSES_URL),
        ("get", ADMIN_DASHBOARD_URL),
    ],
)
def test_customer_gets_403_on_admin_endpoints(auth_client, method, path):
    response = getattr(auth_client, method)(path, {}, format="json")

    assert response.status_code == status.HTTP_403_FORBIDDEN
    assert response.data["code"] == "permission_denied"


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", "/api/v1/books/"),
        ("get", "/api/v1/genres/"),
    ],
)
def test_public_catalog_is_open_to_anonymous(api_client, method, path):
    assert getattr(api_client, method)(path).status_code == status.HTTP_200_OK


def test_public_book_detail_is_open_to_anonymous(api_client, book):
    assert api_client.get(f"/api/v1/books/{book.pk}/").status_code == 200


def test_admin_can_use_admin_collection_endpoints(admin_client):
    assert admin_client.get(ADMIN_STOCK_URL).status_code == status.HTTP_200_OK
    assert admin_client.get(ADMIN_ORDERS_URL).status_code == status.HTTP_200_OK
    assert admin_client.get(ADMIN_REPORTS_URL).status_code == status.HTTP_200_OK
    assert admin_client.get(ADMIN_STATUSES_URL).status_code == status.HTTP_200_OK
    assert admin_client.get(ADMIN_DASHBOARD_URL).status_code == status.HTTP_200_OK


def test_admin_can_create_genre(admin_client):
    response = admin_client.post(ADMIN_GENRES_URL, {"name": "Science Fiction"}, format="json")

    assert response.status_code == status.HTTP_201_CREATED


def test_admin_can_create_and_update_book(admin_client, genre, book):
    created = admin_client.post(
        ADMIN_BOOKS_URL,
        {"title": "Dune", "author": "Frank Herbert", "price": "9.99", "genre": genre.pk},
        format="multipart",
    )
    assert created.status_code == status.HTTP_201_CREATED

    updated = admin_client.put(
        f"{ADMIN_BOOKS_URL}{book.pk}/",
        {"title": "Pride", "author": "Jane Austen", "price": "12.99", "genre": genre.pk},
        format="multipart",
    )
    assert updated.status_code == status.HTTP_200_OK


def test_admin_can_set_stock(admin_client, book):
    response = admin_client.put(
        f"{ADMIN_STOCK_URL}{book.pk}/", {"quantity": 7}, format="json"
    )

    assert response.status_code == status.HTTP_200_OK
    assert response.data["quantity"] == 7


def test_admin_can_transition_status_and_payment(admin_client, order):
    transition = admin_client.patch(
        f"{ADMIN_ORDERS_URL}{order.pk}/status/", {"status": "SHIPPED"}, format="json"
    )
    assert transition.status_code == status.HTTP_200_OK
    assert transition.data["status"]["code"] == "SHIPPED"

    payment = admin_client.patch(
        f"{ADMIN_ORDERS_URL}{order.pk}/payment/", {"is_paid": True}, format="json"
    )
    assert payment.status_code == status.HTTP_200_OK
    assert payment.data["is_paid"] is True


def test_me_put_returns_405(auth_client):
    response = auth_client.put(ME_URL, {}, format="json")

    assert response.status_code == status.HTTP_405_METHOD_NOT_ALLOWED
    assert response.data["code"] == "method_not_allowed"


def test_public_collection_writes_return_405(api_client):
    assert api_client.put("/api/v1/books/", {}).status_code == 405
    assert api_client.put("/api/v1/genres/", {}).status_code == 405


def test_admin_genre_collection_read_returns_405(admin_client):
    assert admin_client.get(ADMIN_GENRES_URL).status_code == 405


def test_order_detail_writes_return_405(auth_client, order):
    assert auth_client.put(f"{ORDERS_URL}{order.pk}/", {}).status_code == 405
    assert auth_client.patch(f"{ORDERS_URL}{order.pk}/", {}).status_code == 405


def test_stock_patch_returns_405(admin_client, book):
    response = admin_client.patch(
        f"{ADMIN_STOCK_URL}{book.pk}/", {"quantity": 3}, format="json"
    )

    assert response.status_code == status.HTTP_405_METHOD_NOT_ALLOWED


def test_order_list_and_detail_are_scoped_to_owner(auth_client, user, other_user, pending_status):
    own = make_order(user, "ORD-P10-0001", pending_status)
    other = make_order(other_user, "ORD-P10-0002", pending_status)
    other_client = client_for(other_user)

    assert auth_client.get(ORDERS_URL).data["count"] == 1
    assert other_client.get(ORDERS_URL).data["count"] == 1
    assert auth_client.get(f"{ORDERS_URL}{own.pk}/").status_code == 200
    assert auth_client.get(f"{ORDERS_URL}{other.pk}/").status_code == 404
    assert other_client.get(f"{ORDERS_URL}{own.pk}/").status_code == 404


def test_admin_can_read_any_customer_order(admin_client, user, pending_status):
    customer_order = make_order(user, "ORD-P10-0003", pending_status)

    response = admin_client.get(f"{ORDERS_URL}{customer_order.pk}/")

    assert response.status_code == status.HTTP_200_OK


def test_cart_lines_are_scoped_to_owner(auth_client, user, other_user, book, stock):
    add = auth_client.post(
        CART_ITEMS_URL, {"book_id": book.pk, "quantity": 2}, format="json"
    )
    assert add.status_code == status.HTTP_201_CREATED

    other_client = client_for(other_user)
    assert other_client.get(CART_URL).data["items"] == []
    assert (
        other_client.patch(
            f"{CART_ITEMS_URL}{book.pk}/", {"quantity": 5}, format="json"
        ).status_code
        == 404
    )
    assert other_client.delete(f"{CART_ITEMS_URL}{book.pk}/").status_code == 200

    own_line = CartItem.objects.get(cart__user=user, book=book)
    assert own_line.quantity == 2
