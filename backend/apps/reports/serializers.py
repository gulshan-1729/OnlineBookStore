"""Report query validation and response shapes (R1)."""

from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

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