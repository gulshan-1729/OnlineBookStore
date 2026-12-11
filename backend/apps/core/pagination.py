from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """Page-number pagination capped at 50 rows (approved decision D14)."""

    page_size = 12
    page_size_query_param = "page_size"
    max_page_size = 50
