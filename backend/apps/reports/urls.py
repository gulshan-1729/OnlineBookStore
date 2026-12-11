"""Report URLs."""

from django.urls import path

from apps.reports.views import AdminTopSellingAPIView

app_name = "reports"

urlpatterns = [
    path("top-selling/", AdminTopSellingAPIView.as_view(), name="top-selling"),
]