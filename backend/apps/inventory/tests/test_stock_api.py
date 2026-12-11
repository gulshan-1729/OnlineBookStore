"""Inventory API tests: S1 list, S2 detail, S3 absolute set and IM10 auto-row."""

from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from unittest.mock import patch

import pytest
from django.db import connections
from rest_framework import status
from rest_framework.test import APIClient

from apps.books.models import Book
from apps.inventory.models import Stock
from apps.orders import services

pytestmark = pytest.mark.django_db

LIST_URL = "/api/v1/admin/stock/"
ADMIN_BOOKS_URL = "/api/v1/admin/books/"
CART_ITEMS_URL = "/api/v1/cart/items/"
ORDERS_URL = "/api/v1/orders/"

CHECKOUT_BODY = {
    "customer_name": "Jane Doe",
    "customer_email": "jane@example.com",
    "customer_phone": "9876543210",
    "shipping_address": "12 Main Street, Springfield",
    "payment_method": "COD",
}


def detail_url(book_id):
    return f"{LIST_URL}{book_id}/"


def create_book(genre, title="Untitled", author="Anon", is_active=True):
    return Book.objects.create(
        title=title,
        author=author,
        price=Decimal("9.99"),
        genre=genre,
        is_active=is_active,
    )


def admin_api(admin_user):
    client = APIClient()
    client.force_authenticate(user=admin_user)
    return client


