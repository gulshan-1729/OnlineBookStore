"""Admin report views: top-selling (R1) and the read-only dashboard."""

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsAdminRole
from apps.reports import services
from apps.reports.serializers import (
    DashboardQuerySerializer,
    DashboardResponseSerializer,
    TopSellingEntrySerializer,
    TopSellingQuerySerializer,
)


class AdminTopSellingAPIView(APIView):
    """R1: top-selling books from paid, non-cancelled/returned/refunded orders."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        serializer = TopSellingQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        params = serializer.validated_data
        entries = services.top_selling(params["start_date"], params["end_date"], params["limit"])
        return Response(
            {
                "start_date": params["start_date"].isoformat(),
                "end_date": params["end_date"].isoformat(),
                "results": TopSellingEntrySerializer(
                    entries, many=True, context={"request": request}
                ).data,
            }
        )


class AdminDashboardAPIView(APIView):
    """Read-only admin dashboard totals, paid sales and catalog alerts."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        query = DashboardQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        payload = services.dashboard_summary(
            query.validated_data["start_date"], query.validated_data["end_date"]
        )
        return Response(DashboardResponseSerializer(payload).data)