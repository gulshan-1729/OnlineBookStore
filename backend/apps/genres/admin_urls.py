"""Admin genre URLs."""

from django.urls import path

from apps.genres.views import AdminGenreCreateAPIView, AdminGenreDetailAPIView

app_name = "genres_admin"

urlpatterns = [
    path("", AdminGenreCreateAPIView.as_view(), name="genre-create"),
    path("<int:pk>/", AdminGenreDetailAPIView.as_view(), name="genre-detail"),
]
