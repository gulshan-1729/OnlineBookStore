"""Report queries: top-selling (R1) and the admin dashboard."""

from datetime import datetime, time, timedelta
from datetime import timezone as dt_timezone
from decimal import Decimal

from django.db.models import Count, DecimalField, F, IntegerField, Sum, Value
from django.db.models.functions import Coalesce, TruncDate

from apps.books.models import Book
from apps.genres.models import Genre
from apps.orders.models import Order, OrderItem, OrderStatus

EXCLUDED_STATUSES = (
    OrderStatus.Code.CANCELLED,
    OrderStatus.Code.RETURNED,
    OrderStatus.Code.REFUND,
)
LOW_STOCK_THRESHOLD = 5
RECENT_ORDER_LIMIT = 5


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


def _line_total_sum():
    return Sum(
        F("items__unit_price") * F("items__quantity"),
        output_field=DecimalField(max_digits=18, decimal_places=2),
    )


def _eligible_paid_orders():
    return Order.objects.filter(is_paid=True, paid_at__isnull=False).exclude(
        status__code__in=EXCLUDED_STATUSES
    )


def _paid_revenue():
    total = _eligible_paid_orders().aggregate(total=_line_total_sum())["total"]
    return total or Decimal("0.00")


def _sales_overview(start_date, end_date):
    start_dt = datetime.combine(start_date, time.min, tzinfo=dt_timezone.utc)
    end_dt = datetime.combine(end_date + timedelta(days=1), time.min, tzinfo=dt_timezone.utc)
    rows = (
        _eligible_paid_orders()
        .filter(paid_at__gte=start_dt, paid_at__lt=end_dt)
        .annotate(day=TruncDate("paid_at", tzinfo=dt_timezone.utc))
        .values("day")
        .annotate(
            revenue=_line_total_sum(),
            order_count=Count("id", distinct=True),
        )
        .order_by("day")
    )
    by_day = {row["day"]: row for row in rows}
    points = []
    for offset in range((end_date - start_date).days + 1):
        day = start_date + timedelta(days=offset)
        row = by_day.get(day)
        points.append(
            {
                "date": day,
                "revenue": (row["revenue"] if row else Decimal("0.00")) or Decimal("0.00"),
                "order_count": row["order_count"] if row else 0,
            }
        )
    return points


def _recent_orders():
    return list(
        Order.objects.select_related("status")
        .annotate(
            item_count=Count("items"),
            total_quantity=Sum("items__quantity"),
            subtotal_annotated=_line_total_sum(),
        )
        .order_by("-created_at", "-id")[:RECENT_ORDER_LIMIT]
    )


def _inventory_alerts():
    rows = list(
        Book.objects.filter(is_active=True)
        .annotate(
            quantity=Coalesce(
                F("stock__quantity"),
                Value(0),
                output_field=IntegerField(),
            )
        )
        .filter(quantity__lte=LOW_STOCK_THRESHOLD)
        .order_by("quantity", "title", "id")
        .values("pk", "title", "author", "quantity")
    )
    low_stock = []
    out_of_stock = []
    for row in rows:
        entry = {
            "book_id": row["pk"],
            "title": row["title"],
            "author": row["author"],
            "quantity": row["quantity"],
        }
        if row["quantity"] == 0:
            out_of_stock.append(entry)
        else:
            low_stock.append(entry)
    return {
        "threshold": LOW_STOCK_THRESHOLD,
        "low_stock": low_stock,
        "out_of_stock": out_of_stock,
    }


def dashboard_summary(start_date, end_date):
    alerts = _inventory_alerts()
    return {
        "start_date": start_date,
        "end_date": end_date,
        "stats": {
            "total_books": Book.objects.filter(is_active=True).count(),
            "total_genres": Genre.objects.count(),
            "total_orders": Order.objects.count(),
            "paid_revenue": _paid_revenue(),
            "low_stock_books": len(alerts["low_stock"]),
            "out_of_stock_books": len(alerts["out_of_stock"]),
        },
        "sales_overview": _sales_overview(start_date, end_date),
        "recent_orders": _recent_orders(),
        "inventory_alerts": alerts,
    }