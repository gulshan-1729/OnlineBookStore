"""Book API tests: public catalog (B1, B2) and admin management (B3–B5)."""

import io
import re
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework import status

from apps.books.models import Book
from apps.genres.models import Genre

pytestmark = pytest.mark.django_db

BOOKS_URL = "/api/v1/books/"
ADMIN_BOOKS_URL = "/api/v1/admin/books/"


def detail_url(book_id):
    return f"{BOOKS_URL}{book_id}/"


def admin_url(book_id):
    return f"{ADMIN_BOOKS_URL}{book_id}/"


def create_book(genre, **overrides):
    data = {
        "title": "Untitled",
        "author": "Anon",
        "price": Decimal("5.00"),
        "genre": genre,
    }
    data.update(overrides)
    return Book.objects.create(**data)


def image_upload(fmt="PNG", size=(8, 8), name=None):
    buffer = io.BytesIO()
    Image.new("RGB", size, "blue").save(buffer, format=fmt)
    extension = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}[fmt]
    return SimpleUploadedFile(
        name or f"cover.{extension}",
        buffer.getvalue(),
        content_type=f"image/{fmt.lower()}",
    )


def create_payload(genre, **overrides):
    payload = {
        "title": "Dune",
        "author": "Frank Herbert",
        "price": "19.99",
        "genre": genre.id,
    }
    payload.update(overrides)
    return payload


# --- Public list (B1) ------------------------------------------------------


def test_public_list_returns_catalog_shape(api_client, book, stock):
    response = api_client.get(BOOKS_URL)

    assert response.status_code == status.HTTP_200_OK
    assert response.data["count"] == 1
    assert response.data["next"] is None
    assert response.data["previous"] is None
    assert response.data["results"] == [
        {
            "id": book.id,
            "title": "Pride and Prejudice",
            "author": "Jane Austen",
            "price": "12.99",
            "cover_image": None,
            "genre": {"id": book.genre_id, "name": "Romance"},
            "stock_quantity": 10,
            "in_stock": True,
        }
    ]


def test_book_without_stock_row_reports_zero(api_client, book):
    response = api_client.get(BOOKS_URL)

    item = response.data["results"][0]
    assert item["stock_quantity"] == 0
    assert item["in_stock"] is False


def test_search_matches_title_and_author_case_insensitively(api_client, book, genre):
    create_book(genre, title="Emma", author="Jane Austen")
    create_book(genre, title="The Hobbit", author="J. R. R. Tolkien")

    by_title = api_client.get(BOOKS_URL, {"search": "PRIDE"})
    by_author = api_client.get(BOOKS_URL, {"search": "austen"})

    assert by_title.data["count"] == 1
    assert by_title.data["results"][0]["title"] == "Pride and Prejudice"
    assert by_author.data["count"] == 2


def test_inactive_books_are_hidden_from_public_endpoints(api_client, book):
    book.is_active = False
    book.save(update_fields=["is_active"])

    listing = api_client.get(BOOKS_URL, {"search": "pride"})
    detail = api_client.get(detail_url(book.id))

    assert listing.data["count"] == 0
    assert detail.status_code == status.HTTP_404_NOT_FOUND


def test_genre_filter_is_exact_and_invalid_values_return_empty(api_client, book, genre):
    other_genre = Genre.objects.create(name="Mystery")
    mystery = create_book(other_genre, title="The Moonstone", author="Wilkie Collins")

    filtered = api_client.get(BOOKS_URL, {"genre": other_genre.id})
    non_numeric = api_client.get(BOOKS_URL, {"genre": "abc"})
    unknown = api_client.get(BOOKS_URL, {"genre": 999999})

    assert [row["id"] for row in filtered.data["results"]] == [mystery.id]
    assert non_numeric.data["count"] == 0
    assert unknown.data["count"] == 0


def test_in_stock_filter(api_client, book, stock, genre):
    create_book(genre, title="No Stock Book")

    in_stock = api_client.get(BOOKS_URL, {"in_stock": "true"})
    out_of_stock = api_client.get(BOOKS_URL, {"in_stock": "false"})

    assert [row["title"] for row in in_stock.data["results"]] == ["Pride and Prejudice"]
    assert [row["title"] for row in out_of_stock.data["results"]] == ["No Stock Book"]


