"""Tests for the opt-in INR demo price command."""

from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command

from apps.books.models import Book
from apps.core.management.commands.apply_demo_inr_prices import DEMO_INR_PRICES
from apps.core.management.commands.seed_catalog import BOOKS
from apps.genres.models import Genre
from apps.inventory.models import Stock
from apps.orders.models import OrderItem

pytestmark = pytest.mark.django_db

SEED_FINGERPRINTS = {
    pk: {
        "title": title,
        "author": author,
        "price": Decimal(price),
        "genre_id": genre_pk,
    }
    for pk, title, author, price, genre_pk in BOOKS
}


@pytest.fixture
def seeded_catalog():
    call_command("seed_catalog", stdout=StringIO())


def run_command(*args):
    output = StringIO()
    call_command("apply_demo_inr_prices", *args, stdout=output)
    return output.getvalue()


def line_for(output, book_id):
    prefix = f"#{book_id} "
    return next(line for line in output.splitlines() if line.startswith(prefix))


def test_price_mapping_covers_every_seed_book():
    assert set(DEMO_INR_PRICES) == set(SEED_FINGERPRINTS)
    assert all(isinstance(price, Decimal) for price in DEMO_INR_PRICES.values())


def test_applies_approved_prices_to_untouched_catalog(seeded_catalog):
    output = run_command()

    for book_id, target_price in DEMO_INR_PRICES.items():
        book = Book.objects.get(pk=book_id)
        assert book.price == target_price
        assert "updated]" in line_for(output, book_id)

    assert "30 book(s) updated" in output


def test_administrator_edited_price_is_skipped(seeded_catalog):
    Book.objects.filter(pk=3).update(price=Decimal("500.00"))

    output = run_command()

    assert Book.objects.get(pk=3).price == Decimal("500.00")
    skipped_line = line_for(output, 3)
    assert "skipped]" in skipped_line
    assert "price mismatch" in skipped_line
    assert Book.objects.get(pk=4).price == DEMO_INR_PRICES[4]
    assert "29 book(s) updated, 1 skipped" in output


def test_title_mismatch_is_skipped(seeded_catalog):
    Book.objects.filter(pk=2).update(title="Administrator Retitle")

    output = run_command()

    book = Book.objects.get(pk=2)
    assert book.price == SEED_FINGERPRINTS[2]["price"]
    skipped_line = line_for(output, 2)
    assert "skipped]" in skipped_line
    assert "title mismatch" in skipped_line


def test_author_mismatch_is_skipped(seeded_catalog):
    Book.objects.filter(pk=6).update(author="Another Author")

    output = run_command()

    book = Book.objects.get(pk=6)
    assert book.price == SEED_FINGERPRINTS[6]["price"]
    skipped_line = line_for(output, 6)
    assert "skipped]" in skipped_line
    assert "author mismatch" in skipped_line


def test_genre_mismatch_is_skipped(seeded_catalog):
    poetry = Genre.objects.create(name="Poetry")
    Book.objects.filter(pk=9).update(genre=poetry)

    output = run_command()

    book = Book.objects.get(pk=9)
    assert book.price == SEED_FINGERPRINTS[9]["price"]
    skipped_line = line_for(output, 9)
    assert "skipped]" in skipped_line
    assert "genre mismatch" in skipped_line


def test_missing_book_is_skipped_without_being_created(seeded_catalog):
    Stock.objects.filter(book_id=12).delete()
    Book.objects.filter(pk=12).delete()

    output = run_command()

    assert not Book.objects.filter(pk=12).exists()
    assert Book.objects.count() == 29
    skipped_line = line_for(output, 12)
    assert "would" not in skipped_line
    assert "skipped]" in skipped_line
    assert "book not found" in skipped_line
    assert "29 book(s) updated, 1 skipped" in output


def test_book_already_at_target_price_is_unchanged(seeded_catalog):
    Book.objects.filter(pk=1).update(price=DEMO_INR_PRICES[1])

    output = run_command()

    assert Book.objects.get(pk=1).price == DEMO_INR_PRICES[1]
    assert "already correct]" in line_for(output, 1)
    assert "29 book(s) updated, 0 skipped, 1 already correct" in output


def test_dry_run_reports_without_writing(seeded_catalog):
    before = dict(Book.objects.values_list("id", "price"))
    timestamps_before = dict(Book.objects.values_list("id", "updated_at"))

    output = run_command("--dry-run")

    assert dict(Book.objects.values_list("id", "price")) == before
    assert dict(Book.objects.values_list("id", "updated_at")) == timestamps_before
    assert "would update]" in line_for(output, 1)
    assert "299.00" in line_for(output, 1)
    assert "12.99" in line_for(output, 1)
    assert "30 book(s) would be updated" in output
    assert "No changes were written" in output


def test_second_run_makes_no_unnecessary_changes(seeded_catalog):
    run_command()
    first_prices = dict(Book.objects.values_list("id", "price"))
    first_timestamps = dict(Book.objects.values_list("id", "updated_at"))

    output = run_command()

    assert dict(Book.objects.values_list("id", "price")) == first_prices
    assert dict(Book.objects.values_list("id", "updated_at")) == first_timestamps
    assert "0 book(s) updated, 0 skipped, 30 already correct" in output


def test_stock_quantities_are_not_modified(seeded_catalog):
    run_command()

    stock = dict(Stock.objects.values_list("book_id", "quantity"))
    assert len(stock) == 30
    assert set(stock.values()) == {10}


def test_book_metadata_is_preserved(seeded_catalog):
    run_command()

    for book_id, seed in SEED_FINGERPRINTS.items():
        book = Book.objects.get(pk=book_id)
        assert book.title == seed["title"]
        assert book.author == seed["author"]
        assert book.genre_id == seed["genre_id"]

    genres = set(Genre.objects.values_list("name", flat=True))
    assert genres == {"Romance", "Action", "Thriller", "Crime", "SelfHelp", "Programming"}


def test_existing_order_snapshots_are_untouched(seeded_catalog, user, order):
    book = Book.objects.get(pk=1)
    item = OrderItem.objects.create(
        order=order,
        book=book,
        book_title=book.title,
        book_author=book.author,
        quantity=2,
        unit_price=book.price,
    )

    run_command()

    item.refresh_from_db()
    assert item.book_title == SEED_FINGERPRINTS[1]["title"]
    assert item.book_author == SEED_FINGERPRINTS[1]["author"]
    assert item.unit_price == SEED_FINGERPRINTS[1]["price"]
    assert item.quantity == 2
