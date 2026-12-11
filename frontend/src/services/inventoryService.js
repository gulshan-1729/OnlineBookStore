import { apiClient } from "../api/client";

export async function fetchStock({ search = "", page = 1, pageSize = 12 } = {}) {
  const params = { page, page_size: pageSize };
  if (search.trim()) {
    params.search = search.trim();
  }
  const { data } = await apiClient.get("/admin/stock/", { params });
  return data;
}

export async function updateStock(bookId, quantity) {
  const { data } = await apiClient.put(`/admin/stock/${bookId}/`, { quantity });
  return data;
}