def test_ordering_allow_list(api_client, book, genre):
    create_book(genre, title="Cheap Book", price=Decimal("5.00"))
    create_book(genre, title="Expensive Book", price=Decimal("99.00"))

    ascending = api_client.get(BOOKS_URL, {"ordering": "price"})
    descending = api_client.get(BOOKS_URL, {"ordering": "-price"})
    by_title = api_client.get(BOOKS_URL, {"ordering": "-title"})
    invalid = api_client.get(BOOKS_URL, {"ordering": "id; DROP TABLE"})

    assert [row["title"] for row in ascending.data["results"]] == [
        "Cheap Book",
        "Pride and Prejudice",
        "Expensive Book",
    ]
    assert descending.data["results"][0]["title"] == "Expensive Book"
    assert by_title.data["results"][0]["title"] == "Pride and Prejudice"
    assert [row["title"] for row in invalid.data["results"]] == [
        "Cheap Book",
        "Expensive Book",
        "Pride and Prejudice",
    ]


def test_pagination_defaults_and_page_size_cap(api_client, genre):
    for index in range(51):
        create_book(genre, title=f"Book {index:03d}")

    first_page = api_client.get(BOOKS_URL)
    second_page = api_client.get(BOOKS_URL, {"page": 2})
    capped = api_client.get(BOOKS_URL, {"page_size": 999})

    assert first_page.data["count"] == 51
    assert len(first_page.data["results"]) == 12
    assert "page=2" in first_page.data["next"]
    assert len(second_page.data["results"]) == 12
    assert len(capped.data["results"]) == 50


# --- Public detail (B2) ----------------------------------------------------


