import { apiClient } from "../api/client";

export async function getHealth() {
  const { data } = await apiClient.get("/health/");
  return data;
}
