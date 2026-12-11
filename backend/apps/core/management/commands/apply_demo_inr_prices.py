"""Opt-in command moving the original demo catalog to the approved INR prices.

Only books whose ID, title, author, genre and current price still match
``seed_catalog.py`` are touched, so administrator edits are never overwritten
and missing rows are never created.
"""

from decimal import Decimal

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.books.models import Book
from apps.core.management.commands.seed_catalog import BOOKS

# Approved Step 8 price table: book id -> target price in whole rupees.
DEMO_INR_PRICES = {
    1: Decimal("299.00"),
    2: Decimal("249.00"),
    3: Decimal("599.00"),
    4: Decimal("349.00"),
    5: Decimal("299.00"),
    6: Decimal("399.00"),
    7: Decimal("249.00"),
    8: Decimal("399.00"),
    9: Decimal("449.00"),
    10: Decimal("349.00"),
    11: Decimal("399.00"),
    12: Decimal("499.00"),
    13: Decimal("349.00"),
    14: Decimal("299.00"),
    15: Decimal("349.00"),
    16: Decimal("449.00"),
    17: Decimal("499.00"),
    18: Decimal("449.00"),
    19: Decimal("349.00"),
    20: Decimal("349.00"),
    21: Decimal("399.00"),
    22: Decimal("349.00"),
    23: Decimal("449.00"),
    24: Decimal("299.00"),
    25: Decimal("249.00"),
    26: Decimal("799.00"),
    27: Decimal("899.00"),
    28: Decimal("899.00"),
    29: Decimal("699.00"),
    30: Decimal("799.00"),
}

SEED_FINGERPRINTS = {
    pk: {
        "title": title,
        "author": author,
        "price": Decimal(price),
        "genre_id": genre_pk,
    }
    for pk, title, author, price, genre_pk in BOOKS
}


class Command(BaseCommand):
    help = (
        "Apply the approved INR demo prices to the 30 seeded books. Books whose "
        "title, author, genre or current price no longer match the original seed "
        "are skipped, so administrator edits are preserved. Missing books are "
        "never created."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Report current and proposed prices without writing anything.",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]
        if set(DEMO_INR_PRICES) != set(SEED_FINGERPRINTS):
            raise CommandError(
                "DEMO_INR_PRICES must cover exactly the books defined in seed_catalog."
            )

        books = Book.objects.in_bulk(DEMO_INR_PRICES)
        rows = []
        for book_id, target_price in DEMO_INR_PRICES.items():
            seed = SEED_FINGERPRINTS[book_id]
            book = books.get(book_id)
            status, reason = self._classify(book, seed, target_price)
            rows.append((book_id, seed["title"], book, target_price, status, reason))

        if not dry_run:
            updates = [
                (book, target_price)
                for _, _, book, target_price, status, _ in rows
                if status == "update"
            ]
            with transaction.atomic():
                for book, target_price in updates:
                    book.price = target_price
                    # updated_at is auto_now on Book; saving the price change
                    # without it would leave a misleading stale timestamp.
                    book.save(update_fields=["price", "updated_at"])

        for book_id, title, book, target_price, status, reason in rows:
            current = f"{book.price:.2f}" if book is not None else "-"
            label = {
                "update": "would update" if dry_run else "updated",
                "skip": "would skip" if dry_run else "skipped",
                "unchanged": "already correct",
            }[status]
            line = f"#{book_id} {title}: {current} -> {target_price:.2f} [{label}]"
            if reason:
                line = f"{line} {reason}"
            self.stdout.write(line)

        updated = sum(1 for row in rows if row[4] == "update")
        skipped = sum(1 for row in rows if row[4] == "skip")
        unchanged = len(rows) - updated - skipped

        if dry_run:
            self.stdout.write(
                self.style.SUCCESS(
                    f"Dry run: {updated} book(s) would be updated, {skipped} skipped, "
                    f"{unchanged} already correct. No changes were written."
                )
            )
        else:
            self.stdout.write(
                self.style.SUCCESS(
                    f"apply_demo_inr_prices complete: {updated} book(s) updated, "
                    f"{skipped} skipped, {unchanged} already correct."
                )
            )

    @staticmethod
    def _classify(book, seed, target_price):
        if book is None:
            return "skip", "(book not found)"
        if book.title != seed["title"]:
            return "skip", f"(title mismatch: {book.title!r})"
        if book.author != seed["author"]:
            return "skip", f"(author mismatch: {book.author!r})"
        if book.genre_id != seed["genre_id"]:
            return "skip", f"(genre mismatch: genre id {book.genre_id})"
        if book.price == target_price:
            return "unchanged", ""
        if book.price != seed["price"]:
            return "skip", (
                f"(price mismatch: {book.price:.2f} does not match seed "
                f"{seed['price']:.2f}; not overwriting)"
            )
        return "update", ""
