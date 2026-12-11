"""Cart API tests (C1–C5): totals, snapshots, stock, isolation, permissions."""

from decimal import Decimal

import pytest
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.books.models import Book
from apps.cart.models import Cart, CartItem
from apps.inventory.models import Stock

pytestmark = pytest.mark.django_db

CART_URL = "/api/v1/cart/"
ITEMS_URL = "/api/v1/cart/items/"
TEST_PASSWORD = "Str0ng-Passphrase-2026"


def item_url(book_id):
    return f"{ITEMS_URL}{book_id}/"


def create_book(genre, title="Second Book", price=Decimal("5.00"), stock=5, **overrides):
    book = Book.objects.create(
        title=title, author="Another Author", price=price, genre=genre, **overrides
    )
    if stock is not None:
        Stock.objects.create(book=book, quantity=stock)
    return book


def set_book_price(book, price):
    book.price = price
    book.save(update_fields=["price"])


# --- C1 retrieval -----------------------------------------------------------


def test_empty_cart_is_virtual(auth_client):
    response = auth_client.get(CART_URL)

    assert response.status_code == status.HTTP_200_OK
    assert response.data == {
        "id": None,
        "items": [],
        "item_count": 0,
        "total_quantity": 0,
        "subtotal": "0.00",
    }
    assert Cart.objects.count() == 0


def test_cart_body_after_add(auth_client, book, stock):
    response = auth_client.post(
        ITEMS_URL, {"book_id": book.id, "quantity": 2}, format="json"
    )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.data["id"] is not None
    assert response.data["item_count"] == 1
    assert response.data["total_quantity"] == 2
    assert response.data["subtotal"] == "25.98"
    item = response.data["items"][0]
    assert item["book"] == {
        "id": book.id,
        "title": "Pride and Prejudice",
        "author": "Jane Austen",
        "price": "12.99",
        "cover_image": None,
        "genre_name": "Romance",
    }
    assert item["quantity"] == 2
    assert item["unit_price"] == "12.99"
    assert item["line_total"] == "25.98"
    assert item["stock_quantity"] == 10
    assert item["can_increment"] is True

    fetched = auth_client.get(CART_URL)
    assert fetched.data == response.data


def test_add_defaults_to_one_unit(auth_client, book, stock):
    response = auth_client.post(ITEMS_URL, {"book_id": book.id}, format="json")

    assert response.status_code == status.HTTP_201_CREATED
    assert response.data["items"][0]["quantity"] == 1


# --- C2 add / increment -----------------------------------------------------


def test_adding_same_book_increments_without_changing_snapshot(auth_client, book, stock):
    auth_client.post(ITEMS_URL, {"book_id": book.id, "quantity": 1}, format="json")
    set_book_price(book, Decimal("20.00"))

    response = auth_client.post(
        ITEMS_URL, {"book_id": book.id, "quantity": 1}, format="json"
    )

    assert response.status_code == status.HTTP_200_OK
    assert len(response.data["items"]) == 1
    item = response.data["items"][0]
    assert item["quantity"] == 2
    assert item["unit_price"] == "12.99"
    assert item["line_total"] == "25.98"
    assert item["book"]["price"] == "20.00"
    assert CartItem.objects.count() == 1


def test_add_rejects_unknown_and_archived_books(auth_client, book, stock):
    book.is_active = False
    book.save(update_fields=["is_active"])

    archived = auth_client.post(ITEMS_URL, {"book_id": book.id}, format="json")
    unknown = auth_client.post(ITEMS_URL, {"book_id": 999999}, format="json")

    assert archived.status_code == status.HTTP_400_BAD_REQUEST
    assert archived.data["fields"]["book_id"] == ["Book is not available."]
    assert unknown.status_code == status.HTTP_400_BAD_REQUEST
    assert CartItem.objects.count() == 0


def test_stock_limits_on_add(auth_client, genre):
    limited = create_book(genre, title="Limited", stock=3)

    too_many = auth_client.post(
        ITEMS_URL, {"book_id": limited.id, "quantity": 4}, format="json"
    )
    assert too_many.status_code == status.HTTP_409_CONFLICT
    assert too_many.data == {
        "detail": "Only 3 item(s) available.",
        "code": "insufficient_stock",
        "fields": {"quantity": ["Requested 4, available 3."]},
    }

    auth_client.post(ITEMS_URL, {"book_id": limited.id, "quantity": 2}, format="json")
    over_increment = auth_client.post(
        ITEMS_URL, {"book_id": limited.id, "quantity": 2}, format="json"
    )
    assert over_increment.status_code == status.HTTP_409_CONFLICT
    assert over_increment.data["fields"]["quantity"] == ["Requested 4, available 3."]
    assert CartItem.objects.get(book=limited).quantity == 2


def test_book_without_stock_row_reports_zero(auth_client, book):
    response = auth_client.post(ITEMS_URL, {"book_id": book.id}, format="json")

    assert response.status_code == status.HTTP_409_CONFLICT
    assert response.data["detail"] == "Only 0 item(s) available."


def test_line_quantity_cap(auth_client, genre):
    abundant = create_book(genre, title="Abundant", stock=200)

    too_many = auth_client.post(
        ITEMS_URL, {"book_id": abundant.id, "quantity": 100}, format="json"
    )
    assert too_many.status_code == status.HTTP_400_BAD_REQUEST

    auth_client.post(ITEMS_URL, {"book_id": abundant.id, "quantity": 99}, format="json")
    overflow = auth_client.post(
        ITEMS_URL, {"book_id": abundant.id, "quantity": 1}, format="json"
    )
    assert overflow.status_code == status.HTTP_400_BAD_REQUEST
    assert overflow.data["fields"]["quantity"] == ["Maximum 99 per line."]

    cart = auth_client.get(CART_URL)
    assert cart.data["items"][0]["quantity"] == 99
    assert cart.data["items"][0]["can_increment"] is False


