"""Public genre URLs."""

from django.urls import path

from apps.genres.views import GenreListAPIView

app_name = "genres"

urlpatterns = [
    path("", GenreListAPIView.as_view(), name="genre-list"),
]
