import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../api/client";
import {
  fetchAdminOrder,
  fetchAdminOrders,
  fetchAdminOrderStatuses,
  updateAdminOrderPayment,
  updateAdminOrderStatus,
} from "./adminOrderService";

vi.mock("../api/client", () => ({
  apiClient: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("adminOrderService", () => {
  it("lists orders with backend pagination defaults", async () => {
    apiClient.get.mockResolvedValue({ data: { count: 0, results: [] } });

    const result = await fetchAdminOrders();

    expect(apiClient.get).toHaveBeenCalledWith("/admin/orders/", {
      params: { page: 1, page_size: 12 },
    });
    expect(result).toEqual({ count: 0, results: [] });
  });

  it("sends every supported filter", async () => {
    apiClient.get.mockResolvedValue({ data: { count: 0, results: [] } });

    await fetchAdminOrders({
      search: "  jane  ",
      status: "SHIPPED",
      isPaid: "true",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-10",
      page: 2,
      pageSize: 24,
    });

    expect(apiClient.get).toHaveBeenCalledWith("/admin/orders/", {
      params: {
        page: 2,
        page_size: 24,
        search: "jane",
        status: "SHIPPED",
        is_paid: "true",
        date_from: "2026-12-01",
        date_to: "2026-12-10",
      },
    });
  });

  it("fetches a single order detail", async () => {
    apiClient.get.mockResolvedValue({ data: { id: 7, order_number: "ORD-7" } });

    const result = await fetchAdminOrder(7);

    expect(apiClient.get).toHaveBeenCalledWith("/admin/orders/7/");
    expect(result).toEqual({ id: 7, order_number: "ORD-7" });
  });

  it("fetches the seeded status catalog", async () => {
    apiClient.get.mockResolvedValue({ data: [{ id: 1, name: "Pending", code: "PENDING" }] });

    const result = await fetchAdminOrderStatuses();

    expect(apiClient.get).toHaveBeenCalledWith("/admin/order-statuses/");
    expect(result).toEqual([{ id: 1, name: "Pending", code: "PENDING" }]);
  });

  it("patches a status transition with the status code", async () => {
    apiClient.patch.mockResolvedValue({ data: { id: 7, status: { code: "SHIPPED" } } });

    await updateAdminOrderStatus(7, "SHIPPED");

    expect(apiClient.patch).toHaveBeenCalledWith("/admin/orders/7/status/", {
      status: "SHIPPED",
    });
  });

  it("patches the explicit payment flag", async () => {
    apiClient.patch.mockResolvedValue({ data: { id: 7, is_paid: true } });

    await updateAdminOrderPayment(7, true);

    expect(apiClient.patch).toHaveBeenCalledWith("/admin/orders/7/payment/", {
      is_paid: true,
    });
  });
});
