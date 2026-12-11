"""seed_catalog management command tests."""

from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command

from apps.accounts.models import User
from apps.books.models import Book
from apps.cart.models import Cart
from apps.genres.models import Genre
from apps.inventory.models import Stock
from apps.orders.models import Order


def _seed():
    out = StringIO()
    call_command("seed_catalog", stdout=out)
    return out.getvalue()


@pytest.mark.django_db
def test_dry_run_writes_nothing():
    out = StringIO()

    call_command("seed_catalog", "--dry-run", stdout=out)

    assert Genre.objects.count() == 0
    assert Book.objects.count() == 0
    assert Stock.objects.count() == 0
    assert "6 genre(s), 30 book(s), 30 stock row(s)" in out.getvalue()


@pytest.mark.django_db
def test_seed_creates_original_catalog_and_stock():
    _seed()

    assert list(Genre.objects.order_by("id").values_list("name", flat=True)) == [
        "Romance",
        "Action",
        "Thriller",
        "Crime",
        "SelfHelp",
        "Programming",
    ]
    assert Book.objects.count() == 30
    assert Stock.objects.count() == 30
    assert set(Stock.objects.values_list("quantity", flat=True)) == {10}

    book = Book.objects.get(pk=1)
    assert (book.title, book.author, book.price) == (
        "Pride and Prejudice",
        "Jane Austen",
        Decimal("12.99"),
    )
    assert Book.objects.filter(title="The Girl with the Dragon Tattoo").count() == 2
    assert Stock.objects.get(book=book).quantity == 10


@pytest.mark.django_db
def test_seed_does_not_create_users_carts_or_orders():
    _seed()

    assert User.objects.count() == 0
    assert Cart.objects.count() == 0
    assert Order.objects.count() == 0


@pytest.mark.django_db
def test_running_twice_is_idempotent():
    _seed()
    first_genre_ids = set(Genre.objects.values_list("id", flat=True))
    first_book_ids = set(Book.objects.values_list("id", flat=True))
    first_stock_ids = set(Stock.objects.values_list("id", flat=True))

    output = _seed()

    assert Genre.objects.count() == 6
    assert Book.objects.count() == 30
    assert Stock.objects.count() == 30
    assert set(Genre.objects.values_list("id", flat=True)) == first_genre_ids
    assert set(Book.objects.values_list("id", flat=True)) == first_book_ids
    assert set(Stock.objects.values_list("id", flat=True)) == first_stock_ids
    assert "0 genre(s), 0 book(s), 0 stock row(s) created" in output


@pytest.mark.django_db
def test_seed_preserves_administrator_edits():
    _seed()

    book = Book.objects.get(pk=1)
    book.title = "Administrator Renamed"
    book.author = "Edited Author"
    book.price = Decimal("99.99")
    book.save()
    Stock.objects.filter(book=book).update(quantity=3)
    genre = Genre.objects.get(pk=1)
    genre.name = "Romantic Fiction"
    genre.save()

    _seed()

    book.refresh_from_db()
    assert book.title == "Administrator Renamed"
    assert book.author == "Edited Author"
    assert book.price == Decimal("99.99")
    assert Stock.objects.get(book=book).quantity == 3
    assert Genre.objects.get(pk=1).name == "Romantic Fiction"
    assert Genre.objects.count() == 6
