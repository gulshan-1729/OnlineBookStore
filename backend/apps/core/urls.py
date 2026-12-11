from django.urls import include, path

from apps.core.views import health
from apps.orders.views import AdminOrderStatusListAPIView
from apps.reports.views import AdminDashboardAPIView

app_name = "core"

urlpatterns = [
    path("health/", health, name="health"),
    path("auth/", include("apps.accounts.urls")),
    path("genres/", include("apps.genres.urls")),
    path("books/", include("apps.books.urls")),
    path("cart/", include("apps.cart.urls")),
    path("orders/", include("apps.orders.urls")),
    path("admin/genres/", include("apps.genres.admin_urls")),
    path("admin/books/", include("apps.books.admin_urls")),
    path("admin/orders/", include("apps.orders.admin_urls")),
    path("admin/stock/", include("apps.inventory.urls")),
    path("admin/order-statuses/", AdminOrderStatusListAPIView.as_view(), name="order-statuses"),
    path("admin/dashboard/", AdminDashboardAPIView.as_view(), name="admin-dashboard"),
    path("admin/reports/", include("apps.reports.urls")),
]
