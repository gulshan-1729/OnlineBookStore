import { apiClient } from "../api/client";

export async function fetchDashboard() {
  const { data } = await apiClient.get("/admin/dashboard/");
  return data;
}
