"""Opt-in importer for original demo cover artwork.

Fills empty cover fields only, reusing the same validation, re-encoding and
storage helpers as the admin upload API. Existing covers are never replaced.
"""

from pathlib import Path

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management.base import BaseCommand
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.books.models import Book
from apps.core.validators import (
    delete_cover_image,
    store_cover_image,
    validate_cover_image,
)

COVER_FILENAMES = {book_id: f"book_{book_id:02d}.jpg" for book_id in range(1, 31)}
SOURCE_DIRECTORY = Path("demo_assets") / "covers"


def _error_message(exc):
    detail = exc.detail
    if isinstance(detail, dict):
        return "; ".join(f"{key}: {value}" for key, value in detail.items())
    if isinstance(detail, (list, tuple)):
        return "; ".join(str(item) for item in detail)
    return str(detail)


class Command(BaseCommand):
    help = (
        "Attach the original demo cover artwork in demo_assets/covers to books "
        "1-30. Dry run by default; --apply fills empty cover fields only. "
        "Existing covers, books and all other fields are never modified."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--apply",
            action="store_true",
            help="Store the validated covers and update empty cover fields.",
        )

    def handle(self, *args, **options):
        apply = options["apply"]
        source_dir = Path(settings.BASE_DIR) / SOURCE_DIRECTORY
        counts = {"attached": 0, "skipped": 0, "failed": 0}

        for book_id, filename in COVER_FILENAMES.items():
            image_path = source_dir / filename
            book = Book.objects.filter(pk=book_id).first()

            if book is None:
                self._report(book_id, filename, "skipped (book not found)")
                counts["skipped"] += 1
                continue
            if book.cover_image:
                self._report(book_id, filename, "skipped (existing cover preserved)")
                counts["skipped"] += 1
                continue
            if not image_path.is_file():
                self._report(book_id, filename, "skipped (image not found)")
                counts["skipped"] += 1
                continue

            upload = SimpleUploadedFile(
                filename, image_path.read_bytes(), content_type="image/jpeg"
            )
            try:
                validate_cover_image(upload)
            except ValidationError as exc:
                self._report(
                    book_id,
                    filename,
                    f"skipped (invalid image: {_error_message(exc)})",
                )
                counts["skipped"] += 1
                continue

            if not apply:
                self._report(book_id, filename, "would attach")
                counts["attached"] += 1
                continue

            stored_name = None
            try:
                stored_name = store_cover_image(upload)
                with transaction.atomic():
                    book.cover_image = stored_name
                    book.save(update_fields=["cover_image", "updated_at"])
            except Exception as exc:
                if stored_name:
                    delete_cover_image(stored_name)
                self._report(book_id, filename, f"failed ({exc})")
                counts["failed"] += 1
            else:
                self._report(book_id, filename, "attached")
                counts["attached"] += 1

        if apply:
            summary = (
                f"attach_demo_covers complete: {counts['attached']} image(s) attached, "
                f"{counts['skipped']} skipped, {counts['failed']} failed."
            )
        else:
            summary = (
                f"Dry run: {counts['attached']} image(s) would be attached, "
                f"{counts['skipped']} skipped, {counts['failed']} failed. "
                "No changes were written."
            )
        self.stdout.write(self.style.SUCCESS(summary))

    def _report(self, book_id, filename, outcome):
        self.stdout.write(f"#{book_id} {filename}: {outcome}")