# --- C3 update --------------------------------------------------------------


def test_update_quantity_keeps_snapshot(auth_client, book, stock):
    auth_client.post(ITEMS_URL, {"book_id": book.id, "quantity": 1}, format="json")
    set_book_price(book, Decimal("30.00"))

    response = auth_client.patch(item_url(book.id), {"quantity": 3}, format="json")

    assert response.status_code == status.HTTP_200_OK
    item = response.data["items"][0]
    assert item["quantity"] == 3
    assert item["unit_price"] == "12.99"
    assert item["line_total"] == "38.97"
    assert response.data["subtotal"] == "38.97"
    assert response.data["total_quantity"] == 3


def test_update_quantity_bounds_and_stock(auth_client, book, stock):
    auth_client.post(ITEMS_URL, {"book_id": book.id, "quantity": 1}, format="json")

    zero = auth_client.patch(item_url(book.id), {"quantity": 0}, format="json")
    too_many = auth_client.patch(item_url(book.id), {"quantity": 100}, format="json")
    over_stock = auth_client.patch(item_url(book.id), {"quantity": 11}, format="json")

    assert zero.status_code == status.HTTP_400_BAD_REQUEST
    assert too_many.status_code == status.HTTP_400_BAD_REQUEST
    assert over_stock.status_code == status.HTTP_409_CONFLICT
    assert over_stock.data["fields"]["quantity"] == ["Requested 11, available 10."]
    assert CartItem.objects.get(book=book).quantity == 1


def test_update_missing_line_returns_404(auth_client, book):
    response = auth_client.patch(item_url(book.id), {"quantity": 2}, format="json")

    assert response.status_code == status.HTTP_404_NOT_FOUND


# --- C4 / C5 removal --------------------------------------------------------


def test_remove_line_is_idempotent(auth_client, book, stock):
    auth_client.post(ITEMS_URL, {"book_id": book.id}, format="json")

    first = auth_client.delete(item_url(book.id))
    second = auth_client.delete(item_url(book.id))

    assert first.status_code == status.HTTP_200_OK
    assert first.data["items"] == []
    assert second.status_code == status.HTTP_200_OK
    assert second.data["items"] == []
    assert CartItem.objects.count() == 0


def test_clear_cart(auth_client, genre, book, stock):
    other = create_book(genre, title="Other", stock=5)
    auth_client.post(ITEMS_URL, {"book_id": book.id}, format="json")
    auth_client.post(ITEMS_URL, {"book_id": other.id}, format="json")

    response = auth_client.delete(CART_URL)

    assert response.status_code == status.HTTP_200_OK
    assert response.data["items"] == []
    assert response.data["subtotal"] == "0.00"
    assert response.data["id"] is not None
    assert CartItem.objects.count() == 0
    assert auth_client.get(CART_URL).data["items"] == []


# --- totals -----------------------------------------------------------------


def test_totals_use_decimal_arithmetic(auth_client, genre, book, stock):
    dime = create_book(genre, title="Dime Novel", price=Decimal("0.10"), stock=5)
    auth_client.post(ITEMS_URL, {"book_id": book.id, "quantity": 2}, format="json")
    response = auth_client.post(
        ITEMS_URL, {"book_id": dime.id, "quantity": 3}, format="json"
    )

    assert response.data["item_count"] == 2
    assert response.data["total_quantity"] == 5
    assert [item["line_total"] for item in response.data["items"]] == ["25.98", "0.30"]
    assert response.data["subtotal"] == "26.28"


# --- isolation & permissions ------------------------------------------------


def test_unauthenticated_requests_are_rejected(api_client, book):
    responses = [
        api_client.get(CART_URL),
        api_client.post(ITEMS_URL, {"book_id": book.id}, format="json"),
        api_client.patch(item_url(book.id), {"quantity": 1}, format="json"),
        api_client.delete(item_url(book.id)),
        api_client.delete(CART_URL),
    ]

    for response in responses:
        assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_customers_only_see_their_own_cart(auth_client, book, stock):
    auth_client.post(ITEMS_URL, {"book_id": book.id, "quantity": 2}, format="json")
    other_user = User.objects.create_user(
        email="other@example.com", password=TEST_PASSWORD, full_name="Other Customer"
    )
    other_client = APIClient()
    other_client.force_authenticate(user=other_user)

    assert other_client.get(CART_URL).data == {
        "id": None,
        "items": [],
        "item_count": 0,
        "total_quantity": 0,
        "subtotal": "0.00",
    }
    assert other_client.patch(item_url(book.id), {"quantity": 9}, format="json").status_code == (
        status.HTTP_404_NOT_FOUND
    )
    assert other_client.delete(item_url(book.id)).status_code == status.HTTP_200_OK
    assert other_client.delete(CART_URL).status_code == status.HTTP_200_OK

    owner_cart = auth_client.get(CART_URL)
    assert owner_cart.data["items"][0]["quantity"] == 2
    assert Cart.objects.count() == 1
    assert CartItem.objects.count() == 1


def test_admin_can_use_own_cart(admin_client, book, stock):
    response = admin_client.post(ITEMS_URL, {"book_id": book.id}, format="json")

    assert response.status_code == status.HTTP_201_CREATED
    assert Cart.objects.get(user__role=User.Role.ADMIN).user.email == "admin@example.com"
