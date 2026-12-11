import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../api/client";
import { PAYMENT_METHODS, paymentMethodLabel, placeOrder } from "./checkoutService";

vi.mock("../api/client", () => ({
  apiClient: {
    post: vi.fn(),
  },
}));

const PAYLOAD = {
  customer_name: "Jane Doe",
  customer_email: "jane@example.com",
  customer_phone: "9876543210",
  shipping_address: "12 Main Street, Pune",
  payment_method: "COD",
};

const ORDER = {
  id: 42,
  order_number: "ORD-20261210-000042",
  subtotal: "998.00",
  items: [],
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("checkoutService", () => {
  it("places an order against the existing orders endpoint", async () => {
    apiClient.post.mockResolvedValue({ data: ORDER });

    await expect(placeOrder(PAYLOAD)).resolves.toEqual(ORDER);
    expect(apiClient.post).toHaveBeenCalledWith("/orders/", PAYLOAD);
  });

  it("propagates server errors to the caller", async () => {
    const failure = { response: { status: 409, data: { detail: "Insufficient stock." } } };
    apiClient.post.mockRejectedValue(failure);

    await expect(placeOrder(PAYLOAD)).rejects.toBe(failure);
  });

  it("exposes the payment methods supported by the backend contract", () => {
    expect(PAYMENT_METHODS.map((method) => method.value)).toEqual(["COD", "ONLINE"]);
    expect(paymentMethodLabel("COD")).toBe("Cash on Delivery");
    expect(paymentMethodLabel("ONLINE")).toBe("Online payment");
    expect(paymentMethodLabel("OTHER")).toBe("OTHER");
  });
});
