"""Genre views: public list (G1) and admin CRUD (G2–G4)."""

from django.db.models import Count, Q
from django.db.models.deletion import ProtectedError
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.throttling import ScopedRateThrottle

from apps.core.audit import log_admin_action
from apps.core.exceptions import Conflict
from apps.core.permissions import IsAdminRole
from apps.genres.models import Genre
from apps.genres.serializers import GenreListSerializer, GenreWriteSerializer


class GenreInUse(Conflict):
    """A genre still referenced by books cannot be deleted (D5)."""

    default_detail = "Genre has books."
    default_code = "genre_in_use"


class GenreListAPIView(generics.ListAPIView):
    """Public, unpaginated genre list ordered by name."""

    serializer_class = GenreListSerializer
    permission_classes = [AllowAny]
    pagination_class = None

    def get_queryset(self):
        return Genre.objects.annotate(
            book_count=Count("books", filter=Q(books__is_active=True))
        ).order_by("name")


class AdminGenreCreateAPIView(generics.CreateAPIView):
    """Create a genre."""

    queryset = Genre.objects.all()
    serializer_class = GenreWriteSerializer
    permission_classes = [IsAdminRole]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_write"

    def perform_create(self, serializer):
        genre = serializer.save()
        log_admin_action(self.request.user, "genre.create", f"genre:{genre.pk}")


class AdminGenreDetailAPIView(generics.UpdateAPIView, generics.DestroyAPIView):
    """Update or delete a genre; deletion is blocked while books reference it."""

    queryset = Genre.objects.all()
    serializer_class = GenreWriteSerializer
    permission_classes = [IsAdminRole]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_write"
    http_method_names = ["put", "delete"]

    def perform_update(self, serializer):
        genre = serializer.save()
        log_admin_action(self.request.user, "genre.update", f"genre:{genre.pk}")

    def perform_destroy(self, instance):
        target = f"genre:{instance.pk}"
        if instance.books.exists():
            log_admin_action(
                self.request.user, "genre.delete", target, outcome="blocked",
                reason="genre_in_use",
            )
            raise GenreInUse()
        try:
            instance.delete()
        except ProtectedError as exc:
            log_admin_action(
                self.request.user, "genre.delete", target, outcome="blocked",
                reason="protected",
            )
            raise GenreInUse() from exc
        log_admin_action(self.request.user, "genre.delete", target)
