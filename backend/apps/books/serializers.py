"""Book serializers: public read shapes and admin write payloads."""

from rest_framework import serializers

from apps.books.models import Book
from apps.core.validators import (
    CoverImageField,
    delete_cover_image,
    store_cover_image,
    validate_cover_image,
)
from apps.genres.serializers import GenreSerializer


class BookSummarySerializer(serializers.ModelSerializer):
    """Public list entry (B1) with string price and absolute cover URL."""

    cover_image = serializers.SerializerMethodField()
    genre = GenreSerializer(read_only=True)
    stock_quantity = serializers.SerializerMethodField()
    in_stock = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            "id",
            "title",
            "author",
            "price",
            "cover_image",
            "genre",
            "stock_quantity",
            "in_stock",
        ]
        read_only_fields = fields

    def get_cover_image(self, obj):
        if not obj.cover_image:
            return None
        url = obj.cover_image.url
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url

    def get_stock_quantity(self, obj):
        return getattr(obj, "stock_quantity_annotated", 0)

    def get_in_stock(self, obj):
        return self.get_stock_quantity(obj) > 0


class BookDetailSerializer(BookSummarySerializer):
    """Public detail entry (B2): summary plus timestamps."""

    class Meta(BookSummarySerializer.Meta):
        fields = [*BookSummarySerializer.Meta.fields, "created_at", "updated_at"]
        read_only_fields = fields


class AdminBookSummarySerializer(BookSummarySerializer):
    """Admin list entry (Phase 13A): summary fields plus archive status."""

    is_active = serializers.BooleanField(read_only=True)

    class Meta(BookSummarySerializer.Meta):
        fields = [*BookSummarySerializer.Meta.fields, "is_active"]


class AdminBookDetailSerializer(BookDetailSerializer):
    """Admin detail entry (Phase 13A): complete book data for the edit form."""

    is_active = serializers.BooleanField(read_only=True)

    class Meta(BookDetailSerializer.Meta):
        fields = [*BookDetailSerializer.Meta.fields, "is_active"]


class BookWriteSerializer(serializers.ModelSerializer):
    """Admin create/update payload (B3, B4); cover file is validated per D4."""

    cover_image = CoverImageField(
        required=False,
        allow_null=True,
        validators=[validate_cover_image],
    )

    class Meta:
        model = Book
        fields = ["title", "author", "price", "genre", "cover_image"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.stored_cover = None
        self.previous_cover = None

    @staticmethod
    def _store(upload):
        return store_cover_image(upload) if upload else None

    def create(self, validated_data):
        upload = validated_data.pop("cover_image", None)
        self.stored_cover = self._store(upload)
        if self.stored_cover:
            validated_data["cover_image"] = self.stored_cover
        return super().create(validated_data)

    def update(self, instance, validated_data):
        upload = validated_data.pop("cover_image", None)
        self.previous_cover = instance.cover_image.name or None
        self.stored_cover = self._store(upload)
        if self.stored_cover:
            validated_data["cover_image"] = self.stored_cover
        return super().update(instance, validated_data)

    def discard_new_cover(self):
        """Remove a freshly stored cover when the DB write failed."""
        if self.stored_cover:
            delete_cover_image(self.stored_cover)
            self.stored_cover = None

    def delete_replaced_cover(self):
        """Remove the previous cover only after the DB update succeeded."""
        if (
            self.stored_cover
            and self.previous_cover
            and self.previous_cover != self.stored_cover
        ):
            delete_cover_image(self.previous_cover)
