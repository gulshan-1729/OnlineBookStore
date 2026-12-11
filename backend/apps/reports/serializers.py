"""Report query validation and response shapes (R1, admin dashboard)."""

from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from apps.orders.serializers import OrderSummarySerializer

MAX_RANGE_DAYS = 366


class TopSellingQuerySerializer(serializers.Serializer):
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)
    limit = serializers.IntegerField(required=False, min_value=1, max_value=50)

    def validate(self, attrs):
        today = timezone.now().date()
        start = attrs.get("start_date", today - timedelta(days=7))
        end = attrs.get("end_date", today)
        if end < start:
            raise serializers.ValidationError({"end_date": ["Must be on or after start_date."]})
        if (end - start).days > MAX_RANGE_DAYS:
            raise serializers.ValidationError({"end_date": ["Maximum range is 1 year."]})
        attrs["start_date"] = start
        attrs["end_date"] = end
        attrs.setdefault("limit", 5)
        return attrs


class TopSellingEntrySerializer(serializers.Serializer):
    book_id = serializers.IntegerField(source="book.pk")
    book_title = serializers.CharField(source="book.title")
    author = serializers.CharField(source="book.author")
    cover_image = serializers.SerializerMethodField()
    units_sold = serializers.IntegerField()

    def get_cover_image(self, entry):
        book = entry["book"]
        if not book.cover_image:
            return None
        url = book.cover_image.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url


class DashboardQuerySerializer(serializers.Serializer):
    """Dashboard sales-range query; defaults to the current UTC day and six prior days."""

    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)

    def validate(self, attrs):
        today = timezone.now().date()
        start = attrs.get("start_date", today - timedelta(days=6))
        end = attrs.get("end_date", today)
        if end < start:
            raise serializers.ValidationError({"end_date": ["Must be on or after start_date."]})
        if (end - start).days > MAX_RANGE_DAYS:
            raise serializers.ValidationError({"end_date": ["Maximum range is 1 year."]})
        attrs["start_date"] = start
        attrs["end_date"] = end
        return attrs


class DashboardStatsSerializer(serializers.Serializer):
    total_books = serializers.IntegerField()
    total_genres = serializers.IntegerField()
    total_orders = serializers.IntegerField()
    paid_revenue = serializers.DecimalField(max_digits=18, decimal_places=2)
    low_stock_books = serializers.IntegerField()
    out_of_stock_books = serializers.IntegerField()


class DashboardSalesPointSerializer(serializers.Serializer):
    date = serializers.DateField()
    revenue = serializers.DecimalField(max_digits=18, decimal_places=2)
    order_count = serializers.IntegerField()


class DashboardRecentOrderSerializer(OrderSummarySerializer):
    customer_name = serializers.CharField(read_only=True)
    customer_email = serializers.EmailField(read_only=True)


class DashboardStockAlertSerializer(serializers.Serializer):
    book_id = serializers.IntegerField()
    title = serializers.CharField()
    author = serializers.CharField()
    quantity = serializers.IntegerField()


class DashboardInventoryAlertsSerializer(serializers.Serializer):
    threshold = serializers.IntegerField()
    low_stock = DashboardStockAlertSerializer(many=True)
    out_of_stock = DashboardStockAlertSerializer(many=True)


class DashboardResponseSerializer(serializers.Serializer):
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    stats = DashboardStatsSerializer()
    sales_overview = DashboardSalesPointSerializer(many=True)
    recent_orders = DashboardRecentOrderSerializer(many=True)
    inventory_alerts = DashboardInventoryAlertsSerializer()