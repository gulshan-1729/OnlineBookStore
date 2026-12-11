"""Cart and cart item model tests."""

from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction

from apps.cart.models import Cart, CartItem


def _add_item(cart, book, quantity=1):
    return CartItem.objects.create(
        cart=cart,
        book=book,
        quantity=quantity,
        unit_price=book.price,
    )


@pytest.mark.django_db
def test_one_cart_per_user(cart):
    with pytest.raises(IntegrityError), transaction.atomic():
        Cart.objects.create(user=cart.user)


@pytest.mark.django_db
def test_cart_item_defaults_and_str(cart, book):
    item = _add_item(cart, book, quantity=2)

    assert item.unit_price == Decimal("12.99")
    assert item.created_at is not None
    assert str(item) == "Pride and Prejudice x2"
    assert str(cart) == "Cart of customer@example.com"


@pytest.mark.django_db
def test_one_line_per_book_per_cart(cart, book):
    _add_item(cart, book)

    with pytest.raises(IntegrityError), transaction.atomic():
        _add_item(cart, book)


@pytest.mark.django_db
@pytest.mark.parametrize("quantity", [0, 100])
def test_quantity_must_be_between_1_and_99(cart, book, quantity):
    with pytest.raises(IntegrityError), transaction.atomic():
        _add_item(cart, book, quantity=quantity)


@pytest.mark.django_db
def test_negative_unit_price_is_rejected(cart, book):
    with pytest.raises(IntegrityError), transaction.atomic():
        CartItem.objects.create(
            cart=cart,
            book=book,
            quantity=1,
            unit_price=Decimal("-1.00"),
        )


@pytest.mark.django_db
def test_deleting_cart_removes_items(cart, book):
    _add_item(cart, book)
    cart.delete()

    assert CartItem.objects.count() == 0


@pytest.mark.django_db
def test_deleting_user_removes_cart(user, cart, book):
    _add_item(cart, book)
    user.delete()

    assert Cart.objects.count() == 0
    assert CartItem.objects.count() == 0


@pytest.mark.django_db
def test_deleting_book_removes_cart_lines(cart, book):
    _add_item(cart, book)
    book.delete()

    assert CartItem.objects.count() == 0
