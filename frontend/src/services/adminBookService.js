import { apiClient } from "../api/client";

function buildBookFormData({ title, author, price, genre, coverImage }) {
  const data = new FormData();
  data.append("title", title);
  data.append("author", author);
  data.append("price", price);
  data.append("genre", String(genre));
  if (coverImage) {
    data.append("cover_image", coverImage);
  }
  return data;
}

export async function fetchAdminBooks({ search = "", genre = "", page = 1, pageSize = 12 } = {}) {
  const params = { page, page_size: pageSize };
  if (search.trim()) {
    params.search = search.trim();
  }
  if (genre) {
    params.genre = genre;
  }
  const { data } = await apiClient.get("/admin/books/", { params });
  return data;
}

export async function fetchAdminBook(id) {
  const { data } = await apiClient.get(`/admin/books/${id}/`);
  return data;
}

export async function createAdminBook(payload) {
  const { data } = await apiClient.post("/admin/books/", buildBookFormData(payload));
  return data;
}

export async function updateAdminBook(id, payload) {
  const { data } = await apiClient.put(`/admin/books/${id}/`, buildBookFormData(payload));
  return data;
}

export async function archiveAdminBook(id) {
  const { data } = await apiClient.delete(`/admin/books/${id}/`);
  return data;
}
