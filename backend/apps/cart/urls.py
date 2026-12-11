"""Cart URLs."""

from django.urls import path

from apps.cart.views import CartItemDetailView, CartItemsView, CartView

app_name = "cart"

urlpatterns = [
    path("", CartView.as_view(), name="cart"),
    path("items/", CartItemsView.as_view(), name="cart-items"),
    path(
        "items/<int:book_id>/",
        CartItemDetailView.as_view(),
        name="cart-item-detail",
    ),
]
