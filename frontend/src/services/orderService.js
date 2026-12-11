import { apiClient } from "../api/client";

export async function fetchOrders(params = {}) {
  const { data } = await apiClient.get("/orders/", { params });
  return data;
}

export async function fetchOrderById(id) {
  const { data } = await apiClient.get(`/orders/${id}/`);
  return data;
}
