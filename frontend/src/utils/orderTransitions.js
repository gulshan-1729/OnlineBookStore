// Mirrors the backend D13 transition table for display only. The server remains the
// sole authority and is still consulted for every change (409 responses win).
const ORDER_TRANSITIONS = Object.freeze({
  PENDING: Object.freeze(["SHIPPED", "CANCELLED"]),
  SHIPPED: Object.freeze(["DELIVERED", "RETURNED"]),
  DELIVERED: Object.freeze(["RETURNED"]),
  RETURNED: Object.freeze(["REFUND"]),
  CANCELLED: Object.freeze([]),
  REFUND: Object.freeze([]),
});

export function nextOrderStatusCodes(currentCode) {
  return ORDER_TRANSITIONS[currentCode] ?? [];
}
