"""Order API tests (O1–O3): checkout atomicity, snapshots, isolation, payments."""

import re
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from unittest import mock

import pytest
from django.db import connections
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.books.models import Book
from apps.cart.models import Cart, CartItem
from apps.inventory.models import Stock
from apps.orders import services
from apps.orders.models import Order, OrderItem

pytestmark = pytest.mark.django_db

ORDERS_URL = "/api/v1/orders/"
TEST_PASSWORD = "Str0ng-Passphrase-2026"

CHECKOUT_BODY = {
    "customer_name": "Jane Doe",
    "customer_email": "jane@example.com",
    "customer_phone": "9876543210",
    "shipping_address": "12 Main Street, Springfield",
    "payment_method": "COD",
}


def order_url(order_id):
    return f"{ORDERS_URL}{order_id}/"


def add_line(user, book, quantity=1):
    cart, _ = Cart.objects.get_or_create(user=user)
    return CartItem.objects.create(
        cart=cart, book=book, quantity=quantity, unit_price=book.price
    )


def create_book(genre, title="Second Book", price=Decimal("5.00"), stock=5):
    book = Book.objects.create(title=title, author="Another Author", price=price, genre=genre)
    if stock is not None:
        Stock.objects.create(book=book, quantity=stock)
    return book


# --- O1 checkout ------------------------------------------------------------


def test_successful_checkout(auth_client, user, book, stock):
    add_line(user, book, quantity=2)

    response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.status_code == status.HTTP_201_CREATED
    data = response.data
    assert re.fullmatch(r"ORD-\d{8}-\d{6}", data["order_number"])
    assert data["status"] == {"id": 1, "name": "Pending", "code": "PENDING"}
    assert data["is_paid"] is False
    assert data["payment_method"] == "COD"
    assert data["subtotal"] == "25.98"
    assert data["items"] == [
        {
            "book_id": book.id,
            "book_title": "Pride and Prejudice",
            "book_author": "Jane Austen",
            "quantity": 2,
            "unit_price": "12.99",
            "line_total": "25.98",
        }
    ]

    stock.refresh_from_db()
    assert stock.quantity == 8
    assert Cart.objects.count() == 0
    assert auth_client.get("/api/v1/cart/").data["id"] is None

    order = Order.objects.get(pk=data["id"])
    assert order.user_id == user.id
    assert order.paid_at is None
    assert order.restocked_at is None
    assert order.customer_name == "Jane Doe"
    assert order.customer_email == "jane@example.com"


def test_empty_cart_is_rejected(auth_client):
    response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["code"] == "cart_empty"
    assert Order.objects.count() == 0


def test_insufficient_stock_rolls_back(auth_client, user, genre):
    limited = create_book(genre, title="Limited", stock=3)
    add_line(user, limited, quantity=4)

    response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.status_code == status.HTTP_409_CONFLICT
    assert response.data["code"] == "insufficient_stock"
    assert response.data["fields"]["items"] == [
        {"book_id": limited.id, "requested": 4, "available": 3}
    ]
    assert Stock.objects.get(book=limited).quantity == 3
    assert CartItem.objects.count() == 1
    assert Order.objects.count() == 0


def test_missing_stock_row_counts_as_zero(auth_client, user, book):
    add_line(user, book, quantity=1)

    response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.status_code == status.HTTP_409_CONFLICT
    assert response.data["fields"]["items"][0]["available"] == 0


def test_archived_book_is_rejected(auth_client, user, book, stock):
    add_line(user, book, quantity=1)
    book.is_active = False
    book.save(update_fields=["is_active"])

    response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.status_code == status.HTTP_404_NOT_FOUND
    assert response.data["code"] == "book_unavailable"
    assert stock.quantity == 10
    assert CartItem.objects.count() == 1
    assert Order.objects.count() == 0


def test_multiple_items_totals_and_stock(auth_client, user, genre, book, stock):
    dime = create_book(genre, title="Dime Novel", price=Decimal("0.10"), stock=5)
    add_line(user, book, quantity=2)
    add_line(user, dime, quantity=3)

    response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.status_code == status.HTTP_201_CREATED
    assert response.data["subtotal"] == "26.28"
    assert len(response.data["items"]) == 2
    assert [item["line_total"] for item in response.data["items"]] == ["25.98", "0.30"]
    assert Stock.objects.get(book=book).quantity == 8
    assert Stock.objects.get(book=dime).quantity == 2
    assert OrderItem.objects.count() == 2


def test_price_snapshot_survives_catalog_price_change(auth_client, user, book, stock):
    add_line(user, book, quantity=2)
    book.price = Decimal("99.00")
    book.save(update_fields=["price"])

    response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.data["subtotal"] == "25.98"
    assert response.data["items"][0]["unit_price"] == "12.99"
    assert OrderItem.objects.get().unit_price == Decimal("12.99")


def test_failure_mid_transaction_rolls_back_everything(auth_client, user, book, stock):
    add_line(user, book, quantity=2)

    with mock.patch.object(
        services.OrderItem.objects, "bulk_create", side_effect=RuntimeError("boom")
    ):
        response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    assert response.data["code"] == "server_error"
    assert Stock.objects.get(book=book).quantity == 10
    assert CartItem.objects.count() == 1
    assert Order.objects.count() == 0
    assert OrderItem.objects.count() == 0


def test_second_submit_after_success_is_rejected(auth_client, user, book, stock):
    add_line(user, book, quantity=1)
    first = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")
    second = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")

    assert first.status_code == status.HTTP_201_CREATED
    assert second.status_code == status.HTTP_400_BAD_REQUEST
    assert second.data["code"] == "cart_empty"
    assert Order.objects.count() == 1


