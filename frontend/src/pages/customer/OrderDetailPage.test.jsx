import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fetchOrderById } from "../../services/orderService";
import OrderDetailPage from "./OrderDetailPage";

vi.mock("../../services/orderService", () => ({
  fetchOrders: vi.fn(),
  fetchOrderById: vi.fn(),
}));

const ORDER = {
  id: 42,
  order_number: "ORD-20261210-000042",
  status: { id: 1, name: "Pending", code: "PENDING" },
  is_paid: false,
  payment_method: "COD",
  created_at: "2026-12-10T10:00:00Z",
  customer_name: "Jane Doe",
  customer_email: "jane@example.com",
  customer_phone: "9876543210",
  shipping_address: "12 Main Street, Pune",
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

function renderDetail(id = "42") {
  return render(
    <MemoryRouter initialEntries={[`/orders/${id}`]}>
      <Routes>
        <Route path="/orders/:id" element={<OrderDetailPage />} />
        <Route path="/orders" element={<div>Orders list route</div>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("OrderDetailPage", () => {
  it("renders the order snapshots, delivery details and server totals", async () => {
    fetchOrderById.mockResolvedValue(ORDER);
    renderDetail();

    expect(
      await screen.findByRole("heading", { name: "ORD-20261210-000042" })
    ).toBeInTheDocument();
    expect(fetchOrderById).toHaveBeenCalledWith("42");
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("Cash on Delivery")).toBeInTheDocument();
    expect(screen.getByText("Unpaid")).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
    expect(screen.getByText("9876543210")).toBeInTheDocument();
    expect(screen.getByText("12 Main Street, Pune")).toBeInTheDocument();
    expect(screen.getByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("2 × ₹499.00")).toBeInTheDocument();
    expect(screen.getAllByText("₹998.00").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole("link", { name: "Back to Orders" })[0]).toHaveAttribute(
      "href",
      "/orders"
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows a paid online order correctly", async () => {
    fetchOrderById.mockResolvedValue({ ...ORDER, payment_method: "ONLINE", is_paid: true });
    renderDetail();

    expect(await screen.findByText("Online payment")).toBeInTheDocument();
    expect(screen.getByText("Paid")).toBeInTheDocument();
  });

  it("treats another customer's order as not found", async () => {
    fetchOrderById.mockRejectedValue({
      response: { status: 404, data: { detail: "Not found.", code: "not_found" } },
    });
    renderDetail();

    expect(await screen.findByRole("heading", { name: "Order not found" })).toBeInTheDocument();
    expect(screen.getByText(/may belong to another account/)).toBeInTheDocument();
    const backLinks = screen.getAllByRole("link", { name: "Back to Orders" });
    backLinks.forEach((link) => expect(link).toHaveAttribute("href", "/orders"));
  });

  it("rejects an invalid order identifier without calling the API", async () => {
    renderDetail("not-a-number");

    expect(screen.getByRole("heading", { name: "Order not found" })).toBeInTheDocument();
    expect(fetchOrderById).not.toHaveBeenCalled();
  });

  it("handles an expired session safely", async () => {
    fetchOrderById.mockRejectedValue({
      response: { status: 401, data: { detail: "Authentication credentials were not provided." } },
    });
    renderDetail();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your session has expired. Please sign in again."
    );
  });

  it("shows an error with retry for server failures", async () => {
    fetchOrderById
      .mockRejectedValueOnce({
        response: { status: 500, data: { detail: "Unable to load this order." } },
      })
      .mockResolvedValueOnce(ORDER);
    const user = userEvent.setup();
    renderDetail();

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load this order.");
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(
      await screen.findByRole("heading", { name: "ORD-20261210-000042" })
    ).toBeInTheDocument();
    expect(fetchOrderById).toHaveBeenCalledTimes(2);
  });
});
