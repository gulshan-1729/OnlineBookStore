"""Shopping cart views (C1–C5); every endpoint is scoped to the caller's cart."""

from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.cart import services
from apps.cart.models import CartItem
from apps.cart.serializers import (
    AddCartItemSerializer,
    UpdateCartItemSerializer,
    cart_payload,
)


class CartAPIView(APIView):
    """Shared auth, throttling and response helpers for cart endpoints."""

    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "cart"

    def cart_response(self, cart, status_code=status.HTTP_200_OK):
        return Response(cart_payload(cart, self.request), status=status_code)

    @staticmethod
    def insufficient_stock_response(exc):
        return Response(
            {
                "detail": f"Only {exc.available} item(s) available.",
                "code": "insufficient_stock",
                "fields": {
                    "quantity": [f"Requested {exc.requested}, available {exc.available}."]
                },
            },
            status=status.HTTP_409_CONFLICT,
        )


class CartView(CartAPIView):
    """GET the cart (virtual empty cart when none exists) or clear it."""

    def get(self, request):
        return Response(cart_payload(services.get_cart(request.user), request))

    def delete(self, request):
        return Response(cart_payload(services.clear_cart(request.user), request))


class CartItemsView(CartAPIView):
    """POST adds a book; adding an existing book increments its quantity."""

    def post(self, request):
        serializer = AddCartItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            cart, created = services.add_item(
                request.user,
                serializer.validated_data["book_id"],
                serializer.validated_data["quantity"],
            )
        except services.InsufficientStock as exc:
            return self.insufficient_stock_response(exc)

        return Response(
            cart_payload(cart, request),
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class CartItemDetailView(CartAPIView):
    """PATCH sets an absolute quantity; DELETE removes the line idempotently."""

    def patch(self, request, book_id):
        serializer = UpdateCartItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            cart = services.update_item(
                request.user, book_id, serializer.validated_data["quantity"]
            )
        except CartItem.DoesNotExist as exc:
            raise NotFound("Cart item not found.") from exc
        except services.InsufficientStock as exc:
            return self.insufficient_stock_response(exc)

        return Response(cart_payload(cart, request))

    def delete(self, request, book_id):
        return Response(cart_payload(services.remove_item(request.user, book_id), request))
