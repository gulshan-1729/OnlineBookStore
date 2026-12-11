"""Genre API tests (G1–G4)."""

from decimal import Decimal

import pytest
from rest_framework import status

from apps.books.models import Book
from apps.genres.models import Genre

pytestmark = pytest.mark.django_db

GENRES_URL = "/api/v1/genres/"
ADMIN_GENRES_URL = "/api/v1/admin/genres/"


def admin_url(genre_id):
    return f"{ADMIN_GENRES_URL}{genre_id}/"


def test_public_list_includes_active_book_counts(api_client, genre, book):
    archived_genre = Genre.objects.create(name="Mystery")
    Book.objects.create(
        title="Old Case",
        author="A. Writer",
        price=Decimal("5.00"),
        genre=archived_genre,
        is_active=False,
    )

    response = api_client.get(GENRES_URL)

    assert response.status_code == status.HTTP_200_OK
    payload = {row["name"]: row for row in response.data}
    assert payload["Romance"] == {"id": genre.id, "name": "Romance", "book_count": 1}
    assert payload["Mystery"]["book_count"] == 0


def test_public_list_is_sorted_by_name(api_client, genre):
    Genre.objects.create(name="Adventure")

    response = api_client.get(GENRES_URL)

    assert [row["name"] for row in response.data] == ["Adventure", "Romance"]


def test_admin_create_genre(admin_client):
    response = admin_client.post(ADMIN_GENRES_URL, {"name": "Science Fiction"}, format="json")

    assert response.status_code == status.HTTP_201_CREATED
    assert response.data["name"] == "Science Fiction"
    assert Genre.objects.filter(name="Science Fiction").exists()


@pytest.mark.parametrize("name", ["", "   ", "x" * 41])
def test_admin_create_rejects_invalid_name(admin_client, name):
    response = admin_client.post(ADMIN_GENRES_URL, {"name": name}, format="json")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert "name" in response.data["fields"]


def test_admin_create_rejects_duplicate_name(admin_client, genre):
    response = admin_client.post(ADMIN_GENRES_URL, {"name": genre.name}, format="json")

    assert response.status_code == status.HTTP_400_BAD_REQUEST
    assert response.data["fields"]["name"] == ["A genre with this name already exists."]


def test_admin_update_genre(admin_client, genre):
    response = admin_client.put(admin_url(genre.id), {"name": "Historical Romance"}, format="json")

    assert response.status_code == status.HTTP_200_OK
    assert response.data == {"id": genre.id, "name": "Historical Romance"}
    genre.refresh_from_db()
    assert genre.name == "Historical Romance"


def test_admin_update_unknown_genre_returns_404(admin_client):
    response = admin_client.put(admin_url(999), {"name": "Ghost"}, format="json")

    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_admin_delete_unreferenced_genre(admin_client):
    genre = Genre.objects.create(name="Poetry")

    response = admin_client.delete(admin_url(genre.id))

    assert response.status_code == status.HTTP_204_NO_CONTENT
    assert not Genre.objects.filter(pk=genre.id).exists()


def test_admin_delete_referenced_genre_returns_409(admin_client, genre, book):
    response = admin_client.delete(admin_url(genre.id))

    assert response.status_code == status.HTTP_409_CONFLICT
    assert response.data == {"detail": "Genre has books.", "code": "genre_in_use"}
    assert Genre.objects.filter(pk=genre.id).exists()


def test_admin_delete_referenced_by_archived_book_returns_409(admin_client, book):
    book.is_active = False
    book.save(update_fields=["is_active"])

    response = admin_client.delete(admin_url(book.genre_id))

    assert response.status_code == status.HTTP_409_CONFLICT


def test_customer_cannot_manage_genres(auth_client, genre):
    create = auth_client.post(ADMIN_GENRES_URL, {"name": "Blocked"}, format="json")
    update = auth_client.put(admin_url(genre.id), {"name": "Blocked"}, format="json")
    delete = auth_client.delete(admin_url(genre.id))

    for response in (create, update, delete):
        assert response.status_code == status.HTTP_403_FORBIDDEN
        assert response.data["detail"] == "Administrator access required."


def test_anonymous_cannot_manage_genres(api_client, genre):
    create = api_client.post(ADMIN_GENRES_URL, {"name": "Blocked"}, format="json")
    update = api_client.put(admin_url(genre.id), {"name": "Blocked"}, format="json")
    delete = api_client.delete(admin_url(genre.id))

    for response in (create, update, delete):
        assert response.status_code == status.HTTP_401_UNAUTHORIZED
