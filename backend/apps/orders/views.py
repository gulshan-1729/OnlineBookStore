"""Order views: customer checkout/history/detail (O1–O3) and admin operations (AO1–AO5)."""

from datetime import date, datetime, time, timedelta
from datetime import timezone as dt_timezone

from django.db.models import Count, DecimalField, F, Q, Sum
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.core.permissions import IsAdminRole
from apps.core.throttling import OrderMutationRateThrottle
from apps.orders import services
from apps.orders.models import Order, OrderStatus
from apps.orders.serializers import (
    AdminOrderDetailSerializer,
    AdminOrderSummaryWithItemsSerializer,
    CheckoutSerializer,
    OrderDetailSerializer,
    OrderStatusCatalogSerializer,
    OrderSummarySerializer,
    PaymentUpdateSerializer,
    StatusUpdateSerializer,
)

TRUE_VALUES = ("true", "1")
FALSE_VALUES = ("false", "0")


def _annotated_orders(queryset):
    return queryset.select_related("status").annotate(
        item_count=Count("items"),
        total_quantity=Sum("items__quantity"),
        subtotal_annotated=Sum(
            F("items__unit_price") * F("items__quantity"),
            output_field=DecimalField(max_digits=14, decimal_places=2),
        ),
    )


class OrderListCreateAPIView(generics.ListCreateAPIView):
    """GET the caller's orders (newest first); POST runs checkout."""

    permission_classes = [IsAuthenticated]
    serializer_class = OrderSummarySerializer
    throttle_classes = [OrderMutationRateThrottle]
    throttle_scope = "order"

    def get_queryset(self):
        return _annotated_orders(Order.objects.filter(user=self.request.user)).order_by(
            "-created_at", "-id"
        )

    def create(self, request, *args, **kwargs):
        serializer = CheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order = services.checkout(request.user, serializer.validated_data)
        except services.InsufficientStock as exc:
            return Response(
                {
                    "detail": "Insufficient stock.",
                    "code": "insufficient_stock",
                    "fields": {"items": exc.shortages},
                },
                status=status.HTTP_409_CONFLICT,
            )

        output = OrderDetailSerializer(order, context=self.get_serializer_context()).data
        return Response(output, status=status.HTTP_201_CREATED)


class OrderDetailAPIView(generics.RetrieveAPIView):
    """Full order for its owner (or an admin); anyone else gets 404."""

    permission_classes = [IsAuthenticated]
    serializer_class = OrderDetailSerializer

    def get_queryset(self):
        queryset = Order.objects.select_related("status").prefetch_related("items")
        if self.request.user.role == User.Role.ADMIN:
            return queryset
        return queryset.filter(user=self.request.user)


def _parse_date(params, name):
    raw = params.get(name)
    if raw in (None, ""):
        return None
    try:
        return date.fromisoformat(raw.strip())
    except ValueError:
        raise ValidationError({name: ["Invalid ISO date (YYYY-MM-DD)."]}) from None


class AdminOrderListAPIView(generics.ListAPIView):
    """AO1: all orders with status/payment/search/date filters (Admin only)."""

    permission_classes = [IsAdminRole]
    serializer_class = OrderSummarySerializer

    def get_serializer_class(self):
        if self.request.query_params.get("expand") == "items":
            return AdminOrderSummaryWithItemsSerializer
        return OrderSummarySerializer

    def get_queryset(self):
        params = self.request.query_params
        queryset = _annotated_orders(Order.objects.all())

        status_param = params.get("status", "").strip()
        if status_param:
            lookup = (
                {"status_id": int(status_param)}
                if status_param.isdigit()
                else {"status__code": status_param.upper()}
            )
            queryset = queryset.filter(**lookup)

        is_paid = params.get("is_paid")
        if is_paid is not None:
            value = is_paid.strip().lower()
            if value in TRUE_VALUES:
                queryset = queryset.filter(is_paid=True)
            elif value in FALSE_VALUES:
                queryset = queryset.filter(is_paid=False)

        search = params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(order_number__icontains=search)
                | Q(customer_name__icontains=search)
                | Q(customer_email__icontains=search)
                | Q(customer_phone__icontains=search)
            )

        date_from = _parse_date(params, "date_from")
        if date_from is not None:
            queryset = queryset.filter(
                created_at__gte=datetime.combine(date_from, time.min, tzinfo=dt_timezone.utc)
            )
        date_to = _parse_date(params, "date_to")
        if date_to is not None:
            queryset = queryset.filter(
                created_at__lt=datetime.combine(
                    date_to + timedelta(days=1), time.min, tzinfo=dt_timezone.utc
                )
            )

        if params.get("expand") == "items":
            queryset = queryset.prefetch_related("items")
        return queryset.order_by("-created_at", "-id")


class AdminOrderDetailAPIView(generics.RetrieveAPIView):
    """AO2: full order detail including paid_at/restocked_at (Admin only)."""

    permission_classes = [IsAdminRole]
    serializer_class = AdminOrderDetailSerializer
    queryset = Order.objects.select_related("status").prefetch_related("items")


class AdminOrderStatusUpdateAPIView(APIView):
    """AO3: one D13-governed status transition, with D11 restock (Admin only)."""

    permission_classes = [IsAdminRole]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_write"

    def patch(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        serializer = StatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order = services.update_status(order, serializer.validated_data["status"], request.user)
        except services.InvalidStatusTransition as exc:
            return Response(
                {
                    "detail": "Invalid status transition.",
                    "code": "invalid_status_transition",
                    "fields": {"allowed": exc.allowed},
                },
                status=status.HTTP_409_CONFLICT,
            )
        return Response(AdminOrderDetailSerializer(order).data)


class AdminOrderPaymentUpdateAPIView(APIView):
    """AO4: explicit payment flag update with paid_at maintenance (Admin only)."""

    permission_classes = [IsAdminRole]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "admin_write"

    def patch(self, request, pk):
        order = get_object_or_404(Order, pk=pk)
        serializer = PaymentUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = services.update_payment(order, serializer.validated_data["is_paid"], request.user)
        return Response(AdminOrderDetailSerializer(order).data)


class AdminOrderStatusListAPIView(generics.ListAPIView):
    """AO5: the seeded status catalog (Admin only)."""

    permission_classes = [IsAdminRole]
    serializer_class = OrderStatusCatalogSerializer
    queryset = OrderStatus.objects.all()
    pagination_class = None
