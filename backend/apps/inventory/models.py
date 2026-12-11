"""Stock levels, one row per book (optional)."""

from django.core.validators import MinValueValidator
from django.db import models


class Stock(models.Model):
    """Absolute stock quantity for a book; a missing row means zero (DEL-10)."""

    book = models.OneToOneField(
        "books.Book",
        on_delete=models.PROTECT,
        related_name="stock",
    )
    quantity = models.IntegerField(
        default=0,
        validators=[MinValueValidator(0)],
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gte=0),
                name="stock_quantity_non_negative",
            )
        ]

    def __str__(self):
        return f"{self.book.title}: {self.quantity}"
