"""Cover image validation and normalization (D4)."""

import io
import uuid
from pathlib import Path

from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers
from rest_framework.exceptions import ValidationError

MAX_COVER_IMAGE_BYTES = 1024 * 1024
MAX_COVER_IMAGE_DIMENSION = 6000
COVER_IMAGE_DIRECTORY = "books/"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_FORMATS = {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}


class CoverImageField(serializers.ImageField):
    """Image field that rejects oversized/unsupported uploads before any parsing."""

    default_error_messages = {"invalid_image": "Upload a valid image."}

    def to_internal_value(self, data):
        if getattr(data, "size", 0) > MAX_COVER_IMAGE_BYTES:
            raise ValidationError("Image file is too large (maximum 1 MB).")
        extension = Path(getattr(data, "name", "") or "").suffix.lower()
        if extension not in ALLOWED_EXTENSIONS:
            raise ValidationError("Unsupported image type.")
        return super().to_internal_value(data)


def _open_verified(upload):
    upload.seek(0)
    try:
        with Image.open(upload) as image:
            image.verify()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValidationError("Upload a valid image.") from exc
    finally:
        upload.seek(0)


def validate_cover_image(upload):
    """Enforce the D4 allow-list: type, format, 1 MB size and dimension caps."""
    extension = Path(upload.name or "").suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise ValidationError("Unsupported image type.")
    if upload.size > MAX_COVER_IMAGE_BYTES:
        raise ValidationError("Image file is too large (maximum 1 MB).")

    _open_verified(upload)

    upload.seek(0)
    try:
        with Image.open(upload) as image:
            image.load()
            image_format = image.format
            width, height = image.size
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise ValidationError("Upload a valid image.") from exc
    finally:
        upload.seek(0)

    if image_format not in ALLOWED_FORMATS:
        raise ValidationError("Unsupported image type.")
    if width > MAX_COVER_IMAGE_DIMENSION or height > MAX_COVER_IMAGE_DIMENSION:
        raise ValidationError(
            "Image dimensions are too large (maximum "
            f"{MAX_COVER_IMAGE_DIMENSION} x {MAX_COVER_IMAGE_DIMENSION} pixels)."
        )


def prepare_cover_image(upload):
    """Re-encode to strip EXIF/metadata and return content with a UUID filename."""
    upload.seek(0)
    try:
        with Image.open(upload) as image:
            image.load()
            image_format = image.format
            if image_format == "JPEG" and image.mode not in ("RGB", "L"):
                image = image.convert("RGB")
            elif image_format in ("PNG", "WEBP") and image.mode not in ("RGB", "RGBA"):
                image = image.convert("RGBA")
            buffer = io.BytesIO()
            save_kwargs = {"quality": 90} if image_format == "JPEG" else {}
            image.save(buffer, format=image_format, **save_kwargs)
    finally:
        upload.seek(0)

    extension = ALLOWED_FORMATS[image_format]
    return ContentFile(buffer.getvalue(), name=f"{uuid.uuid4().hex}{extension}")


def store_cover_image(upload):
    """Persist a validated cover under ``books/`` with a server-generated name."""
    content = prepare_cover_image(upload)
    return default_storage.save(f"{COVER_IMAGE_DIRECTORY}{content.name}", content)


def delete_cover_image(name):
    """Remove a stored cover, restricted to the managed media directory."""
    if name and name.startswith(COVER_IMAGE_DIRECTORY):
        default_storage.delete(name)
