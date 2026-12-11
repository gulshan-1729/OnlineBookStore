import { apiClient } from "../api/client";

export async function fetchTopSelling({ startDate = "", endDate = "" } = {}) {
  const params = {};
  if (startDate) {
    params.start_date = startDate;
  }
  if (endDate) {
    params.end_date = endDate;
  }
  const { data } = await apiClient.get("/admin/reports/top-selling/", { params });
  return data;
}
