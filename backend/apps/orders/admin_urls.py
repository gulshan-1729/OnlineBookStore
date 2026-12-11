"""Admin order URLs (AO1–AO4)."""

from django.urls import path

from apps.orders.views import (
    AdminOrderDetailAPIView,
    AdminOrderListAPIView,
    AdminOrderPaymentUpdateAPIView,
    AdminOrderStatusUpdateAPIView,
)

app_name = "orders_admin"

urlpatterns = [
    path("", AdminOrderListAPIView.as_view(), name="order-list"),
    path("<int:pk>/", AdminOrderDetailAPIView.as_view(), name="order-detail"),
    path("<int:pk>/status/", AdminOrderStatusUpdateAPIView.as_view(), name="order-status"),
    path("<int:pk>/payment/", AdminOrderPaymentUpdateAPIView.as_view(), name="order-payment"),
]