"""Stock serializers: admin rows (S1–S3) and the absolute-set payload."""

from rest_framework import serializers

MAX_STOCK_QUANTITY = 1_000_000


class StockQuerySerializer(serializers.Serializer):
    """S1 query parameters; `low_stock` is a strict upper bound."""

    search = serializers.CharField(required=False, allow_blank=True)
    low_stock = serializers.IntegerField(
        required=False,
        min_value=0,
        max_value=MAX_STOCK_QUANTITY,
    )


class StockWriteSerializer(serializers.Serializer):
    """S3 payload: absolute whole-number quantity (fractions are rejected)."""

    quantity = serializers.IntegerField(
        min_value=0,
        max_value=MAX_STOCK_QUANTITY,
    )


class StockRowSerializer(serializers.Serializer):
    """S1/S2/S3 row; a missing stock row renders as a virtual zero (DEL-10)."""

    book_id = serializers.IntegerField(source="pk", read_only=True)
    title = serializers.CharField(read_only=True)
    author = serializers.CharField(read_only=True)
    quantity = serializers.IntegerField(source="stock_quantity_annotated", read_only=True)
    updated_at = serializers.DateTimeField(
        source="stock_updated_at",
        read_only=True,
        allow_null=True,
    )
    exists = serializers.SerializerMethodField()

    def get_exists(self, obj):
        return obj.stock_row_id is not None
