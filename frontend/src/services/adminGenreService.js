import { apiClient } from "../api/client";
import { fetchGenres as fetchPublicGenres } from "./genreService";

export function fetchGenres() {
  return fetchPublicGenres();
}

export async function createGenre(name) {
  const { data } = await apiClient.post("/admin/genres/", { name });
  return data;
}

export async function updateGenre(id, name) {
  const { data } = await apiClient.put(`/admin/genres/${id}/`, { name });
  return data;
}

export async function deleteGenre(id) {
  const { data } = await apiClient.delete(`/admin/genres/${id}/`);
  return data;
}
