"""Stock model tests."""

import pytest
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from apps.inventory.models import Stock


@pytest.mark.django_db
def test_stock_defaults_to_zero(book):
    stock = Stock.objects.create(book=book)

    assert stock.quantity == 0
    assert stock.updated_at is not None
    assert str(stock) == "Pride and Prejudice: 0"


@pytest.mark.django_db
def test_one_stock_row_per_book(book):
    Stock.objects.create(book=book, quantity=5)

    with pytest.raises(IntegrityError), transaction.atomic():
        Stock.objects.create(book=book, quantity=7)


@pytest.mark.django_db
def test_negative_quantity_is_rejected(book):
    with pytest.raises(IntegrityError), transaction.atomic():
        Stock.objects.create(book=book, quantity=-1)


@pytest.mark.django_db
def test_stock_protects_book_from_deletion(stock):
    with pytest.raises(ProtectedError):
        stock.book.delete()
