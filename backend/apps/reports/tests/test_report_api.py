"""Top-selling report tests (R1, D10): paid-only, exclusions, dates, limits."""

import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework import status

from apps.books.models import Book
from apps.orders.models import Order, OrderItem, OrderStatus

pytestmark = pytest.mark.django_db

REPORT_URL = "/api/v1/admin/reports/top-selling/"


def make_book(genre, title, price=Decimal("10.00")):
    return Book.objects.create(title=title, author=f"Author of {title}", price=price, genre=genre)


def make_order(user, code="PENDING", is_paid=True, days_ago=0, **kw):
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
    order = Order.objects.create(**defaults)
    if days_ago:
        Order.objects.filter(pk=order.pk).update(
            created_at=timezone.now() - timedelta(days=days_ago)
        )
        order.refresh_from_db()
    return order


def add_item(order, book, quantity):
    return OrderItem.objects.create(
        order=order,
        book=book,
        book_title=book.title,
        book_author=book.author,
        quantity=quantity,
        unit_price=book.price,
    )


def test_aggregation_paid_only_and_exclusions(admin_client, user, genre):
    a, b, c, d, e, f = (make_book(genre, f"Book {letter}") for letter in "ABCDEF")
    o1 = make_order(user)
    add_item(o1, a, 3)
    o2 = make_order(user, code="SHIPPED")
    add_item(o2, a, 2)
    add_item(o2, b, 4)
    add_item(make_order(user, is_paid=False), c, 10)
    add_item(make_order(user, code="CANCELLED"), d, 8)
    add_item(make_order(user, code="RETURNED"), e, 7)
    add_item(make_order(user, code="REFUND"), f, 6)

    response = admin_client.get(REPORT_URL)

    assert response.status_code == status.HTTP_200_OK
    results = response.data["results"]
    assert [(row["book_id"], row["units_sold"]) for row in results] == [(a.pk, 5), (b.pk, 4)]
    assert set(results[0]) == {"book_id", "book_title", "author", "cover_image", "units_sold"}
    assert results[0]["book_title"] == "Book A"
    assert results[0]["cover_image"] is None


def test_delivered_orders_count(admin_client, user, genre):
    book = make_book(genre, "Delivered Book")
    add_item(make_order(user, code="DELIVERED"), book, 2)

    response = admin_client.get(REPORT_URL)

    assert response.data["results"][0]["units_sold"] == 2


def test_default_dates_last_seven_days(admin_client):
    today = timezone.now().date()
    response = admin_client.get(REPORT_URL)
    assert response.data["start_date"] == (today - timedelta(days=7)).isoformat()
    assert response.data["end_date"] == today.isoformat()


def test_seven_day_window_boundary(admin_client, user, genre):
    book = make_book(genre, "Window Book")
    add_item(make_order(user, days_ago=6), book, 1)
    add_item(make_order(user, days_ago=8), book, 5)

    response = admin_client.get(REPORT_URL)

    assert response.data["results"][0]["units_sold"] == 1


def test_explicit_range_inclusive_end(admin_client, user, genre):
    book = make_book(genre, "Range Book")
    today = timezone.now().date()
    add_item(make_order(user, days_ago=2), book, 3)
    add_item(make_order(user, days_ago=20), book, 9)

    response = admin_client.get(
        REPORT_URL,
        {"start_date": (today - timedelta(days=3)).isoformat(), "end_date": today.isoformat()},
    )

    assert response.data["results"][0]["units_sold"] == 3


def test_default_limit_five(admin_client, user, genre):
    for index in range(6):
        book = make_book(genre, f"Limited {index}")
        add_item(make_order(user), book, index + 1)

    response = admin_client.get(REPORT_URL)

    assert len(response.data["results"]) == 5
    assert [row["units_sold"] for row in response.data["results"]] == [6, 5, 4, 3, 2]


def test_explicit_limit(admin_client, user, genre):
    for index in range(3):
        book = make_book(genre, f"Top {index}")
        add_item(make_order(user), book, index + 1)

    response = admin_client.get(REPORT_URL, {"limit": 2})

    assert len(response.data["results"]) == 2


@pytest.mark.parametrize(
    "params",
    [
        {"limit": 0},
        {"limit": 51},
        {"limit": "abc"},
        {"start_date": "bogus"},
        {"end_date": "2026-13-40"},
        {"start_date": "2026-11-20", "end_date": "2026-11-19"},
        {"start_date": "2024-01-01", "end_date": "2026-01-01"},
    ],
)
def test_invalid_params_400(admin_client, params):
    response = admin_client.get(REPORT_URL, params)
    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["code"] == "invalid"
    assert response.data["fields"]


def test_empty_result(admin_client):
    response = admin_client.get(REPORT_URL)
    assert response.status_code == status.HTTP_200_OK
    assert response.data["results"] == []


def test_archived_book_still_reported(admin_client, user, genre):
    book = make_book(genre, "Archived Seller")
    add_item(make_order(user), book, 2)
    book.is_active = False
    book.save(update_fields=["is_active"])

    response = admin_client.get(REPORT_URL)

    assert response.data["results"][0]["book_title"] == "Archived Seller"


def test_permissions(auth_client, api_client):
    assert auth_client.get(REPORT_URL).status_code == status.HTTP_403_FORBIDDEN
    api_client.force_authenticate(user=None)
    assert api_client.get(REPORT_URL).status_code == status.HTTP_401_UNAUTHORIZED