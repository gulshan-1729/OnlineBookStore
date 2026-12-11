import { apiClient } from "../api/client";

export async function fetchBooks(params = {}) {
  const { data } = await apiClient.get("/books/", { params });
  return data;
}

export async function fetchBookById(id) {
  const { data } = await apiClient.get(`/books/${id}/`);
  return data;
}