@pytest.mark.django_db(transaction=True)
def test_concurrent_checkouts_do_not_oversell(genre, book):
    Stock.objects.create(book=book, quantity=1)
    buyers = [
        User.objects.create_user(
            email=f"buyer{i}@example.com", password=TEST_PASSWORD, full_name=f"Buyer {i}"
        )
        for i in range(2)
    ]
    for buyer in buyers:
        add_line(buyer, book, quantity=1)

    def attempt(buyer):
        try:
            order = services.checkout(buyer, CHECKOUT_BODY)
            return ("ok", order.pk)
        except services.InsufficientStock:
            return ("short", None)
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt, buyers))

    outcomes = sorted(result[0] for result in results)
    assert outcomes == ["ok", "short"]
    assert Stock.objects.get(book=book).quantity == 0
    assert Order.objects.count() == 1
    assert OrderItem.objects.count() == 1


# --- payment methods & paid-status protection -------------------------------


@pytest.mark.parametrize("method", ["COD", "ONLINE"])
def test_payment_methods_create_unpaid_orders(auth_client, user, book, stock, method):
    add_line(user, book, quantity=1)

    response = auth_client.post(
        ORDERS_URL, {**CHECKOUT_BODY, "payment_method": method}, format="json"
    )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.data["payment_method"] == method
    assert response.data["is_paid"] is False
    order = Order.objects.get(pk=response.data["id"])
    assert order.paid_at is None


def test_client_cannot_set_paid_or_status(auth_client, user, book, stock):
    add_line(user, book, quantity=1)

    response = auth_client.post(
        ORDERS_URL,
        {**CHECKOUT_BODY, "is_paid": True, "paid_at": "2026-12-01T00:00:00Z", "status": 3},
        format="json",
    )

    assert response.status_code == status.HTTP_201_CREATED
    order = Order.objects.get(pk=response.data["id"])
    assert order.is_paid is False
    assert order.paid_at is None
    assert order.status.code == "PENDING"


def test_no_customer_write_endpoints_on_orders(auth_client, user, book, stock, order):
    responses = [
        auth_client.patch(order_url(order.id), {"is_paid": True}, format="json"),
        auth_client.put(order_url(order.id), CHECKOUT_BODY, format="json"),
        auth_client.delete(order_url(order.id)),
    ]

    for response in responses:
        assert response.status_code == status.HTTP_405_METHOD_NOT_ALLOWED
    order.refresh_from_db()
    assert order.is_paid is False


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("customer_name", "n" * 101),
        ("customer_email", "not-an-email"),
        ("customer_phone", "9" * 21),
        ("shipping_address", "a" * 501),
        ("payment_method", "PAYPAL"),
    ],
)
def test_checkout_validates_fields(auth_client, user, book, stock, field, value):
    add_line(user, book, quantity=1)

    response = auth_client.post(
        ORDERS_URL, {**CHECKOUT_BODY, field: value}, format="json"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert field in response.data["fields"]
    assert Order.objects.count() == 0


def test_checkout_requires_all_fields(auth_client, user, book, stock):
    add_line(user, book, quantity=1)

    response = auth_client.post(ORDERS_URL, {"customer_name": "Jane"}, format="json")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert {"customer_email", "customer_phone", "shipping_address", "payment_method"} <= set(
        response.data["fields"]
    )


# --- O2 history / O3 detail -------------------------------------------------


def test_order_history_newest_first_and_paginated(auth_client, user, book, stock):
    numbers = []
    for _ in range(2):
        add_line(user, book, quantity=1)
        response = auth_client.post(ORDERS_URL, CHECKOUT_BODY, format="json")
        numbers.append(response.data["order_number"])

    history = auth_client.get(ORDERS_URL)

    assert history.status_code == status.HTTP_200_OK
    assert history.data["count"] == 2
    assert [row["order_number"] for row in history.data["results"]] == list(reversed(numbers))
    row = history.data["results"][0]
    assert row["status"]["code"] == "PENDING"
    assert row["item_count"] == 1
    assert row["total_quantity"] == 1
    assert row["subtotal"] == "12.99"
    assert "items" not in row

    capped = auth_client.get(ORDERS_URL, {"page_size": 1})
    assert len(capped.data["results"]) == 1
    assert capped.data["next"] is not None


def test_order_detail_includes_snapshots_and_customer_fields(auth_client, order):
    response = auth_client.get(order_url(order.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["order_number"] == order.order_number
    assert response.data["customer_name"] == "Customer One"
    assert response.data["customer_email"] == "customer@example.com"
    assert response.data["shipping_address"] == "12 Main Street, Springfield"
    assert response.data["items"] == []
    assert response.data["subtotal"] == "0.00"


def test_order_detail_unknown_returns_404(auth_client):
    assert auth_client.get(order_url(999999)).status_code == status.HTTP_404_NOT_FOUND


def test_customer_isolation(auth_client, user, order):
    other = User.objects.create_user(
        email="other@example.com", password=TEST_PASSWORD, full_name="Other Customer"
    )
    other_client = APIClient()
    other_client.force_authenticate(user=other)

    assert other_client.get(ORDERS_URL).data["count"] == 0
    assert other_client.get(order_url(order.id)).status_code == status.HTTP_404_NOT_FOUND
    assert auth_client.get(order_url(order.id)).status_code == status.HTTP_200_OK


def test_admin_can_view_any_order(admin_client, order):
    response = admin_client.get(order_url(order.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["order_number"] == order.order_number


def test_unauthenticated_requests_are_rejected(api_client, order):
    responses = [
        api_client.post(ORDERS_URL, CHECKOUT_BODY, format="json"),
        api_client.get(ORDERS_URL),
        api_client.get(order_url(order.id)),
    ]

    for response in responses:
        assert response.status_code == status.HTTP_401_UNAUTHORIZED
