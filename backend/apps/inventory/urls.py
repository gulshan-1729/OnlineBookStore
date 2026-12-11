"""Admin stock URLs (S1–S3)."""

from django.urls import path

from apps.inventory.views import AdminStockAPIView, AdminStockListAPIView

app_name = "inventory_admin"

urlpatterns = [
    path("", AdminStockListAPIView.as_view(), name="stock-list"),
    path("<int:book_id>/", AdminStockAPIView.as_view(), name="stock-detail"),
]
