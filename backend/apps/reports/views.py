"""Admin report views (R1 only; R2 sales summary is out of the MVP per D10)."""

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.permissions import IsAdminRole
from apps.reports import services
from apps.reports.serializers import TopSellingEntrySerializer, TopSellingQuerySerializer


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