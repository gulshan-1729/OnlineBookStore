"""Idempotent catalog seed: 6 genres, 30 books, 10 units of stock each."""

from decimal import Decimal

from django.core.management.base import BaseCommand
from django.db import transaction

from apps.books.models import Book
from apps.genres.models import Genre
from apps.inventory.models import Stock

SEED_STOCK_QUANTITY = 10

GENRES = [
    (1, "Romance"),
    (2, "Action"),
    (3, "Thriller"),
    (4, "Crime"),
    (5, "SelfHelp"),
    (6, "Programming"),
]

BOOKS = [
    (1, "Pride and Prejudice", "Jane Austen", "12.99", 1),
    (2, "The Notebook", "Nicholas Sparks", "11.99", 1),
    (3, "Outlander", "Diana Gabaldon", "14.99", 1),
    (4, "Me Before You", "Jojo Moyes", "10.99", 1),
    (5, "The Fault in Our Stars", "John Green", "9.99", 1),
    (6, "The Bourne Identity", "Robert Ludlum", "14.99", 2),
    (7, "Die Hard", "Roderick Thorp", "13.99", 2),
    (8, "Jurassic Park", "Michael Crichton", "15.99", 2),
    (9, "The Da Vinci Code", "Dan Brown", "12.99", 2),
    (10, "The Hunger Games", "Suzanne Collins", "11.99", 2),
    (11, "Gone Girl", "Gillian Flynn", "11.99", 3),
    (12, "The Girl with the Dragon Tattoo", "Stieg Larsson", "10.99", 3),
    (13, "The Silence of the Lambs", "Thomas Harris", "12.99", 3),
    (14, "Before I Go to Sleep", "S.J. Watson", "9.99", 3),
    (15, "The Girl on the Train", "Paula Hawkins", "13.99", 3),
    (16, "The Godfather", "Mario Puzo", "13.99", 4),
    (17, "The Girl with the Dragon Tattoo", "Stieg Larsson", "12.99", 4),
    (18, "The Cuckoo's Calling", "Robert Galbraith", "14.99", 4),
    (19, "In Cold Blood", "Truman Capote", "11.99", 4),
    (20, "The Silence of the Lambs", "Thomas Harris", "15.99", 4),
    (21, "The 7 Habits of Highly Effective People", "Stephen R. Covey", "9.99", 5),
    (22, "How to Win Friends and Influence People", "Dale Carnegie", "8.99", 5),
    (23, "Atomic Habits", "James Clear", "10.99", 5),
    (24, "The Subtle Art of Not Giving a F*ck", "Mark Manson", "7.99", 5),
    (25, "You Are a Badass", "Jen Sincero", "11.99", 5),
    (26, "Clean Code", "Robert C. Martin", "19.99", 6),
    (27, "Design Patterns", "Erich Gamma", "17.99", 6),
    (28, "Code Complete", "Steve McConnell", "21.99", 6),
    (29, "The Pragmatic Programmer", "Andrew Hunt", "18.99", 6),
    (30, "Head First Design Patterns", "Eric Freeman", "20.99", 6),
]


class Command(BaseCommand):
    help = (
        "Create the 6 genres, 30 books and 10-unit stock rows from the original seed. "
        "Existing rows are never updated, so administrator edits are preserved. "
        "Users, carts and orders are never seeded."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="Report what would be created without writing anything.",
        )

    def handle(self, *args, **options):
        dry_run = options["dry_run"]

        if dry_run:
            genre_new = sum(
                1
                for pk, name in GENRES
                if not (
                    Genre.objects.filter(pk=pk).exists()
                    or Genre.objects.filter(name=name).exists()
                )
            )
            existing_book_ids = set(Book.objects.values_list("id", flat=True))
            book_new = sum(1 for pk, *_ in BOOKS if pk not in existing_book_ids)
            stocked_ids = set(Stock.objects.values_list("book_id", flat=True))
            stock_new = sum(1 for pk, *_ in BOOKS if pk not in stocked_ids)
            self.stdout.write(
                f"Dry run: would create {genre_new} genre(s), {book_new} book(s), "
                f"{stock_new} stock row(s)."
            )
            return

        created = {"genres": 0, "books": 0, "stock": 0}
        with transaction.atomic():
            genres = {}
            for pk, name in GENRES:
                genre = Genre.objects.filter(pk=pk).first()
                was_created = False
                if genre is None:
                    genre, was_created = Genre.objects.get_or_create(
                        name=name,
                        defaults={"id": pk},
                    )
                genres[pk] = genre
                created["genres"] += int(was_created)

            for pk, title, author, price, genre_pk in BOOKS:
                book, was_created = Book.objects.get_or_create(
                    id=pk,
                    defaults={
                        "title": title,
                        "author": author,
                        "price": Decimal(price),
                        "genre": genres[genre_pk],
                    },
                )
                created["books"] += int(was_created)
                _, stock_created = Stock.objects.get_or_create(
                    book=book,
                    defaults={"quantity": SEED_STOCK_QUANTITY},
                )
                created["stock"] += int(stock_created)

        self.stdout.write(
            self.style.SUCCESS(
                f"seed_catalog complete: {created['genres']} genre(s), "
                f"{created['books']} book(s), {created['stock']} stock row(s) created."
            )
        )