def test_public_detail_includes_timestamps(api_client, book, stock):
    response = api_client.get(detail_url(book.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["price"] == "12.99"
    assert response.data["created_at"] is not None
    assert response.data["updated_at"] is not None


def test_public_detail_unknown_id_returns_404(api_client):
    response = api_client.get(detail_url(999999))

    assert response.status_code == status.HTTP_404_NOT_FOUND


# --- Admin create / update (B3, B4) ---------------------------------------


def test_admin_create_book_with_cover(admin_client, genre, media_root):
    response = admin_client.post(
        ADMIN_BOOKS_URL,
        create_payload(genre, cover_image=image_upload()),
        format="multipart",
    )

    assert response.status_code == status.HTTP_201_CREATED
    assert response.data["title"] == "Dune"
    assert response.data["price"] == "19.99"
    assert response.data["stock_quantity"] == 0
    assert response.data["in_stock"] is False
    assert response.data["cover_image"].startswith("http://testserver/media/books/")

    saved = Book.objects.get(pk=response.data["id"])
    assert re.fullmatch(r"books/[0-9a-f]{32}\.png", saved.cover_image.name)
    assert (media_root / saved.cover_image.name).exists()

    detail = admin_client.get(detail_url(saved.id))
    assert detail.data["cover_image"] == response.data["cover_image"]


def test_admin_create_book_without_cover(admin_client, genre):
    response = admin_client.post(ADMIN_BOOKS_URL, create_payload(genre), format="multipart")

    assert response.status_code == status.HTTP_201_CREATED
    assert response.data["cover_image"] is None


@pytest.mark.parametrize("fmt", ["JPEG", "WEBP"])
def test_admin_create_accepts_allowed_image_formats(admin_client, genre, media_root, fmt):
    response = admin_client.post(
        ADMIN_BOOKS_URL,
        create_payload(genre, cover_image=image_upload(fmt)),
        format="multipart",
    )

    assert response.status_code == status.HTTP_201_CREATED
    saved = Book.objects.get(pk=response.data["id"])
    assert saved.cover_image.name.endswith({"JPEG": ".jpg", "WEBP": ".webp"}[fmt])


def test_admin_create_rejects_unsupported_image_type(admin_client, genre, media_root):
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8), "blue").save(buffer, format="GIF")
    upload = SimpleUploadedFile("cover.gif", buffer.getvalue(), content_type="image/gif")

    response = admin_client.post(
        ADMIN_BOOKS_URL,
        create_payload(genre, cover_image=upload),
        format="multipart",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["cover_image"] == ["Unsupported image type."]
    assert not Book.objects.exists()
    assert list(media_root.rglob("*")) == []


def test_admin_create_rejects_oversized_image(admin_client, genre, media_root):
    upload = SimpleUploadedFile("cover.png", b"x" * (1024 * 1024 + 1), content_type="image/png")

    response = admin_client.post(
        ADMIN_BOOKS_URL,
        create_payload(genre, cover_image=upload),
        format="multipart",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["cover_image"] == [
        "Image file is too large (maximum 1 MB)."
    ]


def test_admin_create_rejects_corrupted_image(admin_client, genre, media_root):
    upload = SimpleUploadedFile("cover.png", b"not an image", content_type="image/png")

    response = admin_client.post(
        ADMIN_BOOKS_URL,
        create_payload(genre, cover_image=upload),
        format="multipart",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "cover_image" in response.data["fields"]


def test_admin_create_rejects_huge_dimensions(admin_client, genre, media_root):
    upload = image_upload(size=(6001, 10))

    response = admin_client.post(
        ADMIN_BOOKS_URL,
        create_payload(genre, cover_image=upload),
        format="multipart",
    )

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "dimensions are too large" in response.data["fields"]["cover_image"][0]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("price", "-1.00"),
        ("price", "9.999"),
        ("price", "100000000.00"),
        ("price", "not-a-number"),
        ("title", "t" * 201),
        ("author", "a" * 151),
        ("genre", 999999),
    ],
)
def test_admin_create_validates_fields(admin_client, genre, field, value):
    payload = create_payload(genre)
    payload[field] = value

    response = admin_client.post(ADMIN_BOOKS_URL, payload, format="multipart")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert field in response.data["fields"]


def test_admin_update_replaces_cover_and_deletes_old_file(admin_client, book, media_root):
    first = admin_client.put(
        admin_url(book.id),
        {"title": "Pride", "author": "Jane Austen", "price": "12.99", "genre": book.genre_id,
         "cover_image": image_upload()},
        format="multipart",
    )
    assert first.status_code == status.HTTP_200_OK
    book.refresh_from_db()
    old_name = book.cover_image.name
    assert (media_root / old_name).exists()

    second = admin_client.put(
        admin_url(book.id),
        {"title": "Pride", "author": "Jane Austen", "price": "13.50", "genre": book.genre_id,
         "cover_image": image_upload()},
        format="multipart",
    )

    assert second.status_code == status.HTTP_200_OK
    assert second.data["price"] == "13.50"
    book.refresh_from_db()
    assert book.cover_image.name != old_name
    assert not (media_root / old_name).exists()
    assert (media_root / book.cover_image.name).exists()


def test_admin_update_without_cover_keeps_existing_file(admin_client, book, media_root):
    admin_client.put(
        admin_url(book.id),
        {"title": "Pride", "author": "Jane Austen", "price": "12.99", "genre": book.genre_id,
         "cover_image": image_upload()},
        format="multipart",
    )
    book.refresh_from_db()
    cover_name = book.cover_image.name

    response = admin_client.put(
        admin_url(book.id),
        {"title": "Pride and Prejudice", "author": "Jane Austen", "price": "11.00",
         "genre": book.genre_id},
        format="multipart",
    )

    assert response.status_code == status.HTTP_200_OK
    book.refresh_from_db()
    assert book.cover_image.name == cover_name
    assert (media_root / cover_name).exists()


def test_admin_update_requires_full_payload(admin_client, book):
    response = admin_client.put(admin_url(book.id), {"title": "Only Title"}, format="multipart")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert {"author", "price", "genre"} <= set(response.data["fields"])


def test_admin_update_unknown_book_returns_404(admin_client, genre):
    response = admin_client.put(
        admin_url(999999), create_payload(genre), format="multipart"
    )

    assert response.status_code == status.HTTP_404_NOT_FOUND


# --- Admin archive (B5) ----------------------------------------------------


def test_admin_delete_archives_book(admin_client, book):
    response = admin_client.delete(admin_url(book.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data == {"detail": "Book archived."}
    book.refresh_from_db()
    assert book.is_active is False
    assert Book.objects.filter(pk=book.id).exists()
    assert admin_client.get(BOOKS_URL).data["count"] == 0


def test_admin_delete_is_idempotent_for_archived_book(admin_client, book):
    admin_client.delete(admin_url(book.id))
    response = admin_client.delete(admin_url(book.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data == {"detail": "Book archived."}


def test_admin_delete_unknown_book_returns_404(admin_client):
    response = admin_client.delete(admin_url(999999))

    assert response.status_code == status.HTTP_404_NOT_FOUND


# --- Permission matrix -----------------------------------------------------


def test_customer_cannot_manage_books(auth_client, book, genre):
    create = auth_client.post(ADMIN_BOOKS_URL, create_payload(genre), format="multipart")
    update = auth_client.put(admin_url(book.id), create_payload(genre), format="multipart")
    delete = auth_client.delete(admin_url(book.id))

    for response in (create, update, delete):
        assert response.status_code == status.HTTP_403_FORBIDDEN
        assert response.data["detail"] == "Administrator access required."
    book.refresh_from_db()
    assert book.is_active is True


def test_anonymous_cannot_manage_books(api_client, book, genre):
    create = api_client.post(ADMIN_BOOKS_URL, create_payload(genre), format="multipart")
    update = api_client.put(admin_url(book.id), create_payload(genre), format="multipart")
    delete = api_client.delete(admin_url(book.id))

    for response in (create, update, delete):
        assert response.status_code == status.HTTP_401_UNAUTHORIZED
