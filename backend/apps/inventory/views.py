"""Inventory views: admin stock list (S1), detail (S2) and absolute set (S3)."""

from django.db import transaction
from django.db.models import F, IntegerField, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.books.models import Book
from apps.core.audit import log_admin_action
from apps.core.permissions import IsAdminRole
from apps.inventory.models import Stock
from apps.inventory.serializers import (
    MAX_STOCK_QUANTITY,
    StockQuerySerializer,
    StockRowSerializer,
    StockWriteSerializer,
)


def _stock_books(queryset=None):
    """Books left-joined with stock so missing rows read as zero (DEL-10)."""
    queryset = Book.objects.all() if queryset is None else queryset
    return queryset.annotate(
        stock_quantity_annotated=Coalesce(
            F("stock__quantity"), Value(0), output_field=IntegerField()
        ),
        stock_updated_at=F("stock__updated_at"),
        stock_row_id=F("stock__id"),
    )


class AdminStockListAPIView(generics.ListAPIView):
    """S1: every book (active or archived) with its stock quantity."""

    serializer_class = StockRowSerializer
    permission_classes = [IsAdminRole]

    @extend_schema(
        parameters=[
            OpenApiParameter("search", str, description="Contains match on book title."),
            OpenApiParameter(
                "low_stock",
                int,
                description=f"Only books with quantity < threshold (0–{MAX_STOCK_QUANTITY}).",
            ),
        ]
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        params = StockQuerySerializer(data=self.request.query_params)
        params.is_valid(raise_exception=True)
        search = params.validated_data.get("search")
        low_stock = params.validated_data.get("low_stock")

        queryset = _stock_books()
        if search:
            queryset = queryset.filter(title__icontains=search)
        if low_stock is not None:
            queryset = queryset.filter(stock_quantity_annotated__lt=low_stock)
        return queryset.order_by("title", "id")


class AdminStockAPIView(APIView):
    """S2 read and S3 absolute set for one book's stock."""

    permission_classes = [IsAdminRole]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_write"

    def get(self, request, book_id):
        book = get_object_or_404(_stock_books(), pk=book_id)
        return Response(StockRowSerializer(book).data)

    def put(self, request, book_id):
        payload = StockWriteSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        quantity = payload.validated_data["quantity"]

        with transaction.atomic():
            # Lock the book first so concurrent creations of the same missing
            # stock row serialize; stock is always the last lock acquired.
            book = get_object_or_404(Book.objects.select_for_update(), pk=book_id)
            stock = Stock.objects.select_for_update().filter(book=book).first()
            if stock is None:
                Stock.objects.create(book=book, quantity=quantity)
            else:
                stock.quantity = quantity
                stock.save(update_fields=["quantity", "updated_at"])
            row = _stock_books(Book.objects.filter(pk=book.pk)).get()

        log_admin_action(
            request.user, "stock.set", f"book:{book.pk}", quantity=quantity
        )
        return Response(StockRowSerializer(row).data)
