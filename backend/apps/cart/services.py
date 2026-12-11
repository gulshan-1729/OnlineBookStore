"""Cart operations: lazy carts, stock checks, price snapshots, row locking."""

from django.db import IntegrityError, transaction
from rest_framework import serializers

from apps.books.models import Book
from apps.cart.models import MAX_LINE_QUANTITY, Cart, CartItem
from apps.inventory.models import Stock


class InsufficientStock(Exception):
    """Requested quantity exceeds the book's available stock (D12)."""

    def __init__(self, requested, available):
        self.requested = requested
        self.available = available
        super().__init__(f"Requested {requested}, available {available}.")


def available_stock(book_id):
    quantity = (
        Stock.objects.filter(book_id=book_id)
        .values_list("quantity", flat=True)
        .first()
    )
    return quantity or 0


def get_cart(user):
    return Cart.objects.filter(user=user).first()


def _locked_cart(user):
    cart = Cart.objects.select_for_update().filter(user=user).first()
    if cart is not None:
        return cart
    try:
        with transaction.atomic():
            return Cart.objects.create(user=user)
    except IntegrityError:
        return Cart.objects.select_for_update().get(user=user)


def add_item(user, book_id, quantity):
    book = Book.objects.select_related("genre").filter(pk=book_id).first()
    if book is None or not book.is_active:
        raise serializers.ValidationError({"book_id": ["Book is not available."]})

    with transaction.atomic():
        cart = _locked_cart(user)
        available = available_stock(book.pk)
        item = CartItem.objects.select_for_update().filter(cart=cart, book=book).first()
        new_quantity = quantity + (item.quantity if item else 0)

        if new_quantity > MAX_LINE_QUANTITY:
            raise serializers.ValidationError(
                {"quantity": [f"Maximum {MAX_LINE_QUANTITY} per line."]}
            )
        if new_quantity > available:
            raise InsufficientStock(new_quantity, available)

        if item is not None:
            item.quantity = new_quantity
            item.save(update_fields=["quantity", "updated_at"])
            return cart, False

        CartItem.objects.create(
            cart=cart,
            book=book,
            quantity=quantity,
            unit_price=book.price,
        )
        return cart, True


def update_item(user, book_id, quantity):
    with transaction.atomic():
        cart = Cart.objects.select_for_update().filter(user=user).first()
        if cart is None:
            raise CartItem.DoesNotExist
        item = (
            CartItem.objects.select_for_update()
            .filter(cart=cart, book_id=book_id)
            .first()
        )
        if item is None:
            raise CartItem.DoesNotExist

        available = available_stock(book_id)
        if quantity > available:
            raise InsufficientStock(quantity, available)

        item.quantity = quantity
        item.save(update_fields=["quantity", "updated_at"])
        return cart


def remove_item(user, book_id):
    cart = get_cart(user)
    if cart is not None:
        CartItem.objects.filter(cart=cart, book_id=book_id).delete()
    return cart


def clear_cart(user):
    cart = get_cart(user)
    if cart is not None:
        cart.items.all().delete()
    return cart
