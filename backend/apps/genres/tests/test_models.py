"""Genre model tests."""

import pytest
from django.db import IntegrityError, transaction
from django.db.models import ProtectedError

from apps.genres.models import Genre


@pytest.mark.django_db
def test_genre_name_is_unique():
    Genre.objects.create(name="Romance")

    with pytest.raises(IntegrityError), transaction.atomic():
        Genre.objects.create(name="Romance")


@pytest.mark.django_db
def test_genre_str(genre):
    assert str(genre) == "Romance"


@pytest.mark.django_db
def test_genre_with_books_cannot_be_deleted(book):
    with pytest.raises(ProtectedError):
        book.genre.delete()

    assert Genre.objects.filter(pk=book.genre_id).exists()
