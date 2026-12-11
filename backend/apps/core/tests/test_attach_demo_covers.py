"""Tests for the opt-in demo cover importer."""

from decimal import Decimal
from io import BytesIO, StringIO

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from PIL import Image

from apps.books.models import Book
from apps.core.management.commands.attach_demo_covers import COVER_FILENAMES
from apps.core.management.commands.seed_catalog import BOOKS
from apps.core.validators import store_cover_image
from apps.genres.models import Genre
from apps.inventory.models import Stock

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


@pytest.fixture
def covers_dir(tmp_path, settings):
    path = tmp_path / "demo_assets" / "covers"
    path.mkdir(parents=True)
    settings.BASE_DIR = tmp_path
    return path


def make_cover(directory, book_id, size=(60, 90)):
    path = directory / COVER_FILENAMES[book_id]
    Image.new("RGB", size, (book_id * 7 % 256, 80, 160)).save(path, format="JPEG")
    return path


def storage_files(media_root):
    books_dir = media_root / "books"
    return sorted(books_dir.glob("*")) if books_dir.exists() else []


def run_command(*args):
    output = StringIO()
    call_command("attach_demo_covers", *args, stdout=output)
    return output.getvalue()


def line_for(output, book_id):
    prefix = f"#{book_id} "
    return next(line for line in output.splitlines() if line.startswith(prefix))


def test_filename_mapping_covers_ids_1_to_30():
    assert set(COVER_FILENAMES) == set(range(1, 31))
    for book_id in range(1, 31):
        assert COVER_FILENAMES[book_id] == f"book_{book_id:02d}.jpg"


def test_attaches_correct_image_to_each_book(seeded_catalog, covers_dir, media_root):
    for book_id in range(1, 31):
        make_cover(covers_dir, book_id, size=(60 + book_id, 90 + book_id))

    output = run_command("--apply")

    names = []
    for book_id in range(1, 31):
        book = Book.objects.get(pk=book_id)
        assert book.cover_image.name.startswith("books/")
        names.append(book.cover_image.name)
        stored_path = media_root / book.cover_image.name
        assert stored_path.is_file()
        with Image.open(stored_path) as stored:
            assert stored.size == (60 + book_id, 90 + book_id)

    assert len(set(names)) == 30
    assert "30 image(s) attached" in output


def test_api_returns_absolute_cover_url(seeded_catalog, covers_dir, media_root, api_client):
    make_cover(covers_dir, 7)

    run_command("--apply")

    response = api_client.get("/api/v1/books/7/")
    assert response.status_code == 200
    url = response.data["cover_image"]
    assert url.startswith("http://testserver/media/books/")
    assert (media_root / url.split("/media/", 1)[1]).is_file()


def test_missing_files_are_skipped(seeded_catalog, covers_dir, media_root):
    make_cover(covers_dir, 1)

    output = run_command("--apply")

    assert Book.objects.get(pk=1).cover_image
    assert not Book.objects.get(pk=2).cover_image
    assert "image not found" in line_for(output, 2)
    assert Book.objects.count() == 30
    assert len(storage_files(media_root)) == 1


def test_invalid_image_bytes_are_skipped(seeded_catalog, covers_dir, media_root):
    (covers_dir / COVER_FILENAMES[1]).write_bytes(b"not an image")

    output = run_command("--apply")

    assert not Book.objects.get(pk=1).cover_image
    assert "invalid image" in line_for(output, 1)
    assert storage_files(media_root) == []


def test_oversized_image_is_rejected(seeded_catalog, covers_dir, media_root):
    (covers_dir / COVER_FILENAMES[1]).write_bytes(b"x" * (1024 * 1024 + 1))

    output = run_command("--apply")

    assert not Book.objects.get(pk=1).cover_image
    assert "too large" in line_for(output, 1)
    assert storage_files(media_root) == []


