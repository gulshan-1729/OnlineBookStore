"""Book model tests."""

from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from apps.books.models import Book


@pytest.mark.django_db
def test_book_defaults_and_decimal_price(book):
    saved = Book.objects.get(pk=book.pk)

    assert saved.is_active is True
    assert saved.price == Decimal("12.99")
    assert saved.created_at is not None
    assert saved.updated_at is not None
    assert str(saved) == "Pride and Prejudice"


@pytest.mark.django_db
def test_negative_price_is_rejected(genre):
    with pytest.raises(IntegrityError), transaction.atomic():
        Book.objects.create(
            title="Bad Price",
            author="Author",
            price=Decimal("-0.01"),
            genre=genre,
        )


@pytest.mark.django_db
def test_book_with_stock_cannot_be_deleted(stock):
    with pytest.raises(ProtectedError):
        stock.book.delete()

    assert Book.objects.filter(pk=stock.book_id).exists()
