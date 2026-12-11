"""Admin dashboard API tests: KPIs, paid revenue, sales series, orders and alerts."""

import uuid
from datetime import datetime, time, timedelta
from datetime import timezone as dt_timezone
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework import status

from apps.books.models import Book
from apps.genres.models import Genre
from apps.inventory.models import Stock
from apps.orders.models import Order, OrderItem, OrderStatus

pytestmark = pytest.mark.django_db

DASHBOARD_URL = "/api/v1/admin/dashboard/"
DEFAULT_DAY_COUNT = 7
_UNSET = object()


def make_book(genre, title, price=Decimal("10.00"), is_active=True):
    return Book.objects.create(
        title=title,
        author=f"Author of {title}",
        price=price,
        genre=genre,
        is_active=is_active,
    )


def make_order(
    user,
    *,
    code="PENDING",
    is_paid=True,
    paid_at=_UNSET,
    created_at=None,
    customer_name="Customer One",
    **kwargs,
):
    if paid_at is _UNSET:
        paid_at = timezone.now() if is_paid else None
    defaults = {
        "order_number": f"ORD-D-{uuid.uuid4().hex[:12]}",
        "user": user,
        "status": OrderStatus.objects.get(code=code),
        "customer_name": customer_name,
        "customer_email": "customer@example.com",
        "customer_phone": "9876543210",
        "shipping_address": "12 Main Street, Springfield",
        "payment_method": Order.PaymentMethod.COD,
        "is_paid": is_paid,
        "paid_at": paid_at,
    }
    defaults.update(kwargs)
    order = Order.objects.create(**defaults)
    if created_at is not None:
        Order.objects.filter(pk=order.pk).update(created_at=created_at)
        order.refresh_from_db()
    return order


def add_item(order, book, quantity=1, unit_price=None):
    return OrderItem.objects.create(
        order=order,
        book=book,
        book_title=book.title,
        book_author=book.author,
        quantity=quantity,
        unit_price=unit_price if unit_price is not None else book.price,
    )


def utc_at(day, hour=12, minute=0, second=0):
    return datetime.combine(
        day, time(hour, minute, second), tzinfo=dt_timezone.utc
    )


def test_kpis_count_active_books_all_genres_and_all_orders(admin_client, user, genre):
    make_book(genre, "Archived Book", is_active=False)
    make_book(genre, "Active Book")
    Genre.objects.create(name="Empty Genre")
    make_order(user)
    make_order(user, code="CANCELLED")
    make_order(user, is_paid=False)

    response = admin_client.get(DASHBOARD_URL)

    assert response.status_code == status.HTTP_200_OK
    stats = response.data["stats"]
    assert stats["total_books"] == 1
    assert stats["total_genres"] == 2
    assert stats["total_orders"] == 3


def test_paid_revenue_lifetime_eligibility_and_snapshot_prices(admin_client, user, genre):
    archived = make_book(genre, "Archived Seller", price=Decimal("100.00"), is_active=False)
    active = make_book(genre, "Active Seller", price=Decimal("100.00"))

    lifetime = make_order(user, paid_at=timezone.now() - timedelta(days=365))
    add_item(lifetime, archived, quantity=2, unit_price=Decimal("7.50"))
    shipped = make_order(user, code="SHIPPED")
    add_item(shipped, active, quantity=1, unit_price=Decimal("10.00"))

    for code in ("CANCELLED", "RETURNED", "REFUND"):
        excluded = make_order(user, code=code)
        add_item(excluded, active, quantity=5, unit_price=Decimal("50.00"))
    unpaid = make_order(user, is_paid=False)
    add_item(unpaid, active, quantity=5, unit_price=Decimal("50.00"))
    inconsistent = make_order(user, is_paid=True, paid_at=None)
    add_item(inconsistent, active, quantity=5, unit_price=Decimal("50.00"))

    active.price = Decimal("999.00")
    active.save(update_fields=["price"])

    response = admin_client.get(DASHBOARD_URL)

    assert response.data["stats"]["paid_revenue"] == "25.00"


