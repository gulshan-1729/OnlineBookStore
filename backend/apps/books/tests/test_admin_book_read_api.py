"""Admin book read API tests (Phase 13A)."""

import io
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework import status

from apps.books.models import Book
from apps.genres.models import Genre

pytestmark = pytest.mark.django_db

ADMIN_BOOKS_URL = "/api/v1/admin/books/"
PUBLIC_BOOKS_URL = "/api/v1/books/"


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


def image_upload():
    buffer = io.BytesIO()
    Image.new("RGB", (8, 8), "blue").save(buffer, format="PNG")
    return SimpleUploadedFile("cover.png", buffer.getvalue(), content_type="image/png")


def test_admin_list_includes_active_and_archived_books(admin_client, book, genre):
    archived = create_book(
        genre, title="Emma", author="Jane Austen", price=Decimal("8.50"), is_active=False
    )

    response = admin_client.get(ADMIN_BOOKS_URL)

    assert response.status_code == status.HTTP_200_OK
    assert response.data["count"] == 2
    rows = response.data["results"]
    assert [row["id"] for row in rows] == [archived.id, book.id]
    assert {row["id"]: row["is_active"] for row in rows} == {
        archived.id: False,
        book.id: True,
    }


def test_admin_list_entry_has_required_fields_and_cover_url(
    admin_client, book, stock, media_root
):
    with_cover = create_book(
        book.genre,
        title="Covered",
        author="Cover Author",
        cover_image=image_upload(),
    )

    response = admin_client.get(ADMIN_BOOKS_URL)

    assert response.status_code == status.HTTP_200_OK
    rows = {row["id"]: row for row in response.data["results"]}
    assert set(rows[book.id]) >= {
        "id",
        "title",
        "author",
        "price",
        "cover_image",
        "genre",
        "is_active",
    }
    assert rows[book.id]["price"] == "12.99"
    assert rows[book.id]["genre"] == {"id": book.genre_id, "name": "Romance"}
    assert rows[book.id]["cover_image"] is None
    assert rows[book.id]["is_active"] is True
    assert rows[with_cover.id]["cover_image"].startswith(
        "http://testserver/media/books/"
    )


def test_admin_list_paginates_with_existing_conventions(admin_client, book, genre):
    for index in range(12):
        create_book(genre, title=f"Book {index:03d}")

    first_page = admin_client.get(ADMIN_BOOKS_URL)
    second_page = admin_client.get(ADMIN_BOOKS_URL, {"page": 2})

    assert first_page.data["count"] == 13
    assert len(first_page.data["results"]) == 12
    assert "page=2" in first_page.data["next"]
    assert len(second_page.data["results"]) == 1


def test_admin_list_searches_title_and_author_including_archived(
    admin_client, book, genre
):
    create_book(genre, title="The Hobbit", author="J. R. R. Tolkien")
    create_book(genre, title="Emma", author="Jane Austen", is_active=False)

    by_title = admin_client.get(ADMIN_BOOKS_URL, {"search": "HOBBIT"})
    by_author = admin_client.get(ADMIN_BOOKS_URL, {"search": "austen"})

    assert [row["title"] for row in by_title.data["results"]] == ["The Hobbit"]
    assert [row["title"] for row in by_author.data["results"]] == [
        "Emma",
        "Pride and Prejudice",
    ]


def test_admin_list_filters_by_genre(admin_client, book, genre):
    mystery = Genre.objects.create(name="Mystery")
    create_book(mystery, title="The Moonstone", author="Wilkie Collins")

    filtered = admin_client.get(ADMIN_BOOKS_URL, {"genre": mystery.pk})
    non_numeric = admin_client.get(ADMIN_BOOKS_URL, {"genre": "abc"})
    unknown = admin_client.get(ADMIN_BOOKS_URL, {"genre": 999999})

    assert [row["title"] for row in filtered.data["results"]] == ["The Moonstone"]
    assert non_numeric.data["count"] == 0
    assert unknown.data["count"] == 0


def test_admin_detail_returns_active_book_for_the_edit_form(admin_client, book, stock):
    response = admin_client.get(admin_url(book.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["id"] == book.id
    assert response.data["title"] == "Pride and Prejudice"
    assert response.data["author"] == "Jane Austen"
    assert response.data["price"] == "12.99"
    assert response.data["genre"] == {"id": book.genre_id, "name": "Romance"}
    assert response.data["cover_image"] is None
    assert response.data["is_active"] is True
    assert response.data["created_at"] is not None
    assert response.data["updated_at"] is not None


def test_admin_detail_returns_archived_book(admin_client, book):
    book.is_active = False
    book.save(update_fields=["is_active"])

    response = admin_client.get(admin_url(book.id))

    assert response.status_code == status.HTTP_200_OK
    assert response.data["title"] == "Pride and Prejudice"
    assert response.data["is_active"] is False


def test_admin_detail_unknown_book_returns_404(admin_client):
    response = admin_client.get(admin_url(999999))

    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_anonymous_book_reads_are_rejected(api_client, book):
    list_response = api_client.get(ADMIN_BOOKS_URL)
    detail_response = api_client.get(admin_url(book.id))

    for response in (list_response, detail_response):
        assert response.status_code == status.HTTP_401_UNAUTHORIZED
        assert response.data["code"] == "not_authenticated"


def test_customer_book_reads_are_rejected(auth_client, book):
    list_response = auth_client.get(ADMIN_BOOKS_URL)
    detail_response = auth_client.get(admin_url(book.id))

    for response in (list_response, detail_response):
        assert response.status_code == status.HTTP_403_FORBIDDEN
        assert response.data["code"] == "permission_denied"


def test_public_catalog_still_hides_archived_books(api_client, admin_client, book):
    book.is_active = False
    book.save(update_fields=["is_active"])

    assert api_client.get(PUBLIC_BOOKS_URL).data["count"] == 0
    assert api_client.get(f"{PUBLIC_BOOKS_URL}{book.id}/").status_code == 404
    assert admin_client.get(admin_url(book.id)).status_code == 200