def customer_api(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


# --- S1 list -----------------------------------------------------------------


def test_list_returns_virtual_zero_for_missing_rows(admin_client, book, genre):
    Stock.objects.create(book=book, quantity=10)
    empty = create_book(genre, title="No Stock Book")

    response = admin_client.get(LIST_URL)

    assert response.status_code == status.HTTP_200_OK
    assert response.data["count"] == 2
    rows = {row["book_id"]: row for row in response.data["results"]}
    assert set(rows[book.id]) == {"book_id", "title", "author", "quantity", "updated_at", "exists"}
    assert rows[book.id]["quantity"] == 10
    assert rows[book.id]["exists"] is True
    assert rows[book.id]["updated_at"] is not None
    assert rows[empty.id]["quantity"] == 0
    assert rows[empty.id]["updated_at"] is None
    assert rows[empty.id]["exists"] is False


def test_list_search_matches_title_only(admin_client, genre):
    dune = create_book(genre, title="Dune", author="Frank Herbert")
    create_book(genre, title="Emma", author="Dune Writer")

    response = admin_client.get(LIST_URL, {"search": "dun"})

    assert [row["book_id"] for row in response.data["results"]] == [dune.id]


def test_list_includes_archived_books(admin_client, genre):
    archived = create_book(genre, title="Retired", is_active=False)

    response = admin_client.get(LIST_URL)

    assert [row["book_id"] for row in response.data["results"]] == [archived.id]


def test_list_orders_by_title_then_id(admin_client, genre):
    zeta_one = create_book(genre, title="Zeta")
    alpha = create_book(genre, title="Alpha")
    zeta_two = Book.objects.create(
        title="Zeta",
        author="Other",
        price=Decimal("1.00"),
        genre=genre,
    )

    response = admin_client.get(LIST_URL)

    assert [row["book_id"] for row in response.data["results"]] == [
        alpha.id,
        zeta_one.id,
        zeta_two.id,
    ]


def test_low_stock_is_strictly_less_than(admin_client, genre):
    create_book(genre, title="A0")
    create_book(genre, title="A2")
    create_book(genre, title="A3")
    create_book(genre, title="A5")
    quantities = {"A0": 0, "A2": 2, "A3": 3, "A5": 5}
    for book in Book.objects.all():
        Stock.objects.create(book=book, quantity=quantities[book.title])

    response = admin_client.get(LIST_URL, {"low_stock": 3})

    assert [row["title"] for row in response.data["results"]] == ["A0", "A2"]


def test_low_stock_treats_missing_rows_as_zero(admin_client, book):
    response = admin_client.get(LIST_URL, {"low_stock": 1})

    assert [row["book_id"] for row in response.data["results"]] == [book.id]
    assert response.data["results"][0]["quantity"] == 0


def test_list_pagination_default_and_cap(admin_client, genre):
    for index in range(55):
        create_book(genre, title=f"Book {index:02d}")

    first = admin_client.get(LIST_URL, {"page_size": 100})
    second = admin_client.get(LIST_URL, {"page_size": 100, "page": 2})

    assert first.data["count"] == 55
    assert len(first.data["results"]) == 50
    assert len(second.data["results"]) == 5


@pytest.mark.parametrize("value", ["-1", "abc", "1000001"])
def test_list_rejects_invalid_low_stock(admin_client, book, value):
    response = admin_client.get(LIST_URL, {"low_stock": value})

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "low_stock" in response.data["fields"]


def test_list_requires_authentication(api_client, book):
    response = api_client.get(LIST_URL)

    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_list_denies_customers(auth_client, book):
    response = auth_client.get(LIST_URL)

    assert response.status_code == status.HTTP_403_FORBIDDEN


# --- S2 detail ---------------------------------------------------------------


def test_detail_returns_existing_row(admin_client, book, stock):
    response = admin_client.get(detail_url(book.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data == {
        "book_id": book.id,
        "title": book.title,
        "author": book.author,
        "quantity": 10,
        "updated_at": response.data["updated_at"],
        "exists": True,
    }
    assert response.data["updated_at"] is not None


def test_detail_returns_virtual_zero_for_missing_row(admin_client, book):
    response = admin_client.get(detail_url(book.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["quantity"] == 0
    assert response.data["updated_at"] is None
    assert response.data["exists"] is False


def test_detail_unknown_book_returns_404(admin_client):
    response = admin_client.get(detail_url(999999))

    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_detail_includes_archived_books(admin_client, genre):
    archived = create_book(genre, title="Retired", is_active=False)

    response = admin_client.get(detail_url(archived.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["title"] == "Retired"


def test_detail_requires_authentication(api_client, book):
    response = api_client.get(detail_url(book.id))

    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_detail_denies_customers(auth_client, book):
    response = auth_client.get(detail_url(book.id))

    assert response.status_code == status.HTTP_403_FORBIDDEN


# --- S3 absolute set ---------------------------------------------------------


def test_put_sets_absolute_quantity_on_existing_row(admin_client, book, stock):
    response = admin_client.put(detail_url(book.id), {"quantity": 25}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert response.data["quantity"] == 25
    assert response.data["exists"] is True
    assert response.data["updated_at"] is not None
    stock.refresh_from_db()
    assert stock.quantity == 25


def test_put_creates_missing_row(admin_client, book):
    response = admin_client.put(detail_url(book.id), {"quantity": 5}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert response.data["exists"] is True
    assert Stock.objects.get(book=book).quantity == 5


def test_repeated_absolute_set_is_idempotent(admin_client, book, stock):
    first = admin_client.put(detail_url(book.id), {"quantity": 25}, format="json")
    second = admin_client.put(detail_url(book.id), {"quantity": 25}, format="json")

    assert first.status_code == status.HTTP_200_OK
    assert second.status_code == status.HTTP_200_OK
    assert Stock.objects.get(book=book).quantity == 25


def test_put_zero_makes_book_unpurchasable(admin_user, user, book, stock):
    admin = admin_api(admin_user)
    customer = customer_api(user)
    assert customer.post(CART_ITEMS_URL, {"book_id": book.id, "quantity": 1}).status_code == 201

    response = admin.put(detail_url(book.id), {"quantity": 0}, format="json")

    assert response.status_code == status.HTTP_200_OK
    catalog = customer.get(f"/api/v1/books/{book.id}/")
    assert catalog.data["in_stock"] is False
    assert catalog.data["stock_quantity"] == 0
    rejected = customer.post(CART_ITEMS_URL, {"book_id": book.id, "quantity": 1})
    assert rejected.status_code == status.HTTP_409_CONFLICT
    assert rejected.data["code"] == "insufficient_stock"


@pytest.mark.parametrize("value", [-1, 25.5, 1_000_001, "abc"])
def test_put_rejects_invalid_quantity(admin_client, book, stock, value):
    response = admin_client.put(detail_url(book.id), {"quantity": value}, format="json")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "quantity" in response.data["fields"]
    stock.refresh_from_db()
    assert stock.quantity == 10


def test_put_accepts_maximum_quantity(admin_client, book):
    response = admin_client.put(detail_url(book.id), {"quantity": 1_000_000}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert Stock.objects.get(book=book).quantity == 1_000_000


def test_put_requires_quantity(admin_client, book):
    response = admin_client.put(detail_url(book.id), {}, format="json")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "quantity" in response.data["fields"]


def test_put_unknown_book_returns_404_without_creating_rows(admin_client):
    response = admin_client.put(detail_url(999999), {"quantity": 5}, format="json")

    assert response.status_code == status.HTTP_404_NOT_FOUND
    assert Stock.objects.count() == 0


def test_put_allows_archived_books(admin_client, genre):
    archived = create_book(genre, title="Retired", is_active=False)

    response = admin_client.put(detail_url(archived.id), {"quantity": 3}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert Stock.objects.get(book=archived).quantity == 3


def test_put_rejects_other_methods(admin_client, book):
    for method in ("post", "patch", "delete"):
        response = getattr(admin_client, method)(detail_url(book.id), {"quantity": 5})
        assert response.status_code == status.HTTP_405_METHOD_NOT_ALLOWED


def test_put_requires_authentication(api_client, book, stock):
    response = api_client.put(detail_url(book.id), {"quantity": 5}, format="json")

    assert response.status_code == status.HTTP_401_UNAUTHORIZED
    stock.refresh_from_db()
    assert stock.quantity == 10


def test_put_denies_customers(auth_client, book, stock):
    response = auth_client.put(detail_url(book.id), {"quantity": 5}, format="json")

    assert response.status_code == status.HTTP_403_FORBIDDEN
    stock.refresh_from_db()
    assert stock.quantity == 10


# --- IM10 auto-creation ------------------------------------------------------


def test_book_creation_creates_zero_stock_row(admin_client, genre):
    payload = {"title": "Fresh", "author": "Anon", "price": "9.99", "genre": genre.id}

    response = admin_client.post(ADMIN_BOOKS_URL, payload, format="json")

    assert response.status_code == status.HTTP_201_CREATED
    book = Book.objects.get(pk=response.data["id"])
    assert Stock.objects.get(book=book).quantity == 0


def test_book_creation_rolls_back_when_stock_creation_fails(admin_client, genre):
    payload = {"title": "Fresh", "author": "Anon", "price": "9.99", "genre": genre.id}

    with patch("apps.inventory.models.Stock.objects.create", side_effect=RuntimeError("boom")):
        response = admin_client.post(ADMIN_BOOKS_URL, payload, format="json")

    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    assert response.data["code"] == "server_error"
    assert Book.objects.filter(title="Fresh").count() == 0


# --- concurrency -------------------------------------------------------------


@pytest.mark.django_db(transaction=True)
def test_concurrent_puts_on_missing_row_serialize(admin_user, genre):
    book = create_book(genre, title="Racy")

    def attempt(value):
        client = APIClient()
        client.force_authenticate(user=admin_user)
        try:
            response = client.put(detail_url(book.id), {"quantity": value}, format="json")
            return response.status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        codes = list(pool.map(attempt, [5, 7]))

    assert codes == [status.HTTP_200_OK, status.HTTP_200_OK]
    assert Stock.objects.filter(book=book).count() == 1
    assert Stock.objects.get(book=book).quantity in {5, 7}


@pytest.mark.django_db(transaction=True)
def test_put_racing_checkout_keeps_consistent_stock(admin_user, user, book):
    from apps.cart.services import add_item

    Stock.objects.create(book=book, quantity=5)
    add_item(user, book.id, 1)

    def checkout():
        try:
            services.checkout(user, CHECKOUT_BODY)
            return "ok"
        finally:
            connections.close_all()

    def set_stock():
        client = APIClient()
        client.force_authenticate(user=admin_user)
        try:
            response = client.put(detail_url(book.id), {"quantity": 7}, format="json")
            return response.status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        checkout_result = pool.submit(checkout)
        stock_result = pool.submit(set_stock)
        assert checkout_result.result() == "ok"
        assert stock_result.result() == status.HTTP_200_OK

    assert Stock.objects.get(book=book).quantity in {6, 7}


# --- exit criteria: create -> stock 0 -> reject -> set 5 -> buy -> 4 ---------


def test_new_book_is_purchasable_after_admin_sets_stock(admin_user, user, genre):
    admin = admin_api(admin_user)
    customer = customer_api(user)
    payload = {"title": "Fresh", "author": "Anon", "price": "9.99", "genre": genre.id}

    created = admin.post(ADMIN_BOOKS_URL, payload, format="json")
    assert created.status_code == status.HTTP_201_CREATED
    book_id = created.data["id"]
    assert admin.get(detail_url(book_id)).data["quantity"] == 0

    rejected = customer.post(CART_ITEMS_URL, {"book_id": book_id, "quantity": 1})
    assert rejected.status_code == status.HTTP_409_CONFLICT

    updated = admin.put(detail_url(book_id), {"quantity": 5}, format="json")
    assert updated.status_code == status.HTTP_200_OK

    added = customer.post(CART_ITEMS_URL, {"book_id": book_id, "quantity": 1})
    assert added.status_code == status.HTTP_201_CREATED
    checkout = customer.post(ORDERS_URL, CHECKOUT_BODY, format="json")
    assert checkout.status_code == status.HTTP_201_CREATED
    assert admin.get(detail_url(book_id)).data["quantity"] == 4
