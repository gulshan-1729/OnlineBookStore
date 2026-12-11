"""Django admin for stock levels."""

from django.contrib import admin

from .models import Stock


@admin.register(Stock)
class StockAdmin(admin.ModelAdmin):
    list_display = ("book", "quantity", "updated_at")
    search_fields = ("book__title", "book__author")
    list_select_related = ("book",)
    readonly_fields = ("updated_at",)
