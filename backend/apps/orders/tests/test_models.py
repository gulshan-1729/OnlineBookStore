"""Order, order item and order status model tests."""

from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from apps.orders.models import Order, OrderItem, OrderStatus


def _add_item(order, book, quantity=2):
    return OrderItem.objects.create(
        order=order,
        book=book,
        book_title=book.title,
        book_author=book.author,
        quantity=quantity,
        unit_price=book.price,
    )


@pytest.mark.django_db
def test_order_statuses_are_seeded_with_stable_ids_and_codes():
    statuses = list(OrderStatus.objects.order_by("id").values_list("id", "name", "code"))

    assert statuses == [
        (1, "Pending", "PENDING"),
        (2, "Shipped", "SHIPPED"),
        (3, "Delivered", "DELIVERED"),
        (4, "Cancelled", "CANCELLED"),
        (5, "Returned", "RETURNED"),
        (6, "Refund", "REFUND"),
    ]


@pytest.mark.django_db
def test_order_defaults(order):
    saved = Order.objects.get(pk=order.pk)

    assert saved.status.code == "PENDING"
    assert saved.is_paid is False
    assert saved.paid_at is None
    assert saved.restocked_at is None
    assert saved.created_at is not None
    assert str(saved) == "ORD-20261126-000001"


@pytest.mark.django_db
def test_order_number_is_unique(order):
    with pytest.raises(IntegrityError), transaction.atomic():
        Order.objects.create(
            order_number=order.order_number,
            user=order.user,
            status=order.status,
            customer_name="Other",
            customer_email="other@example.com",
            customer_phone="1234567890",
            shipping_address="Elsewhere",
            payment_method=Order.PaymentMethod.ONLINE,
        )


@pytest.mark.django_db
def test_user_with_orders_cannot_be_deleted(user, order):
    with pytest.raises(ProtectedError):
        user.delete()


@pytest.mark.django_db
def test_status_in_use_cannot_be_deleted(order):
    with pytest.raises(ProtectedError):
        order.status.delete()


@pytest.mark.django_db
def test_order_item_snapshots_and_str(order, book):
    item = _add_item(order, book, quantity=3)

    assert item.book_title == "Pride and Prejudice"
    assert item.book_author == "Jane Austen"
    assert item.unit_price == Decimal("12.99")
    assert str(item) == "Pride and Prejudice x3"


@pytest.mark.django_db
def test_snapshots_do_not_follow_book_edits(order, book):
    item = _add_item(order, book)
    book.title = "Renamed Later"
    book.price = Decimal("1.00")
    book.save()

    item.refresh_from_db()
    assert item.book_title == "Pride and Prejudice"
    assert item.unit_price == Decimal("12.99")


@pytest.mark.django_db
def test_one_line_per_book_per_order(order, book):
    _add_item(order, book)

    with pytest.raises(IntegrityError), transaction.atomic():
        _add_item(order, book)


@pytest.mark.django_db
def test_order_item_quantity_must_be_positive(order, book):
    with pytest.raises(IntegrityError), transaction.atomic():
        _add_item(order, book, quantity=0)


@pytest.mark.django_db
def test_order_item_price_cannot_be_negative(order, book):
    with pytest.raises(IntegrityError), transaction.atomic():
        OrderItem.objects.create(
            order=order,
            book=book,
            book_title=book.title,
            book_author=book.author,
            quantity=1,
            unit_price=Decimal("-0.01"),
        )


@pytest.mark.django_db
def test_deleting_order_cascades_items(order, book):
    _add_item(order, book)
    order.delete()

    assert OrderItem.objects.count() == 0


@pytest.mark.django_db
def test_book_referenced_by_order_cannot_be_deleted(order, book):
    _add_item(order, book)

    with pytest.raises(ProtectedError):
        book.delete()

    assert OrderItem.objects.filter(book=book).exists()
