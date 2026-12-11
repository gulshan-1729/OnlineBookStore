"""Genre serializers."""

from rest_framework import serializers
from rest_framework.validators import UniqueValidator

from apps.genres.models import Genre


class GenreSerializer(serializers.ModelSerializer):
    """Minimal genre representation embedded in book payloads."""

    class Meta:
        model = Genre
        fields = ["id", "name"]
        read_only_fields = ["id"]


class GenreListSerializer(GenreSerializer):
    """Public genre list entry with the active book count (G1)."""

    book_count = serializers.IntegerField(read_only=True)

    class Meta(GenreSerializer.Meta):
        fields = ["id", "name", "book_count"]


class GenreWriteSerializer(serializers.ModelSerializer):
    """Admin create/update payload (G2, G3)."""

    name = serializers.CharField(
        max_length=40,
        validators=[
            UniqueValidator(
                queryset=Genre.objects.all(),
                message="A genre with this name already exists.",
            )
        ],
    )

    class Meta:
        model = Genre
        fields = ["id", "name"]
        read_only_fields = ["id"]
