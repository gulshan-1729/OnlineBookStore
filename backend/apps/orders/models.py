"""Orders, order lines and status catalog."""

from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models


class OrderStatus(models.Model):
    """Seeded status catalog with stable API codes (D13)."""

    class Code(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SHIPPED = "SHIPPED", "Shipped"
        DELIVERED = "DELIVERED", "Delivered"
        CANCELLED = "CANCELLED", "Cancelled"
        RETURNED = "RETURNED", "Returned"
        REFUND = "REFUND", "Refund"

    name = models.CharField(max_length=20, unique=True)
    code = models.CharField(max_length=20, unique=True)
    sort_order = models.SmallIntegerField(default=0)

    class Meta:
        ordering = ["sort_order", "id"]
        verbose_name_plural = "order statuses"

    def __str__(self):
        return self.name


class Order(models.Model):
    """Customer order header; totals are derived from order items (D15)."""

    class PaymentMethod(models.TextChoices):
        COD = "COD", "Cash on delivery"
        ONLINE = "ONLINE", "Online"

    order_number = models.CharField(max_length=20, unique=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="orders",
    )
    status = models.ForeignKey(
        OrderStatus,
        on_delete=models.PROTECT,
        related_name="orders",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    customer_name = models.CharField(max_length=100)
    customer_email = models.EmailField(max_length=254)
    customer_phone = models.CharField(max_length=20)
    shipping_address = models.CharField(max_length=500)
    payment_method = models.CharField(max_length=10, choices=PaymentMethod.choices)
    is_paid = models.BooleanField(default=False)
    paid_at = models.DateTimeField(null=True, blank=True)
    restocked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "created_at"], name="orders_user_created_idx"),
            models.Index(fields=["is_paid", "created_at"], name="orders_paid_created_idx"),
        ]

    def __str__(self):
        return self.order_number


class OrderItem(models.Model):
    """Immutable order line with title/author/price snapshots (DEL-4)."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    book = models.ForeignKey(
        "books.Book",
        on_delete=models.PROTECT,
        related_name="order_items",
    )
    book_title = models.CharField(max_length=200)
    book_author = models.CharField(max_length=150)
    quantity = models.IntegerField(validators=[MinValueValidator(1)])
    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                fields=["order", "book"],
                name="orderitem_order_book_uniq",
            ),
            models.CheckConstraint(
                condition=models.Q(quantity__gte=1),
                name="orderitem_quantity_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(unit_price__gte=0),
                name="orderitem_unitprice_nonneg",
            ),
        ]

    def __str__(self):
        return f"{self.book_title} x{self.quantity}"
