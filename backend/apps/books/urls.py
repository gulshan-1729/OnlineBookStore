"""Public book URLs."""

from django.urls import path

from apps.books.views import BookDetailAPIView, BookListAPIView

app_name = "books"

urlpatterns = [
    path("", BookListAPIView.as_view(), name="book-list"),
    path("<int:pk>/", BookDetailAPIView.as_view(), name="book-detail"),
]
