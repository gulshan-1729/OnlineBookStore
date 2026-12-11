"""Django admin for the catalog."""

from django.contrib import admin

from .models import Book


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ("title", "author", "genre", "price", "is_active")
    list_filter = ("genre", "is_active")
    search_fields = ("title", "author")
    list_select_related = ("genre",)
    readonly_fields = ("created_at", "updated_at")
