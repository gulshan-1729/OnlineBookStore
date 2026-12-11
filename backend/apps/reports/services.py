"""Top-selling report query (D10): paid orders, excluding Cancelled/Returned/Refund."""

from datetime import datetime, time, timedelta
from datetime import timezone as dt_timezone

from django.db.models import Sum

from apps.books.models import Book
from apps.orders.models import OrderItem, OrderStatus

EXCLUDED_STATUSES = (
    OrderStatus.Code.CANCELLED,
    OrderStatus.Code.RETURNED,
    OrderStatus.Code.REFUND,
)


def top_selling(start_date, end_date, limit):
    start_dt = datetime.combine(start_date, time.min, tzinfo=dt_timezone.utc)
    end_dt = datetime.combine(end_date + timedelta(days=1), time.min, tzinfo=dt_timezone.utc)
    rows = (
        OrderItem.objects.filter(
            order__is_paid=True,
            order__created_at__gte=start_dt,
            order__created_at__lt=end_dt,
        )
        .exclude(order__status__code__in=EXCLUDED_STATUSES)
        .values("book_id")
        .annotate(units_sold=Sum("quantity"))
        .order_by("-units_sold", "book_id")[:limit]
    )
    books = {book.pk: book for book in Book.objects.filter(pk__in=[r["book_id"] for r in rows])}
    return [{"book": books[row["book_id"]], "units_sold": row["units_sold"]} for row in rows]