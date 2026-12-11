"""Shopping cart and cart lines."""

from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel

MAX_LINE_QUANTITY = 99


class Cart(TimeStampedModel):
    """One cart per user; created lazily on the first add (BR1)."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="cart",
    )

    def __str__(self):
        return f"Cart of {self.user}"


class CartItem(TimeStampedModel):
    """A single book line in a cart, priced at the time it was added (D15)."""

    cart = models.ForeignKey(Cart, on_delete=models.CASCADE, related_name="items")
    book = models.ForeignKey("books.Book", on_delete=models.CASCADE, related_name="cart_items")
    quantity = models.IntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(MAX_LINE_QUANTITY)],
    )
    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                fields=["cart", "book"],
                name="cartitem_cart_book_uniq",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity__gte=1, quantity__lte=MAX_LINE_QUANTITY),
                name="cartitem_quantity_range",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_price__gte=0),
                name="cartitem_unitprice_nonneg",
            ),
        ]

    def __str__(self):
        return f"{self.book.title} x{self.quantity}"
