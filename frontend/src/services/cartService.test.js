import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../api/client";
import {
  addCartItem,
  clearCart,
  fetchCart,
  removeCartItem,
  updateCartItem,
} from "./cartService";

vi.mock("../api/client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const CART = { id: 1, items: [], item_count: 0, total_quantity: 0, subtotal: "0.00" };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("cartService", () => {
  it("fetches the current cart", async () => {
    apiClient.get.mockResolvedValue({ data: CART });

    await expect(fetchCart()).resolves.toEqual(CART);
    expect(apiClient.get).toHaveBeenCalledWith("/cart/");
  });

  it("adds a book to the cart", async () => {
    apiClient.post.mockResolvedValue({ data: CART });

    await expect(addCartItem(7, 2)).resolves.toEqual(CART);
    expect(apiClient.post).toHaveBeenCalledWith("/cart/items/", {
      book_id: 7,
      quantity: 2,
    });
  });

  it("defaults the added quantity to one", async () => {
    apiClient.post.mockResolvedValue({ data: CART });

    await addCartItem(7);

    expect(apiClient.post).toHaveBeenCalledWith("/cart/items/", {
      book_id: 7,
      quantity: 1,
    });
  });

  it("updates the quantity of a cart item", async () => {
    apiClient.patch.mockResolvedValue({ data: CART });

    await expect(updateCartItem(7, 4)).resolves.toEqual(CART);
    expect(apiClient.patch).toHaveBeenCalledWith("/cart/items/7/", { quantity: 4 });
  });

  it("removes a cart item", async () => {
    apiClient.delete.mockResolvedValue({ data: CART });

    await expect(removeCartItem(7)).resolves.toEqual(CART);
    expect(apiClient.delete).toHaveBeenCalledWith("/cart/items/7/");
  });

  it("clears the whole cart", async () => {
    apiClient.delete.mockResolvedValue({ data: CART });

    await expect(clearCart()).resolves.toEqual(CART);
    expect(apiClient.delete).toHaveBeenCalledWith("/cart/");
  });
});
