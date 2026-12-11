"""Order serializers: checkout input, customer reads (O1–O3), admin shapes (AO1–AO5)."""

from decimal import Decimal

from rest_framework import serializers

from apps.orders.models import Order, OrderItem, OrderStatus

ZERO = Decimal("0.00")


class CheckoutSerializer(serializers.Serializer):
    """O1 payload; identity comes from the authenticated user, never the body."""

    customer_name = serializers.CharField(max_length=100)
    customer_email = serializers.EmailField(max_length=254)
    customer_phone = serializers.CharField(max_length=20)
    shipping_address = serializers.CharField(max_length=500)
    payment_method = serializers.ChoiceField(choices=Order.PaymentMethod.choices)


class OrderStatusSerializer(serializers.Serializer):
    id = serializers.IntegerField(read_only=True)
    name = serializers.CharField(read_only=True)
    code = serializers.CharField(read_only=True)


class OrderSummarySerializer(serializers.Serializer):
    """O2 list entry; counts/totals come from queryset annotations."""

    id = serializers.IntegerField(read_only=True)
    order_number = serializers.CharField(read_only=True)
    status = OrderStatusSerializer(read_only=True)
    is_paid = serializers.BooleanField(read_only=True)
    payment_method = serializers.CharField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    item_count = serializers.IntegerField(read_only=True)
    total_quantity = serializers.IntegerField(read_only=True)
    subtotal = serializers.SerializerMethodField()

    def get_subtotal(self, order):
        return f"{order.subtotal_annotated or ZERO:.2f}"


class OrderItemSerializer(serializers.ModelSerializer):
    line_total = serializers.SerializerMethodField()

    class Meta:
        model = OrderItem
        fields = [
            "book_id",
            "book_title",
            "book_author",
            "quantity",
            "unit_price",
            "line_total",
        ]
        read_only_fields = fields

    def get_line_total(self, item):
        return f"{item.unit_price * item.quantity:.2f}"


class OrderDetailSerializer(serializers.Serializer):
    """O3 / O1 response: full order with item snapshots and derived totals."""

    id = serializers.IntegerField(read_only=True)
    order_number = serializers.CharField(read_only=True)
    status = OrderStatusSerializer(read_only=True)
    is_paid = serializers.BooleanField(read_only=True)
    payment_method = serializers.CharField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    customer_name = serializers.CharField(read_only=True)
    customer_email = serializers.CharField(read_only=True)
    customer_phone = serializers.CharField(read_only=True)
    shipping_address = serializers.CharField(read_only=True)
    subtotal = serializers.SerializerMethodField()
    items = serializers.SerializerMethodField()

    def get_subtotal(self, order):
        subtotal = sum(
            (item.unit_price * item.quantity for item in order.items.all()), ZERO
        )
        return f"{subtotal:.2f}"

    def get_items(self, order):
        return OrderItemSerializer(order.items.all(), many=True).data


class AdminOrderSummaryWithItemsSerializer(OrderSummarySerializer):
    """AO1 entry when `expand=items` is requested."""

    items = serializers.SerializerMethodField()

    def get_items(self, order):
        return OrderItemSerializer(order.items.all(), many=True).data


class AdminOrderDetailSerializer(OrderDetailSerializer):
    """AO2/AO3/AO4 response: customer detail plus the payment/restock audit fields."""

    paid_at = serializers.DateTimeField(read_only=True, allow_null=True)
    restocked_at = serializers.DateTimeField(read_only=True, allow_null=True)


class OrderStatusCatalogSerializer(serializers.ModelSerializer):
    """AO5 entry."""

    class Meta:
        model = OrderStatus
        fields = ["id", "name", "code", "sort_order"]
        read_only_fields = fields


class StatusUpdateSerializer(serializers.Serializer):
    """AO3 payload: a status code (e.g. SHIPPED) or numeric status id."""

    status = serializers.CharField()

    def validate_status(self, value):
        value = value.strip()
        lookup = {"pk": int(value)} if value.isdigit() else {"code": value.upper()}
        try:
            return OrderStatus.objects.get(**lookup)
        except OrderStatus.DoesNotExist:
            raise serializers.ValidationError("Unknown status.") from None


class PaymentUpdateSerializer(serializers.Serializer):
    """AO4 payload: an explicit boolean, never a toggle."""

    is_paid = serializers.BooleanField()