def test_default_sales_series_uses_seven_utc_paid_dates(admin_client, user, genre):
    today = timezone.now().date()
    start = today - timedelta(days=DEFAULT_DAY_COUNT - 1)
    book = make_book(genre, "Series Book")
    second_book = make_book(genre, "Series Book Two")

    latest = make_order(
        user,
        paid_at=utc_at(today, 23, 59, 59),
        created_at=timezone.now() - timedelta(days=30),
    )
    add_item(latest, book, quantity=3, unit_price=Decimal("10.00"))
    add_item(latest, second_book, quantity=1, unit_price=Decimal("5.00"))
    early = make_order(user, paid_at=utc_at(today, 0, 0, 0))
    add_item(early, book, quantity=1, unit_price=Decimal("5.00"))
    first_day = make_order(user, paid_at=utc_at(start))
    add_item(first_day, book, quantity=1, unit_price=Decimal("7.00"))

    outside = make_order(user, paid_at=utc_at(start - timedelta(days=1)))
    add_item(outside, book, quantity=1, unit_price=Decimal("100.00"))
    cancelled = make_order(user, code="CANCELLED", paid_at=utc_at(today))
    add_item(cancelled, book, quantity=1, unit_price=Decimal("50.00"))
    make_order(user, is_paid=False)
    make_order(user, is_paid=True, paid_at=None)

    response = admin_client.get(DASHBOARD_URL)

    assert response.data["start_date"] == start.isoformat()
    assert response.data["end_date"] == today.isoformat()
    points = response.data["sales_overview"]
    assert len(points) == DEFAULT_DAY_COUNT
    assert [point["date"] for point in points] == [
        (start + timedelta(days=offset)).isoformat()
        for offset in range(DEFAULT_DAY_COUNT)
    ]
    assert points[0]["revenue"] == "7.00"
    assert points[0]["order_count"] == 1
    assert points[-1]["revenue"] == "40.00"
    assert points[-1]["order_count"] == 2
    assert sum(Decimal(point["revenue"]) for point in points) == Decimal("47.00")


def test_explicit_sales_range_is_inclusive(admin_client):
    today = timezone.now().date()
    start = today - timedelta(days=2)

    response = admin_client.get(
        DASHBOARD_URL,
        {"start_date": start.isoformat(), "end_date": today.isoformat()},
    )

    assert [point["date"] for point in response.data["sales_overview"]] == [
        (start + timedelta(days=offset)).isoformat() for offset in range(3)
    ]


@pytest.mark.parametrize(
    "params",
    [
        {"start_date": "bogus"},
        {"end_date": "2026-13-40"},
        {"start_date": "2026-11-20", "end_date": "2026-11-19"},
        {"start_date": "2024-01-01", "end_date": "2026-01-01"},
    ],
)
def test_invalid_query_params_return_400(admin_client, params):
    response = admin_client.get(DASHBOARD_URL, params)

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["code"] == "invalid"
    assert response.data["fields"]


def test_recent_orders_include_customer_and_totals(admin_client, user, genre):
    book = make_book(genre, "Recent Book")
    created_orders = []
    for index in range(6):
        order = make_order(
            user,
            customer_name=f"Customer {index}",
            customer_email=f"customer{index}@example.com",
            created_at=timezone.now() - timedelta(minutes=index),
        )
        add_item(order, book, quantity=index + 1, unit_price=Decimal("10.00"))
        created_orders.append(order)

    response = admin_client.get(DASHBOARD_URL)

    recent = response.data["recent_orders"]
    assert len(recent) == 5
    assert [row["id"] for row in recent] == [order.pk for order in created_orders[:5]]
    assert recent[0]["customer_name"] == "Customer 0"
    assert recent[0]["customer_email"] == "customer0@example.com"
    assert recent[0]["subtotal"] == "10.00"
    assert recent[0]["item_count"] == 1
    assert recent[0]["total_quantity"] == 1
    assert "items" not in recent[0]


