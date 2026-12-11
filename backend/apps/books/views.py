"""Book views: public catalog (B1, B2) and admin management (B3–B5)."""

from django.db import transaction
from django.db.models import F, IntegerField, Q, Value
from django.db.models.functions import Coalesce
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from apps.books.models import Book
from apps.books.serializers import (
    AdminBookDetailSerializer,
    AdminBookSummarySerializer,
    BookDetailSerializer,
    BookSummarySerializer,
    BookWriteSerializer,
)
from apps.core.audit import log_admin_action
from apps.core.permissions import IsAdminRole
from apps.inventory.models import Stock

ORDERING_ALLOW_LIST = ("title", "-title", "price", "-price", "created_at")
TRUE_VALUES = ("true", "1")
FALSE_VALUES = ("false", "0")


def _books_with_stock(queryset=None):
    queryset = Book.objects.all() if queryset is None else queryset
    return queryset.select_related("genre").annotate(
        stock_quantity_annotated=Coalesce(
            F("stock__quantity"), Value(0), output_field=IntegerField()
        )
    )


class BookListAPIView(generics.ListAPIView):
    """Active books with search, genre filter, stock filter and ordering."""

    serializer_class = BookSummarySerializer
    permission_classes = [AllowAny]

    @extend_schema(
        parameters=[
            OpenApiParameter("search", str, description="Contains match on title or author."),
            OpenApiParameter("genre", int, description="Exact genre id; invalid ids return []."),
            OpenApiParameter("in_stock", bool, description="Only books with quantity > 0."),
            OpenApiParameter(
                "ordering",
                str,
                enum=list(ORDERING_ALLOW_LIST),
                description="Allow-listed ordering; anything else falls back to title.",
            ),
        ]
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        params = self.request.query_params
        queryset = _books_with_stock(Book.objects.filter(is_active=True))

        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(author__icontains=search))

        genre = params.get("genre")
        if genre not in (None, ""):
            try:
                genre_id = int(genre)
            except ValueError:
                return queryset.none()
            queryset = queryset.filter(genre_id=genre_id)

        in_stock = params.get("in_stock")
        if in_stock is not None:
            value = in_stock.strip().lower()
            if value in TRUE_VALUES:
                queryset = queryset.filter(stock_quantity_annotated__gt=0)
            elif value in FALSE_VALUES:
                queryset = queryset.filter(stock_quantity_annotated=0)

        ordering = params.get("ordering") or "title"
        if ordering not in ORDERING_ALLOW_LIST:
            ordering = "title"
        if ordering in ("title", "-title"):
            return queryset.order_by(ordering)
        return queryset.order_by(ordering, "title")


class BookDetailAPIView(generics.RetrieveAPIView):
    """Active book detail; archived or unknown books return 404."""

    serializer_class = BookDetailSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):
        return _books_with_stock(Book.objects.filter(is_active=True))


class AdminBookCreateAPIView(generics.ListCreateAPIView):
    """List active and archived books (Phase 13A) or create a book."""

    serializer_class = BookWriteSerializer
    permission_classes = [IsAdminRole]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_write"

    def get_serializer_class(self):
        if self.request.method == "GET":
            return AdminBookSummarySerializer
        return BookWriteSerializer

    def get_queryset(self):
        params = self.request.query_params
        queryset = _books_with_stock(Book.objects.all())

        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(Q(title__icontains=search) | Q(author__icontains=search))

        genre = params.get("genre")
        if genre not in (None, ""):
            try:
                genre_id = int(genre)
            except ValueError:
                return queryset.none()
            queryset = queryset.filter(genre_id=genre_id)

        return queryset.order_by("title", "id")

    def get_throttles(self):
        if self.request.method == "GET":
            return []
        return super().get_throttles()

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                book = serializer.save()
                # IM10: a freshly created book always starts with quantity 0.
                Stock.objects.create(book=book, quantity=0)
        except Exception:
            serializer.discard_new_cover()
            raise
        log_admin_action(request.user, "book.create", f"book:{book.pk}")
        output = BookDetailSerializer(book, context=self.get_serializer_context()).data
        return Response(output, status=201, headers=self.get_success_headers(output))


class AdminBookDetailAPIView(generics.RetrieveUpdateAPIView):
    """Read any book (Phase 13A), full update, or archive via DELETE."""

    queryset = Book.objects.all()
    serializer_class = BookWriteSerializer
    permission_classes = [IsAdminRole]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_write"
    http_method_names = ["get", "put", "delete"]

    def get_serializer_class(self):
        if self.request.method == "GET":
            return AdminBookDetailSerializer
        return BookWriteSerializer

    def get_queryset(self):
        return _books_with_stock(Book.objects.all())

    def get_throttles(self):
        if self.request.method == "GET":
            return []
        return super().get_throttles()

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                book = serializer.save()
        except Exception:
            serializer.discard_new_cover()
            raise
        serializer.delete_replaced_cover()
        log_admin_action(request.user, "book.update", f"book:{book.pk}")
        output = BookDetailSerializer(book, context=self.get_serializer_context()).data
        return Response(output)

    @extend_schema(request=None, responses={200: None})
    def delete(self, request, *args, **kwargs):
        book = self.get_object()
        outcome = "already_archived"
        if book.is_active:
            book.is_active = False
            book.save(update_fields=["is_active", "updated_at"])
            outcome = "archived"
        log_admin_action(request.user, "book.archive", f"book:{book.pk}", outcome=outcome)
        return Response({"detail": "Book archived."})
