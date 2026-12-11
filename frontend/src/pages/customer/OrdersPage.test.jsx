import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fetchOrders } from "../../services/orderService";
import OrdersPage from "./OrdersPage";

vi.mock("../../services/orderService", () => ({
  fetchOrders: vi.fn(),
  fetchOrderById: vi.fn(),
}));

const DUNE_ORDER = {
  id: 42,
  order_number: "ORD-20261210-000042",
  status: { id: 1, name: "Pending", code: "PENDING" },
  is_paid: false,
  payment_method: "COD",
  created_at: "2026-12-10T10:00:00Z",
  item_count: 1,
  total_quantity: 2,
  subtotal: "998.00",
};

const HYPERION_ORDER = {
  id: 41,
  order_number: "ORD-20261209-000041",
  status: { id: 2, name: "Shipped", code: "SHIPPED" },
  is_paid: true,
  payment_method: "ONLINE",
  created_at: "2026-12-09T09:00:00Z",
  item_count: 1,
  total_quantity: 1,
  subtotal: "499.00",
};

function page(results, count = results.length) {
  return { count, next: null, previous: null, results };
}

function renderOrders(initialEntry = "/orders") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/orders" element={<OrdersPage />} />
        <Route path="/orders/:id" element={<div>Order detail route</div>} />
        <Route path="/catalog" element={<div>Catalog page</div>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("OrdersPage", () => {
  it("shows a loading state while the orders request is pending", () => {
    fetchOrders.mockReturnValue(new Promise(() => {}));
    renderOrders();

    expect(screen.getByRole("status")).toHaveTextContent("Loading your orders…");
  });

  it("renders server orders newest first with status, payment and totals", async () => {
    fetchOrders.mockResolvedValue(page([DUNE_ORDER, HYPERION_ORDER]));
    renderOrders();

    expect(await screen.findByText("ORD-20261210-000042")).toBeInTheDocument();
    expect(screen.getByText("ORD-20261209-000041")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("Shipped")).toBeInTheDocument();
    expect(screen.getByText("Cash on Delivery · Unpaid")).toBeInTheDocument();
    expect(screen.getByText("Online payment · Paid")).toBeInTheDocument();
    expect(screen.getByText("2 units")).toBeInTheDocument();
    expect(screen.getByText("1 unit")).toBeInTheDocument();
    expect(screen.getByText("₹998.00")).toBeInTheDocument();
    expect(screen.getByText("₹499.00")).toBeInTheDocument();

    const orderNumbers = screen.getAllByText(/^ORD-/).map((node) => node.textContent);
    expect(orderNumbers).toEqual([
      "ORD-20261210-000042",
      "ORD-20261209-000041",
    ]);

    const detailLinks = screen.getAllByRole("link", { name: "View Details" });
    expect(detailLinks.map((link) => link.getAttribute("href"))).toEqual([
      "/orders/42",
      "/orders/41",
    ]);

    expect(fetchOrders).toHaveBeenCalledWith({ page: 1, page_size: 12 });
  });

  it("shows an empty state and Continue Shopping when the customer has no orders", async () => {
    fetchOrders.mockResolvedValue(page([]));
    renderOrders();

    expect(
      await screen.findByText("You haven't placed any orders yet")
    ).toBeInTheDocument();
    const continueLinks = screen.getAllByRole("link", { name: "Continue Shopping" });
    expect(continueLinks[continueLinks.length - 1]).toHaveAttribute("href", "/catalog");
    expect(screen.queryByRole("link", { name: "View Details" })).not.toBeInTheDocument();
  });

  it("shows an error with retry when the orders request fails", async () => {
    fetchOrders
      .mockRejectedValueOnce({
        response: { status: 500, data: { detail: "Unable to load orders." } },
      })
      .mockResolvedValueOnce(page([DUNE_ORDER]));
    const user = userEvent.setup();
    renderOrders();

    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load orders.");
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("ORD-20261210-000042")).toBeInTheDocument();
    expect(fetchOrders).toHaveBeenCalledTimes(2);
  });

  it("pages through the server results", async () => {
    const firstPage = Array.from({ length: 12 }, (_, index) => ({
      ...DUNE_ORDER,
      id: 100 - index,
      order_number: `ORD-20261210-${String(100 - index).padStart(6, "0")}`,
    }));
    fetchOrders.mockImplementation(({ page: requestedPage }) =>
      Promise.resolve(
        requestedPage === 1
          ? page(firstPage, 25)
          : page(
              [{ ...HYPERION_ORDER, id: 50, order_number: "ORD-20261209-000050" }],
              25
            )
      )
    );
    const user = userEvent.setup();
    renderOrders();

    await screen.findByText("ORD-20261210-000100");
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("ORD-20261209-000050")).toBeInTheDocument();
    expect(fetchOrders).toHaveBeenLastCalledWith({ page: 2, page_size: 12 });
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
  });
});
