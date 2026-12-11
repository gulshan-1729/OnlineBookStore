import { apiClient } from "../api/client";

export async function fetchAdminOrders({
  search = "",
  status = "",
  isPaid = "",
  dateFrom = "",
  dateTo = "",
  page = 1,
  pageSize = 12,
} = {}) {
  const params = { page, page_size: pageSize };
  if (search.trim()) {
    params.search = search.trim();
  }
  if (status) {
    params.status = status;
  }
  if (isPaid) {
    params.is_paid = isPaid;
  }
  if (dateFrom) {
    params.date_from = dateFrom;
  }
  if (dateTo) {
    params.date_to = dateTo;
  }
  const { data } = await apiClient.get("/admin/orders/", { params });
  return data;
}

export async function fetchAdminOrder(id) {
  const { data } = await apiClient.get(`/admin/orders/${id}/`);
  return data;
}

export async function fetchAdminOrderStatuses() {
  const { data } = await apiClient.get("/admin/order-statuses/");
  return data;
}

export async function updateAdminOrderStatus(id, status) {
  const { data } = await apiClient.patch(`/admin/orders/${id}/status/`, { status });
  return data;
}

export async function updateAdminOrderPayment(id, isPaid) {
  const { data } = await apiClient.patch(`/admin/orders/${id}/payment/`, {
    is_paid: isPaid,
  });
  return data;
}
