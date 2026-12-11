import { apiClient } from "../api/client";

export async function fetchGenres() {
  const { data } = await apiClient.get("/genres/");
  return data;
}
