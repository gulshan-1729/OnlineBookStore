import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";

import OrderConfirmationPage from "./OrderConfirmationPage";

const ORDER = {
  id: 42,
  order_number: "ORD-20261210-000042",
  status: { id: 1, name: "Pending", code: "PENDING" },
  is_paid: false,
  payment_method: "COD",
  created_at: "2026-12-10T10:00:00Z",
  subtotal: "998.00",
  items: [
    {
      book_id: 7,
      book_title: "Dune",
      book_author: "Frank Herbert",
      quantity: 2,
      unit_price: "499.00",
      line_total: "998.00",
    },
  ],
};

function renderConfirmation(order) {
  return render(
    <MemoryRouter
      initialEntries={[
        order ? { pathname: "/checkout/success", state: { order } } : "/checkout/success",
      ]}
    >
      <Routes>
        <Route path="/checkout/success" element={<OrderConfirmationPage />} />
        <Route path="/catalog" element={<div>Catalog page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe("OrderConfirmationPage", () => {
  it("renders the order returned by the checkout API", () => {
    renderConfirmation(ORDER);

    expect(
      screen.getByRole("heading", { name: /thank you — your order has been placed/i })
    ).toBeInTheDocument();
    expect(screen.getByText("ORD-20261210-000042")).toBeInTheDocument();
    expect(screen.getByText(/Pending · Payment pending/)).toBeInTheDocument();
    expect(screen.getByText("Cash on Delivery")).toBeInTheDocument();
    expect(screen.getByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("2 × ₹499.00")).toBeInTheDocument();
    expect(screen.getAllByText("₹998.00").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("link", { name: "Continue Shopping" })).toHaveAttribute(
      "href",
      "/catalog"
    );
    expect(screen.getByRole("link", { name: "View Order Details" })).toHaveAttribute(
      "href",
      "/orders/42"
    );
  });

  it("falls back safely when no order was passed in", () => {
    renderConfirmation(null);

    expect(screen.getByText("No order to display")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue Shopping" })).toHaveAttribute(
      "href",
      "/catalog"
    );
    expect(screen.queryByText(/ORD-/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "View Order Details" })
    ).not.toBeInTheDocument();
  });

  it("shows a paid online order correctly", () => {
    renderConfirmation({ ...ORDER, payment_method: "ONLINE", is_paid: true });

    expect(screen.getByText("Online payment")).toBeInTheDocument();
    expect(screen.getByText(/Pending · Paid/)).toBeInTheDocument();
  });
});
