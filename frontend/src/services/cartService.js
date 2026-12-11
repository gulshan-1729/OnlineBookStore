import { apiClient } from "../api/client";

export const MAX_LINE_QUANTITY = 99;

export async function fetchCart() {
  const { data } = await apiClient.get("/cart/");
  return data;
}

export async function addCartItem(bookId, quantity = 1) {
  const { data } = await apiClient.post("/cart/items/", {
    book_id: bookId,
    quantity,
  });
  return data;
}

export async function updateCartItem(bookId, quantity) {
  const { data } = await apiClient.patch(`/cart/items/${bookId}/`, { quantity });
  return data;
}

export async function removeCartItem(bookId) {
  const { data } = await apiClient.delete(`/cart/items/${bookId}/`);
  return data;
}

export async function clearCart() {
  const { data } = await apiClient.delete("/cart/");
  return data;
}
