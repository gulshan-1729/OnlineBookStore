"""Seed the six order statuses with stable IDs and API codes (D13)."""

from django.db import migrations

STATUSES = [
    (1, "Pending", "PENDING", 1),
    (2, "Shipped", "SHIPPED", 2),
    (3, "Delivered", "DELIVERED", 3),
    (4, "Cancelled", "CANCELLED", 4),
    (5, "Returned", "RETURNED", 5),
    (6, "Refund", "REFUND", 6),
]


def seed_statuses(apps, schema_editor):
    OrderStatus = apps.get_model("orders", "OrderStatus")
    for pk, name, code, sort_order in STATUSES:
        if OrderStatus.objects.filter(code=code).exists():
            continue
        if OrderStatus.objects.filter(pk=pk).exists():
            continue
        OrderStatus.objects.create(id=pk, name=name, code=code, sort_order=sort_order)


def unseed_statuses(apps, schema_editor):
    OrderStatus = apps.get_model("orders", "OrderStatus")
    OrderStatus.objects.filter(code__in=[code for _, _, code, _ in STATUSES]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("orders", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_statuses, unseed_statuses),
    ]
