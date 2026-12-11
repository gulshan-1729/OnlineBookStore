"""Cover-upload abuse cases beyond the Phase 4 happy-path validation (D4)."""

import io

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework import status

from apps.books.models import Book
from apps.inventory.models import Stock

pytestmark = pytest.mark.django_db

ADMIN_BOOKS_URL = "/api/v1/admin/books/"
SIZE_MESSAGE = "Image file is too large (maximum 1 MB)."
TYPE_MESSAGE = "Unsupported image type."
INVALID_MESSAGE = "Upload a valid image."


def create_payload(genre, **overrides):
    payload = {
        "title": "Security Probe",
        "author": "Tester",
        "price": "9.99",
        "genre": genre.pk,
    }
    payload.update(overrides)
    return payload


def image_upload(fmt="PNG", size=(10, 10), name=None):
    buffer = io.BytesIO()
    Image.new("RGB", size, "green").save(buffer, format=fmt)
    extension = {"PNG": ".png", "JPEG": ".jpg", "WEBP": ".webp"}[fmt]
    return SimpleUploadedFile(
        name or f"cover{extension}",
        buffer.getvalue(),
        content_type=f"image/{extension[1:]}",
    )


def storage_files(media_root):
    books_dir = media_root / "books"
    return list(books_dir.glob("*")) if books_dir.exists() else []


def test_oversized_file_is_rejected_before_image_parsing(
    admin_client, genre, media_root, monkeypatch
):
    def fail_if_parsed(*args, **kwargs):
        raise AssertionError("image parsed before the size check")

    monkeypatch.setattr(Image, "open", fail_if_parsed)
    upload = SimpleUploadedFile(
        "cover.png", b"x" * (1024 * 1024 + 1), content_type="image/png"
    )

    response = admin_client.post(
        ADMIN_BOOKS_URL, create_payload(genre, cover_image=upload), format="multipart"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["cover_image"] == [SIZE_MESSAGE]


def test_decompression_bomb_is_rejected(admin_client, genre, media_root, monkeypatch):
    monkeypatch.setattr(Image, "MAX_IMAGE_PIXELS", 100)
    upload = image_upload(size=(50, 50))

    response = admin_client.post(
        ADMIN_BOOKS_URL, create_payload(genre, cover_image=upload), format="multipart"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["cover_image"] == [INVALID_MESSAGE]
    assert not Book.objects.exists()
    assert storage_files(media_root) == []


def test_mislabeled_extension_is_normalized_to_real_format(admin_client, genre, media_root):
    upload = image_upload("JPEG", name="cover.png")

    response = admin_client.post(
        ADMIN_BOOKS_URL, create_payload(genre, cover_image=upload), format="multipart"
    )

    assert response.status_code == status.HTTP_201_CREATED
    saved = Book.objects.get(pk=response.data["id"])
    assert saved.cover_image.name.endswith(".jpg")
    assert not list((media_root / "books").glob("*.png"))


def test_svg_is_rejected(admin_client, genre, media_root):
    upload = SimpleUploadedFile(
        "cover.svg",
        b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>",
        content_type="image/svg+xml",
    )

    response = admin_client.post(
        ADMIN_BOOKS_URL, create_payload(genre, cover_image=upload), format="multipart"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["cover_image"] == [TYPE_MESSAGE]


@pytest.mark.parametrize("name", ["cover.txt", "cover.exe", "cover.php", "cover.html"])
def test_text_and_executable_payloads_are_rejected(admin_client, genre, media_root, name):
    upload = SimpleUploadedFile(name, b"MZ\x90\x00 not an image", content_type="text/plain")

    response = admin_client.post(
        ADMIN_BOOKS_URL, create_payload(genre, cover_image=upload), format="multipart"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["cover_image"] == [TYPE_MESSAGE]


def test_disguised_text_content_with_allowed_extension_is_rejected(
    admin_client, genre, media_root
):
    upload = SimpleUploadedFile(
        "cover.png", b"<html>not an image</html>", content_type="image/png"
    )

    response = admin_client.post(
        ADMIN_BOOKS_URL, create_payload(genre, cover_image=upload), format="multipart"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["cover_image"] == [INVALID_MESSAGE]


def test_oversized_dimensions_are_rejected(admin_client, genre, media_root):
    upload = image_upload(size=(6001, 1))

    response = admin_client.post(
        ADMIN_BOOKS_URL, create_payload(genre, cover_image=upload), format="multipart"
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "dimensions are too large" in response.data["fields"]["cover_image"][0]


def test_failed_update_keeps_original_cover_and_stores_nothing(
    admin_client, book, media_root
):
    created = admin_client.put(
        f"{ADMIN_BOOKS_URL}{book.pk}/",
        {
            "title": "Pride",
            "author": "Jane Austen",
            "price": "12.99",
            "genre": book.genre_id,
            "cover_image": image_upload(),
        },
        format="multipart",
    )
    assert created.status_code == status.HTTP_200_OK
    book.refresh_from_db()
    original = book.cover_image.name
    assert storage_files(media_root) == [media_root / original]
    original_bytes = (media_root / original).read_bytes()

    rejected = admin_client.put(
        f"{ADMIN_BOOKS_URL}{book.pk}/",
        {
            "title": "Pride",
            "author": "Jane Austen",
            "price": "not-a-price",
            "genre": book.genre_id,
            "cover_image": image_upload("WEBP"),
        },
        format="multipart",
    )

    assert rejected.status_code == status.HTTP_400_BAD_REQUEST
    book.refresh_from_db()
    assert book.cover_image.name == original
    assert (media_root / original).read_bytes() == original_bytes
    assert len(storage_files(media_root)) == 1


def test_database_failure_does_not_leave_orphan_upload(
    admin_client, genre, media_root, monkeypatch
):
    def boom(*args, **kwargs):
        raise RuntimeError("stock row failed")

    monkeypatch.setattr(Stock.objects, "create", boom)

    response = admin_client.post(
        ADMIN_BOOKS_URL,
        create_payload(genre, cover_image=image_upload()),
        format="multipart",
    )

    assert response.status_code == status.HTTP_500_INTERNAL_SERVER_ERROR
    assert response.data["code"] == "server_error"
    assert not Book.objects.exists()
    assert storage_files(media_root) == []
