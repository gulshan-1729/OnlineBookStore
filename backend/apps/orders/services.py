"""Order services: checkout (BR4, BR5, D12, D15), admin transitions (D13), restock (D11)."""

import logging
import uuid

from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException

from apps.books.models import Book
from apps.cart.models import Cart, CartItem
from apps.core.audit import log_admin_action
from apps.inventory.models import Stock
from apps.orders.models import Order, OrderItem, OrderStatus

logger = logging.getLogger(__name__)


class CartEmpty(APIException):
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Cart is empty."
    default_code = "cart_empty"


class BookUnavailable(APIException):
    status_code = status.HTTP_404_NOT_FOUND
    default_detail = "A book in your cart is no longer available."
    default_code = "book_unavailable"


class InsufficientStock(Exception):
    """One or more lines exceed available stock; carries per-book availability."""

    def __init__(self, shortages):
        self.shortages = shortages
        super().__init__("Insufficient stock.")


def _create_order(user, details):
    order = Order.objects.create(
        order_number=f"TMP-{uuid.uuid4().hex[:16]}",
        user=user,
        status=OrderStatus.objects.get(code=OrderStatus.Code.PENDING),
        **details,
    )
    order.order_number = f"ORD-{order.created_at:%Y%m%d}-{order.pk:06d}"
    order.save(update_fields=["order_number"])
    return order


def checkout(user, details):
    """Create an order from the caller's cart, or roll everything back."""
    with transaction.atomic():
        cart = Cart.objects.select_for_update().filter(user=user).first()
        items = (
            list(
                CartItem.objects.select_related("book")
                .filter(cart=cart)
                .order_by("book_id")
            )
            if cart is not None
            else []
        )
        if not items:
            logger.warning("Checkout rejected: empty cart (user=%s)", user.pk)
            raise CartEmpty()

        book_ids = [item.book_id for item in items]
        books = {book.pk: book for book in Book.objects.filter(pk__in=book_ids)}
        for item in items:
            book = books.get(item.book_id)
            if book is None or not book.is_active:
                logger.warning(
                    "Checkout rejected: unavailable book %s (user=%s)", item.book_id, user.pk
                )
                raise BookUnavailable()

        # Deterministic lock order by book_id prevents deadlocks between customers.
        stocks = {
            stock.book_id: stock
            for stock in Stock.objects.select_for_update()
            .filter(book_id__in=book_ids)
            .order_by("book_id")
        }
        shortages = []
        for item in items:
            stock = stocks.get(item.book_id)
            available = stock.quantity if stock is not None else 0
            if item.quantity > available:
                shortages.append(
                    {
                        "book_id": item.book_id,
                        "requested": item.quantity,
                        "available": available,
                    }
                )
        if shortages:
            logger.warning("Checkout rejected: insufficient stock (user=%s)", user.pk)
            raise InsufficientStock(shortages)

        order = _create_order(user, details)
        OrderItem.objects.bulk_create(
            [
                OrderItem(
                    order=order,
                    book=books[item.book_id],
                    book_title=books[item.book_id].title,
                    book_author=books[item.book_id].author,
                    quantity=item.quantity,
                    unit_price=item.unit_price,
                )
                for item in items
            ]
        )

        for item in items:
            stock = stocks[item.book_id]
            stock.quantity -= item.quantity
            stock.save(update_fields=["quantity", "updated_at"])

        cart.delete()
        return order


# D13: the only allowed status moves; Cancelled and Refund are terminal.
TRANSITIONS = {
    OrderStatus.Code.PENDING: (OrderStatus.Code.SHIPPED, OrderStatus.Code.CANCELLED),
    OrderStatus.Code.SHIPPED: (OrderStatus.Code.DELIVERED, OrderStatus.Code.RETURNED),
    OrderStatus.Code.DELIVERED: (OrderStatus.Code.RETURNED,),
    OrderStatus.Code.RETURNED: (OrderStatus.Code.REFUND,),
    OrderStatus.Code.CANCELLED: (),
    OrderStatus.Code.REFUND: (),
}

RESTOCK_STATUSES = frozenset(
    {OrderStatus.Code.CANCELLED, OrderStatus.Code.RETURNED, OrderStatus.Code.REFUND}
)


class InvalidStatusTransition(Exception):
    """D13 violation; carries the moves allowed from the current status."""

    def __init__(self, allowed):
        self.allowed = sorted(allowed)
        super().__init__("Invalid status transition.")


def restock_order(order):
    """Restore purchased quantities exactly once (D11); True when restocked now."""
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        if order.restocked_at is not None:
            return False
        items = list(order.items.all().order_by("book_id"))
        stocks = {
            stock.book_id: stock
            for stock in Stock.objects.select_for_update()
            .filter(book_id__in=[item.book_id for item in items])
            .order_by("book_id")
        }
        for item in items:
            stock = stocks.get(item.book_id)
            if stock is None:
                # DEL-10 permits missing rows; create one so D11 never loses purchased
                # quantity (row creation is sanctioned by S3/IM10). Reads still treat
                # absence as 0 everywhere else.
                Stock.objects.get_or_create(book_id=item.book_id, defaults={"quantity": 0})
                stock = Stock.objects.select_for_update().get(book_id=item.book_id)
            stock.quantity += item.quantity
            stock.save(update_fields=["quantity", "updated_at"])
        order.restocked_at = timezone.now()
        order.save(update_fields=["restocked_at"])
        logger.info("Order restocked order=%s at=%s", order.pk, order.restocked_at)
        return True


def update_status(order, target, admin):
    """Apply one D13 transition under the order row lock; restock per D11."""
    order_pk = order.pk
    with transaction.atomic():
        order = Order.objects.select_for_update().select_related("status").get(pk=order_pk)
        previous = order.status.code
        allowed = TRANSITIONS[previous]
        if target.code not in allowed:
            # Logged before raising so the attempt survives the rollback.
            log_admin_action(
                admin,
                "order.status_change",
                f"order:{order_pk}",
                outcome="rejected",
                reason="invalid_transition",
                requested=target.code,
                from_status=previous,
            )
            raise InvalidStatusTransition(allowed)
        order.status = target
        order.save(update_fields=["status"])
        if target.code in RESTOCK_STATUSES:
            restock_order(order)
            order.refresh_from_db()
        transaction.on_commit(
            lambda: log_admin_action(
                admin,
                "order.status_change",
                f"order:{order_pk}",
                from_status=previous,
                to_status=target.code,
            )
        )
        return order


def update_payment(order, is_paid, admin):
    """Set the payment flag explicitly (AO4); repeated values are a no-op."""
    order_pk = order.pk
    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order_pk)
        if is_paid and not order.is_paid:
            order.is_paid = True
            order.paid_at = timezone.now()
            order.save(update_fields=["is_paid", "paid_at"])
            outcome = "success"
        elif not is_paid and order.is_paid:
            order.is_paid = False
            order.paid_at = None
            order.save(update_fields=["is_paid", "paid_at"])
            outcome = "success"
        else:
            outcome = "unchanged"
        resulting_is_paid = order.is_paid
        transaction.on_commit(
            lambda: log_admin_action(
                admin,
                "order.payment_update",
                f"order:{order_pk}",
                outcome=outcome,
                is_paid=resulting_is_paid,
            )
        )
        return order
