import { apiClient } from "../api/client";

export const PAYMENT_METHODS = [
  { value: "COD", label: "Cash on Delivery" },
  { value: "ONLINE", label: "Online payment" },
];

export function paymentMethodLabel(value) {
  return PAYMENT_METHODS.find((method) => method.value === value)?.label ?? value ?? "";
}

export async function placeOrder(payload) {
  const { data } = await apiClient.post("/orders/", payload);
  return data;
}
