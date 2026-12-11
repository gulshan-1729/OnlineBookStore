"""Customer order URLs."""

from django.urls import path

from apps.orders.views import OrderDetailAPIView, OrderListCreateAPIView

app_name = "orders"

urlpatterns = [
    path("", OrderListCreateAPIView.as_view(), name="order-list"),
    path("<int:pk>/", OrderDetailAPIView.as_view(), name="order-detail"),
]
