"""Django admin for orders."""

from django.contrib import admin

from .models import Order, OrderItem, OrderStatus


@admin.register(OrderStatus)
class OrderStatusAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "sort_order")
    search_fields = ("name", "code")


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ("book_title", "book_author")


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("order_number", "user", "status", "is_paid", "payment_method", "created_at")
    list_filter = ("status", "is_paid", "payment_method")
    search_fields = ("order_number", "customer_name", "customer_email", "customer_phone")
    list_select_related = ("user", "status")
    readonly_fields = ("order_number", "created_at", "paid_at", "restocked_at")
    date_hierarchy = "created_at"
    inlines = (OrderItemInline,)
