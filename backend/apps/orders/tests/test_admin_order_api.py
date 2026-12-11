"""Admin order API tests (AO1–AO5): D13 transitions, D11 restock, permissions."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
from unittest import mock

import pytest
from django.db import connections
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.books.models import Book
from apps.inventory.models import Stock
from apps.orders import services
from apps.orders.models import Order, OrderItem, OrderStatus

pytestmark = pytest.mark.django_db

ADMIN_ORDERS_URL = "/api/v1/admin/orders/"
STATUSES_URL = "/api/v1/admin/order-statuses/"

ALL_CODES = [choice for choice, _ in OrderStatus.Code.choices]
VALID_MOVES = {
    "PENDING": {"SHIPPED", "CANCELLED"},
    "SHIPPED": {"DELIVERED", "RETURNED"},
    "DELIVERED": {"RETURNED"},
    "RETURNED": {"REFUND"},
    "CANCELLED": set(),
    "REFUND": set(),
}


def status_url(order_id):
    return f"{ADMIN_ORDERS_URL}{order_id}/status/"


def payment_url(order_id):
    return f"{ADMIN_ORDERS_URL}{order_id}/payment/"


def make_order(user, code="PENDING", is_paid=False, **kw):
    defaults = dict(
        order_number=f"ORD-T-{uuid.uuid4().hex[:12]}",
        user=user,
        status=OrderStatus.objects.get(code=code),
        customer_name="Customer One",
        customer_email="customer@example.com",
        customer_phone="9876543210",
        shipping_address="12 Main Street, Springfield",
        payment_method=Order.PaymentMethod.COD,
        is_paid=is_paid,
    )
    defaults.update(kw)
    return Order.objects.create(**defaults)


def add_item(order, book, quantity=1, unit_price=None):
    return OrderItem.objects.create(
        order=order,
        book=book,
        book_title=book.title,
        book_author=book.author,
        quantity=quantity,
        unit_price=unit_price if unit_price is not None else book.price,
    )


def make_book(genre, title="Second Book", price=Decimal("5.00"), stock=5):
    book = Book.objects.create(title=title, author="Another Author", price=price, genre=genre)
    if stock is not None:
        Stock.objects.create(book=book, quantity=stock)
    return book


# --- AO1 listing, filters, pagination ---------------------------------------


def test_admin_list_shows_all_customers_orders(admin_client, user, admin_user, book):
    o1 = make_order(user)
    add_item(o1, book, quantity=2)
    make_order(admin_user)

    response = admin_client.get(ADMIN_ORDERS_URL)

    assert response.status_code == status.HTTP_200_OK
    assert response.data["count"] == 2
    row = next(r for r in response.data["results"] if r["id"] == o1.pk)
    assert row["subtotal"] == "25.98"
    assert row["item_count"] == 1
    assert row["total_quantity"] == 2
    assert "items" not in row


def test_admin_list_expand_items(admin_client, user, book):
    order = make_order(user)
    add_item(order, book, quantity=1)

    response = admin_client.get(ADMIN_ORDERS_URL, {"expand": "items"})

    row = response.data["results"][0]
    assert row["items"][0]["book_title"] == book.title
    assert row["items"][0]["line_total"] == "12.99"


@pytest.mark.parametrize("value", ["SHIPPED", "shipped", "2"])
def test_admin_list_status_filter(admin_client, user, value):
    make_order(user, code="PENDING")
    wanted = make_order(user, code="SHIPPED")

    response = admin_client.get(ADMIN_ORDERS_URL, {"status": value})

    assert response.data["count"] == 1
    assert response.data["results"][0]["id"] == wanted.pk


def test_admin_list_unknown_status_returns_empty(admin_client, user):
    make_order(user)
    response = admin_client.get(ADMIN_ORDERS_URL, {"status": "BOGUS"})
    assert response.data["count"] == 0


def test_admin_list_is_paid_filter(admin_client, user):
    make_order(user, is_paid=False)
    paid = make_order(user, is_paid=True)

    response = admin_client.get(ADMIN_ORDERS_URL, {"is_paid": "true"})

    assert response.data["count"] == 1
    assert response.data["results"][0]["id"] == paid.pk


@pytest.mark.parametrize(
    "field,value",
    [
        ("order_number", None),
        ("customer_name", "Customer"),
        ("customer_email", "customer@example"),
        ("customer_phone", "98765"),
    ],
)
def test_admin_list_search(admin_client, user, book, field, value):
    order = make_order(user)
    make_order(user, customer_name="Someone Else", customer_email="other@example.com",
               customer_phone="1111111111")
    needle = order.order_number if field == "order_number" else value

    response = admin_client.get(ADMIN_ORDERS_URL, {"search": needle})

    assert response.data["count"] == 1
    assert response.data["results"][0]["id"] == order.pk


def test_admin_list_date_filters_inclusive(admin_client, user):
    today = timezone.now().date()
    inside = make_order(user)
    edge = make_order(user)
    outside = make_order(user)
    Order.objects.filter(pk=edge.pk).update(
        created_at=timezone.now().replace(hour=23, minute=59, second=59)
    )
    Order.objects.filter(pk=outside.pk).update(created_at=timezone.now() - timedelta(days=3))

    response = admin_client.get(
        ADMIN_ORDERS_URL,
        {"date_from": today.isoformat(), "date_to": today.isoformat()},
    )

    ids = {row["id"] for row in response.data["results"]}
    assert ids == {inside.pk, edge.pk}
    assert outside.pk not in ids


def test_admin_list_invalid_date_400(admin_client):
    response = admin_client.get(ADMIN_ORDERS_URL, {"date_from": "not-a-date"})
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "date_from" in response.data["fields"]


def test_admin_list_pagination(admin_client, user):
    for _ in range(3):
        make_order(user)
    response = admin_client.get(ADMIN_ORDERS_URL, {"page_size": 1})
    assert response.data["count"] == 3
    assert len(response.data["results"]) == 1


def test_customer_and_anon_forbidden_from_admin_list(auth_client, api_client):
    assert auth_client.get(ADMIN_ORDERS_URL).status_code == status.HTTP_403_FORBIDDEN
    api_client.force_authenticate(user=None)
    assert api_client.get(ADMIN_ORDERS_URL).status_code == status.HTTP_401_UNAUTHORIZED


# --- AO2 detail --------------------------------------------------------------


def test_admin_detail_includes_audit_fields(admin_client, user, book):
    order = make_order(user)
    add_item(order, book, quantity=1)

    response = admin_client.get(f"{ADMIN_ORDERS_URL}{order.pk}/")

    assert response.status_code == status.HTTP_200_OK
    assert response.data["customer_email"] == "customer@example.com"
    assert response.data["paid_at"] is None
    assert response.data["restocked_at"] is None
    assert response.data["items"][0]["book_title"] == book.title


def test_admin_detail_unknown_404(admin_client):
    assert admin_client.get(f"{ADMIN_ORDERS_URL}999999/").status_code == status.HTTP_404_NOT_FOUND


def test_customer_and_anon_forbidden_from_admin_detail(admin_client, auth_client, api_client, user):
    order = make_order(user)
    url = f"{ADMIN_ORDERS_URL}{order.pk}/"
    assert auth_client.get(url).status_code == status.HTTP_403_FORBIDDEN
    api_client.force_authenticate(user=None)
    assert api_client.get(url).status_code == status.HTTP_401_UNAUTHORIZED


# --- AO3 transitions (D13) ----------------------------------------------------


@pytest.mark.parametrize(
    "source,target",
    [(src, dst) for src, dsts in VALID_MOVES.items() for dst in sorted(dsts)],
)
def test_valid_transitions(admin_client, user, source, target):
    order = make_order(user, code=source)

    response = admin_client.patch(status_url(order.pk), {"status": target}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert response.data["status"]["code"] == target
    order.refresh_from_db()
    assert order.status.code == target


@pytest.mark.parametrize(
    "source,target",
    [
        (src, dst)
        for src in ALL_CODES
        for dst in ALL_CODES
        if dst not in VALID_MOVES[src]
    ],
)
def test_invalid_transitions_409_with_allowed(admin_client, user, source, target):
    order = make_order(user, code=source)

    response = admin_client.patch(status_url(order.pk), {"status": target}, format="json")

    assert response.status_code == status.HTTP_409_CONFLICT
    assert response.data["code"] == "invalid_status_transition"
    assert response.data["fields"]["allowed"] == sorted(VALID_MOVES[source])
    order.refresh_from_db()
    assert order.status.code == source


def test_terminal_states_allow_nothing(admin_client, user):
    for code in ("CANCELLED", "REFUND"):
        order = make_order(user, code=code)
        for target in ALL_CODES:
            response = admin_client.patch(status_url(order.pk), {"status": target}, format="json")
            assert response.status_code == status.HTTP_409_CONFLICT
            assert response.data["fields"]["allowed"] == []


def test_status_accepts_numeric_id_and_lowercase(admin_client, user):
    order = make_order(user)
    shipped = OrderStatus.objects.get(code="SHIPPED")
    response = admin_client.patch(status_url(order.pk), {"status": str(shipped.pk)}, format="json")
    assert response.status_code == status.HTTP_200_OK
    assert response.data["status"]["code"] == "SHIPPED"


@pytest.mark.parametrize("body", [{}, {"status": "BOGUS"}, {"status": ""}])
def test_status_bad_payload_400(admin_client, user, body):
    order = make_order(user)
    response = admin_client.patch(status_url(order.pk), body, format="json")
    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_status_unknown_order_404(admin_client):
    response = admin_client.patch(status_url(999999), {"status": "SHIPPED"}, format="json")
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_customer_and_anon_cannot_change_status(auth_client, api_client, user):
    order = make_order(user)
    assert (
        auth_client.patch(status_url(order.pk), {"status": "SHIPPED"}, format="json").status_code
        == status.HTTP_403_FORBIDDEN
    )
    api_client.force_authenticate(user=None)
    assert (
        api_client.patch(status_url(order.pk), {"status": "SHIPPED"}, format="json").status_code
        == status.HTTP_401_UNAUTHORIZED
    )
    order.refresh_from_db()
    assert order.status.code == "PENDING"


def test_status_change_is_audited(
    admin_client, admin_user, user, caplog, django_capture_on_commit_callbacks
):
    order = make_order(user)
    with caplog.at_level("INFO", logger="apps.audit"):
        with django_capture_on_commit_callbacks(execute=True):
            admin_client.patch(status_url(order.pk), {"status": "SHIPPED"}, format="json")
    assert (
        f"admin_action actor={admin_user.pk} action=order.status_change "
        f"target=order:{order.pk} outcome=success "
        "from_status=PENDING to_status=SHIPPED"
    ) in [record.getMessage() for record in caplog.records if record.name == "apps.audit"]


# --- D11 restocking -----------------------------------------------------------


def test_cancel_restores_stock_once(admin_client, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=3)

    response = admin_client.patch(status_url(order.pk), {"status": "CANCELLED"}, format="json")

    assert response.status_code == status.HTTP_200_OK
    stock.refresh_from_db()
    assert stock.quantity == 13
    order.refresh_from_db()
    assert order.restocked_at is not None
    assert response.data["restocked_at"] is not None


def test_return_restores_but_refund_does_not_double_restore(admin_client, user, book, stock):
    order = make_order(user, code="SHIPPED")
    add_item(order, book, quantity=2)

    admin_client.patch(status_url(order.pk), {"status": "RETURNED"}, format="json")
    stock.refresh_from_db()
    assert stock.quantity == 12
    order.refresh_from_db()
    first_restocked_at = order.restocked_at

    response = admin_client.patch(status_url(order.pk), {"status": "REFUND"}, format="json")

    assert response.status_code == status.HTTP_200_OK
    stock.refresh_from_db()
    assert stock.quantity == 12
    order.refresh_from_db()
    assert order.restocked_at == first_restocked_at


def test_shipped_and_delivered_do_not_restock(admin_client, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)

    admin_client.patch(status_url(order.pk), {"status": "SHIPPED"}, format="json")
    admin_client.patch(status_url(order.pk), {"status": "DELIVERED"}, format="json")

    stock.refresh_from_db()
    assert stock.quantity == 10
    order.refresh_from_db()
    assert order.restocked_at is None


def test_restock_multiple_books(admin_client, user, book, stock, genre):
    other = make_book(genre, stock=4)
    order = make_order(user)
    add_item(order, book, quantity=2)
    add_item(order, other, quantity=3)

    admin_client.patch(status_url(order.pk), {"status": "CANCELLED"}, format="json")

    stock.refresh_from_db()
    assert stock.quantity == 12
    assert Stock.objects.get(book=other).quantity == 7


def test_restock_creates_missing_stock_row_on_cancel(admin_client, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)
    stock.delete()

    response = admin_client.patch(status_url(order.pk), {"status": "CANCELLED"}, format="json")

    assert response.status_code == status.HTTP_200_OK
    restored = Stock.objects.get(book=book)
    assert restored.quantity == 2
    order.refresh_from_db()
    assert order.restocked_at is not None


def test_restock_creates_missing_stock_row_on_return(admin_client, user, book, stock):
    order = make_order(user, code="SHIPPED")
    add_item(order, book, quantity=3)
    stock.delete()

    response = admin_client.patch(status_url(order.pk), {"status": "RETURNED"}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert Stock.objects.get(book=book).quantity == 3


def test_restock_mixed_missing_and_existing_rows(admin_client, user, book, stock, genre):
    other = make_book(genre, stock=None)
    order = make_order(user)
    add_item(order, book, quantity=2)
    add_item(order, other, quantity=4)

    admin_client.patch(status_url(order.pk), {"status": "CANCELLED"}, format="json")

    stock.refresh_from_db()
    assert stock.quantity == 12
    assert Stock.objects.get(book=other).quantity == 4


def test_restock_missing_row_repeated_attempts(admin_client, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)
    stock.delete()

    assert services.restock_order(order) is True
    assert services.restock_order(order) is False

    assert Stock.objects.filter(book=book).count() == 1
    assert Stock.objects.get(book=book).quantity == 2


def test_restock_missing_row_rollback(admin_client, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)
    stock.delete()

    with mock.patch.object(services.Stock, "save", side_effect=RuntimeError("boom")):
        response = admin_client.patch(
            status_url(order.pk), {"status": "CANCELLED"}, format="json"
        )

    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    assert response.data["code"] == "server_error"
    assert not Stock.objects.filter(book=book).exists()
    order.refresh_from_db()
    assert order.status.code == "PENDING"
    assert order.restocked_at is None


@pytest.mark.django_db(transaction=True)
def test_concurrent_restock_with_missing_row(user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)
    stock.delete()

    def attempt(_):
        try:
            return services.restock_order(order)
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = sorted(pool.map(attempt, range(2)))

    assert outcomes == [False, True]
    assert Stock.objects.filter(book=book).count() == 1
    assert Stock.objects.get(book=book).quantity == 2


def test_restock_service_is_exactly_once(user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)

    assert services.restock_order(order) is True
    assert services.restock_order(order) is False

    stock.refresh_from_db()
    assert stock.quantity == 12


def test_repeated_status_request_does_not_restock_again(admin_client, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)

    first = admin_client.patch(status_url(order.pk), {"status": "CANCELLED"}, format="json")
    second = admin_client.patch(status_url(order.pk), {"status": "CANCELLED"}, format="json")

    assert first.status_code == status.HTTP_200_OK
    assert second.status_code == status.HTTP_409_CONFLICT
    stock.refresh_from_db()
    assert stock.quantity == 12


def test_restock_failure_rolls_back_status(admin_client, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)

    with mock.patch.object(services.Stock, "save", side_effect=RuntimeError("boom")):
        response = admin_client.patch(
            status_url(order.pk), {"status": "CANCELLED"}, format="json"
        )

    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    assert response.data["code"] == "server_error"
    order.refresh_from_db()
    assert order.status.code == "PENDING"
    assert order.restocked_at is None
    stock.refresh_from_db()
    assert stock.quantity == 10


@pytest.mark.django_db(transaction=True)
def test_concurrent_cancel_restocks_exactly_once(admin_user, user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)

    def attempt(_):
        client = APIClient()
        client.force_authenticate(user=admin_user)
        try:
            return client.patch(
                status_url(order.pk), {"status": "CANCELLED"}, format="json"
            ).status_code
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = sorted(pool.map(attempt, range(2)))

    assert outcomes == [200, 409]
    stock.refresh_from_db()
    assert stock.quantity == 12
    order.refresh_from_db()
    assert order.status.code == "CANCELLED"
    assert order.restocked_at is not None


@pytest.mark.django_db(transaction=True)
def test_concurrent_restock_service_calls(user, book, stock):
    order = make_order(user)
    add_item(order, book, quantity=2)

    def attempt(_):
        try:
            return services.restock_order(order)
        finally:
            connections.close_all()

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = sorted(pool.map(attempt, range(2)))

    assert outcomes == [False, True]
    stock.refresh_from_db()
    assert stock.quantity == 12


# --- AO4 payment --------------------------------------------------------------


def test_payment_mark_paid_sets_paid_at(admin_client, user):
    order = make_order(user)

    response = admin_client.patch(payment_url(order.pk), {"is_paid": True}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert response.data["is_paid"] is True
    assert response.data["paid_at"] is not None
    order.refresh_from_db()
    first_paid_at = order.paid_at

    again = admin_client.patch(payment_url(order.pk), {"is_paid": True}, format="json")
    assert again.status_code == status.HTTP_200_OK
    order.refresh_from_db()
    assert order.paid_at == first_paid_at


def test_payment_mark_unpaid_clears_paid_at(admin_client, user):
    order = make_order(user, is_paid=True, paid_at=timezone.now())

    response = admin_client.patch(payment_url(order.pk), {"is_paid": False}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert response.data["is_paid"] is False
    assert response.data["paid_at"] is None


@pytest.mark.parametrize("body", [{}, {"is_paid": "maybe"}, {"is_paid": None}])
def test_payment_bad_payload_400(admin_client, user, body):
    order = make_order(user)
    response = admin_client.patch(payment_url(order.pk), body, format="json")
    assert response.status_code == status.HTTP_400_BAD_REQUEST


def test_customer_and_anon_cannot_change_payment(auth_client, api_client, user):
    order = make_order(user)
    assert (
        auth_client.patch(payment_url(order.pk), {"is_paid": True}, format="json").status_code
        == status.HTTP_403_FORBIDDEN
    )
    api_client.force_authenticate(user=None)
    assert (
        api_client.patch(payment_url(order.pk), {"is_paid": True}, format="json").status_code
        == status.HTTP_401_UNAUTHORIZED
    )
    order.refresh_from_db()
    assert order.is_paid is False


def test_payment_unknown_order_404(admin_client):
    response = admin_client.patch(payment_url(999999), {"is_paid": True}, format="json")
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_payment_change_is_audited(
    admin_client, admin_user, user, caplog, django_capture_on_commit_callbacks
):
    order = make_order(user)
    with caplog.at_level("INFO", logger="apps.audit"):
        with django_capture_on_commit_callbacks(execute=True):
            admin_client.patch(payment_url(order.pk), {"is_paid": True}, format="json")
    assert (
        f"admin_action actor={admin_user.pk} action=order.payment_update "
        f"target=order:{order.pk} outcome=success is_paid=True"
    ) in [record.getMessage() for record in caplog.records if record.name == "apps.audit"]


# --- AO5 status catalog ---------------------------------------------------------


def test_status_catalog(admin_client):
    response = admin_client.get(STATUSES_URL)

    assert response.status_code == status.HTTP_200_OK
    assert len(response.data) == 6
    assert [row["code"] for row in response.data] == ALL_CODES
    assert set(response.data[0]) == {"id", "name", "code", "sort_order"}


def test_status_catalog_permissions(auth_client, api_client):
    assert auth_client.get(STATUSES_URL).status_code == status.HTTP_403_FORBIDDEN
    api_client.force_authenticate(user=None)
    assert api_client.get(STATUSES_URL).status_code == status.HTTP_401_UNAUTHORIZED