def test_existing_cover_is_preserved(seeded_catalog, covers_dir, media_root):
    buffer = BytesIO()
    Image.new("RGB", (80, 120), "navy").save(buffer, format="PNG")
    existing = store_cover_image(
        SimpleUploadedFile("existing.png", buffer.getvalue(), content_type="image/png")
    )
    book = Book.objects.get(pk=1)
    book.cover_image = existing
    book.save(update_fields=["cover_image"])
    original_bytes = (media_root / existing).read_bytes()
    make_cover(covers_dir, 1)
    make_cover(covers_dir, 2)

    output = run_command("--apply")

    book.refresh_from_db()
    assert book.cover_image.name == existing
    assert (media_root / existing).read_bytes() == original_bytes
    assert "existing cover preserved" in line_for(output, 1)
    assert Book.objects.get(pk=2).cover_image
    assert len(storage_files(media_root)) == 2


def test_dry_run_performs_no_writes(seeded_catalog, covers_dir, media_root):
    for book_id in range(1, 31):
        make_cover(covers_dir, book_id)
    before = list(Book.objects.order_by("id").values_list("id", "cover_image", "updated_at"))

    output = run_command()

    after = list(Book.objects.order_by("id").values_list("id", "cover_image", "updated_at"))
    assert after == before
    assert storage_files(media_root) == []
    assert "would attach" in line_for(output, 1)
    assert "30 image(s) would be attached" in output
    assert "No changes were written" in output


def test_failed_database_save_removes_new_file(seeded_catalog, covers_dir, media_root, monkeypatch):
    for book_id in range(1, 31):
        make_cover(covers_dir, book_id)

    def boom(self, *args, **kwargs):
        raise RuntimeError("simulated save failure")

    monkeypatch.setattr(Book, "save", boom)

    output = run_command("--apply")

    assert all(not book.cover_image for book in Book.objects.all())
    assert storage_files(media_root) == []
    assert "30 failed" in output


def test_repeated_execution_preserves_existing_covers(seeded_catalog, covers_dir, media_root):
    for book_id in range(1, 31):
        make_cover(covers_dir, book_id)

    run_command("--apply")
    first_names = dict(Book.objects.values_list("id", "cover_image"))
    first_timestamps = dict(Book.objects.values_list("id", "updated_at"))
    first_bytes = {
        book_id: (media_root / name).read_bytes() for book_id, name in first_names.items()
    }

    output = run_command("--apply")

    assert dict(Book.objects.values_list("id", "cover_image")) == first_names
    assert dict(Book.objects.values_list("id", "updated_at")) == first_timestamps
    assert all(
        (media_root / name).read_bytes() == first_bytes[book_id]
        for book_id, name in first_names.items()
    )
    assert "0 image(s) attached, 30 skipped" in output
    assert len(storage_files(media_root)) == 30


def test_metadata_stock_and_prices_are_unchanged(seeded_catalog, covers_dir, media_root):
    make_cover(covers_dir, 1)
    make_cover(covers_dir, 2)
    make_cover(covers_dir, 3)
    stock_before = dict(Stock.objects.values_list("book_id", "quantity"))

    run_command("--apply")

    for book_id, seed in SEED_FINGERPRINTS.items():
        book = Book.objects.get(pk=book_id)
        assert book.title == seed["title"]
        assert book.author == seed["author"]
        assert book.genre_id == seed["genre_id"]
        assert book.price == seed["price"]
    assert dict(Stock.objects.values_list("book_id", "quantity")) == stock_before
    assert Stock.objects.count() == 30
    assert Genre.objects.count() == 6
    assert len(storage_files(media_root)) == 3


def test_missing_book_is_skipped_without_being_created(seeded_catalog, covers_dir):
    make_cover(covers_dir, 30)
    Stock.objects.filter(book_id=30).delete()
    Book.objects.filter(pk=30).delete()

    output = run_command("--apply")

    assert not Book.objects.filter(pk=30).exists()
    assert Book.objects.count() == 29
    assert "book not found" in line_for(output, 30)
