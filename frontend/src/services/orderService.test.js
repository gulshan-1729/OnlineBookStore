import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../api/client";
import { fetchOrderById, fetchOrders } from "./orderService";

vi.mock("../api/client", () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

const ORDER_SUMMARY_PAGE = {
  count: 1,
  next: null,
  previous: null,
  results: [
    {
      id: 42,
      order_number: "ORD-20261210-000042",
      status: { id: 1, name: "Pending", code: "PENDING" },
      is_paid: false,
      payment_method: "COD",
      created_at: "2026-12-10T10:00:00Z",
      item_count: 1,
      total_quantity: 2,
      subtotal: "998.00",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("orderService", () => {
  it("fetches the caller's orders with server pagination params", async () => {
    apiClient.get.mockResolvedValue({ data: ORDER_SUMMARY_PAGE });

    await expect(fetchOrders({ page: 1, page_size: 12 })).resolves.toEqual(
      ORDER_SUMMARY_PAGE
    );
    // The API scopes results to the authenticated token; no customer identifier is sent.
    expect(apiClient.get).toHaveBeenCalledWith("/orders/", {
      params: { page: 1, page_size: 12 },
    });
  });

  it("fetches a single order by its identifier", async () => {
    const order = { ...ORDER_SUMMARY_PAGE.results[0], items: [] };
    apiClient.get.mockResolvedValue({ data: order });

    await expect(fetchOrderById("42")).resolves.toEqual(order);
    expect(apiClient.get).toHaveBeenCalledWith("/orders/42/");
  });

  it("propagates server errors to the caller", async () => {
    const failure = { response: { status: 404, data: { detail: "Not found." } } };
    apiClient.get.mockRejectedValue(failure);

    await expect(fetchOrders()).rejects.toBe(failure);
    await expect(fetchOrderById(99)).rejects.toBe(failure);
  });
});
