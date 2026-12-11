"""Catalog book model."""

from decimal import Decimal

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

PRICE_MAX = Decimal("99999999.99")


class Book(models.Model):
    """A catalog book; archived rather than deleted once referenced (D5)."""

    title = models.CharField(max_length=200)
    author = models.CharField(max_length=150)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00")), MaxValueValidator(PRICE_MAX)],
    )
    cover_image = models.ImageField(upload_to="books/", max_length=100, blank=True)
    genre = models.ForeignKey(
        "genres.Genre",
        on_delete=models.PROTECT,
        related_name="books",
    )
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["title"]
        indexes = [models.Index(fields=["genre", "title"], name="books_genre_title_idx")]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(price__gte=0),
                name="book_price_non_negative",
            )
        ]

    def __str__(self):
        return self.title
