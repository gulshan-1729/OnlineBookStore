"""Admin book URLs."""

from django.urls import path

from apps.books.views import AdminBookCreateAPIView, AdminBookDetailAPIView

app_name = "books_admin"

urlpatterns = [
    path("", AdminBookCreateAPIView.as_view(), name="book-create"),
    path("<int:pk>/", AdminBookDetailAPIView.as_view(), name="book-detail"),
]
