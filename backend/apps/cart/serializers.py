"""Cart request validators and response rendering."""

from decimal import Decimal

from django.db.models import F, IntegerField, Value
from django.db.models.functions import Coalesce
from rest_framework import serializers

from apps.cart.models import MAX_LINE_QUANTITY

ZERO = Decimal("0.00")


class AddCartItemSerializer(serializers.Serializer):
    """C2 payload; quantity defaults to one unit."""

    book_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(
        min_value=1,
        max_value=MAX_LINE_QUANTITY,
        default=1,
    )


class UpdateCartItemSerializer(serializers.Serializer):
    """C3 payload: absolute quantity, never zero (use DELETE instead)."""

    quantity = serializers.IntegerField(min_value=1, max_value=MAX_LINE_QUANTITY)


def _cover_url(book, request):
    if not book.cover_image:
        return None
    url = book.cover_image.url
    return request.build_absolute_uri(url) if request else url


def empty_cart_payload():
    return {
        "id": None,
        "items": [],
        "item_count": 0,
        "total_quantity": 0,
        "subtotal": "0.00",
    }


def cart_payload(cart, request):
    """Render the full C1 body from the customer's cart (or a virtual empty one)."""
    if cart is None:
        return empty_cart_payload()

    items = list(
        cart.items.select_related("book__genre").annotate(
            stock_quantity=Coalesce(
                F("book__stock__quantity"), Value(0), output_field=IntegerField()
            )
        )
    )

    rendered = []
    subtotal = ZERO
    total_quantity = 0
    for item in items:
        line_total = item.unit_price * item.quantity
        subtotal += line_total
        total_quantity += item.quantity
        rendered.append(
            {
                "id": item.id,
                "book": {
                    "id": item.book_id,
                    "title": item.book.title,
                    "author": item.book.author,
                    "price": f"{item.book.price:.2f}",
                    "cover_image": _cover_url(item.book, request),
                    "genre_name": item.book.genre.name,
                },
                "quantity": item.quantity,
                "unit_price": f"{item.unit_price:.2f}",
                "line_total": f"{line_total:.2f}",
                "stock_quantity": item.stock_quantity,
                "can_increment": item.quantity < min(item.stock_quantity, MAX_LINE_QUANTITY),
            }
        )

    return {
        "id": cart.id,
        "items": rendered,
        "item_count": len(rendered),
        "total_quantity": total_quantity,
        "subtotal": f"{subtotal:.2f}",
    }