def test_inventory_alerts_exclude_archived_and_treat_missing_as_zero(admin_client, genre):
    zero = make_book(genre, "Zero Stock")
    low = make_book(genre, "Low Stock")
    boundary = make_book(genre, "Boundary Stock")
    healthy = make_book(genre, "Healthy Stock")
    archived_zero = make_book(genre, "Archived Zero", is_active=False)
    archived_low = make_book(genre, "Archived Low", is_active=False)
    missing = make_book(genre, "Missing Stock")

    Stock.objects.create(book=zero, quantity=0)
    Stock.objects.create(book=low, quantity=3)
    Stock.objects.create(book=boundary, quantity=5)
    Stock.objects.create(book=healthy, quantity=6)
    Stock.objects.create(book=archived_zero, quantity=0)
    Stock.objects.create(book=archived_low, quantity=2)

    response = admin_client.get(DASHBOARD_URL)

    alerts = response.data["inventory_alerts"]
    assert alerts["threshold"] == 5
    assert response.data["stats"]["low_stock_books"] == 2
    assert response.data["stats"]["out_of_stock_books"] == 2
    assert {row["book_id"] for row in alerts["low_stock"]} == {low.pk, boundary.pk}
    assert {row["book_id"] for row in alerts["out_of_stock"]} == {zero.pk, missing.pk}
    assert healthy.pk not in {
        row["book_id"] for row in alerts["low_stock"] + alerts["out_of_stock"]
    }
    assert archived_zero.pk not in {
        row["book_id"] for row in alerts["low_stock"] + alerts["out_of_stock"]
    }
    assert archived_low.pk not in {
        row["book_id"] for row in alerts["low_stock"] + alerts["out_of_stock"]
    }


def test_empty_dashboard_returns_zeroes_and_complete_series(admin_client):
    today = timezone.now().date()

    response = admin_client.get(DASHBOARD_URL)

    assert response.status_code == status.HTTP_200_OK
    assert response.data["stats"] == {
        "total_books": 0,
        "total_genres": 0,
        "total_orders": 0,
        "paid_revenue": "0.00",
        "low_stock_books": 0,
        "out_of_stock_books": 0,
    }
    points = response.data["sales_overview"]
    assert len(points) == DEFAULT_DAY_COUNT
    assert points[0]["date"] == (today - timedelta(days=6)).isoformat()
    assert points[-1]["date"] == today.isoformat()
    assert all(point["revenue"] == "0.00" for point in points)
    assert all(point["order_count"] == 0 for point in points)
    assert response.data["recent_orders"] == []
    assert response.data["inventory_alerts"]["low_stock"] == []
    assert response.data["inventory_alerts"]["out_of_stock"] == []


def test_anonymous_is_rejected(api_client):
    assert api_client.get(DASHBOARD_URL).status_code == status.HTTP_401_UNAUTHORIZED


def test_customer_is_forbidden(auth_client):
    assert auth_client.get(DASHBOARD_URL).status_code == status.HTTP_403_FORBIDDEN


def test_admin_can_read_dashboard(admin_client):
    assert admin_client.get(DASHBOARD_URL).status_code == status.HTTP_200_OK


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_dashboard_is_read_only(admin_client, method):
    response = getattr(admin_client, method)(DASHBOARD_URL, {}, format="json")

    assert response.status_code == status.HTTP_405_METHOD_NOT_ALLOWED


def test_dashboard_uses_a_constant_number_of_queries(
    admin_client, user, genre, django_assert_num_queries
):
    book = make_book(genre, "Query Book")
    for index in range(3):
        order = make_order(user, created_at=timezone.now() - timedelta(minutes=index))
        add_item(order, book, quantity=index + 1)

    with django_assert_num_queries(7):
        response = admin_client.get(DASHBOARD_URL)

    assert response.status_code == status.HTTP_200_OK
