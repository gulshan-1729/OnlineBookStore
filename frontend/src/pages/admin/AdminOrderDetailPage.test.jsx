import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "../../context/ToastContext";
import * as adminOrderService from "../../services/adminOrderService";
import { formatDate, formatINR } from "../../utils/format";
import AdminOrderDetailPage from "./AdminOrderDetailPage";

vi.mock("../../services/adminOrderService", () => ({
  fetchAdminOrders: vi.fn(),
  fetchAdminOrder: vi.fn(),
  fetchAdminOrderStatuses: vi.fn(),
  updateAdminOrderStatus: vi.fn(),
  updateAdminOrderPayment: vi.fn(),
}));

const STATUSES = [
  { id: 1, name: "Pending", code: "PENDING", sort_order: 1 },
  { id: 2, name: "Shipped", code: "SHIPPED", sort_order: 2 },
  { id: 3, name: "Delivered", code: "DELIVERED", sort_order: 3 },
  { id: 4, name: "Cancelled", code: "CANCELLED", sort_order: 4 },
  { id: 5, name: "Returned", code: "RETURNED", sort_order: 5 },
  { id: 6, name: "Refund", code: "REFUND", sort_order: 6 },
];

const BASE_ORDER = {
  id: 7,
  order_number: "ORD-20261201-000007",
  status: { id: 1, name: "Pending", code: "PENDING" },
  is_paid: false,
  paid_at: null,
  payment_method: "COD",
  created_at: "2026-12-01T10:00:00Z",
  customer_name: "Jane Doe",
  customer_email: "jane@example.com",
  customer_phone: "9876543210",
  shipping_address: "12 MG Road\nBengaluru 560001",
  subtotal: "1497.00",
  items: [
    {
      book_id: 1,
      book_title: "Dune (order snapshot)",
      book_author: "Frank Herbert",
      quantity: 2,
      unit_price: "499.00",
      line_total: "998.00",
    },
    {
      book_id: 2,
      book_title: "Neuromancer",
      book_author: "William Gibson",
      quantity: 1,
      unit_price: "499.00",
      line_total: "499.00",
    },
  ],
};

function renderDetail(entry = "/admin/orders/7") {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ToastProvider>
        <Routes>
          <Route path="/admin/orders/:id" element={<AdminOrderDetailPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>
  );
}

async function renderLoaded(entry = "/admin/orders/7") {
  const result = renderDetail(entry);
  await screen.findByText(BASE_ORDER.order_number);
  return result;
}

const shippedOrder = {
  ...BASE_ORDER,
  status: { id: 2, name: "Shipped", code: "SHIPPED" },
};

beforeEach(() => {
  vi.clearAllMocks();
  adminOrderService.fetchAdminOrder.mockResolvedValue(BASE_ORDER);
  adminOrderService.fetchAdminOrderStatuses.mockResolvedValue(STATUSES);
  adminOrderService.updateAdminOrderStatus.mockResolvedValue(shippedOrder);
  adminOrderService.updateAdminOrderPayment.mockResolvedValue({
    ...BASE_ORDER,
    is_paid: true,
    paid_at: "2026-12-02T09:00:00Z",
  });
});

describe("AdminOrderDetailPage", () => {
  it("shows a loading state before rendering the order", async () => {
    let resolveFetch;
    adminOrderService.fetchAdminOrder.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    renderDetail();

    expect(screen.getByText(/loading order/i)).toBeInTheDocument();

    await act(async () => {
      resolveFetch(BASE_ORDER);
    });

    expect(await screen.findByText(BASE_ORDER.order_number)).toBeInTheDocument();
    expect(screen.queryByText(/loading order/i)).not.toBeInTheDocument();
  });

  it("renders customer details, historical snapshots and server totals", async () => {
    await renderLoaded();

    expect(screen.getByText(formatDate(BASE_ORDER.created_at))).toBeInTheDocument();
    expect(screen.getByText("Cash on Delivery")).toBeInTheDocument();
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
    expect(screen.getByText("9876543210")).toBeInTheDocument();
    expect(screen.getByText(/12 MG Road/)).toBeInTheDocument();

    expect(screen.getByText("Dune (order snapshot)")).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("Neuromancer")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getAllByText(formatINR("499.00")).length).toBeGreaterThan(0);

    expect(screen.getByText("Subtotal (3 units)")).toBeInTheDocument();
    expect(
      screen.getAllByText(formatINR(BASE_ORDER.subtotal)).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Pending").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/current status/i).length).toBeGreaterThan(0);
  });

  it("offers only the backend-valid next statuses for the current status", async () => {
    await renderLoaded();

    expect(screen.getByRole("button", { name: "Shipped" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancelled" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delivered" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refund" })).not.toBeInTheDocument();
  });

  it("shows no transitions for a terminal status", async () => {
    adminOrderService.fetchAdminOrder.mockResolvedValue({
      ...BASE_ORDER,
      status: { id: 4, name: "Cancelled", code: "CANCELLED" },
    });
    await renderLoaded();

    expect(
      screen.getByText("No further status changes are allowed from this status.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Shipped" })).not.toBeInTheDocument();
  });

  it("confirms before a status change and applies the server response", async () => {
    const user = userEvent.setup();
    await renderLoaded();

    await user.click(screen.getByRole("button", { name: "Shipped" }));

    expect(
      screen.getByText(/change the status from pending to shipped/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/stock restocking, where required, is handled automatically/i)
    ).toBeInTheDocument();
    expect(adminOrderService.updateAdminOrderStatus).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /confirm status change/i }));

    await waitFor(() =>
      expect(adminOrderService.updateAdminOrderStatus).toHaveBeenCalledWith(7, "SHIPPED")
    );
    expect(await screen.findByText("Order status updated.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delivered" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Returned" })).toBeInTheDocument();
    expect(adminOrderService.fetchAdminOrder).toHaveBeenCalledTimes(1);
  });

  it("allows cancelling a pending status change", async () => {
    const user = userEvent.setup();
    await renderLoaded();

    await user.click(screen.getByRole("button", { name: "Shipped" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByText(/change the status from pending to shipped/i)
    ).not.toBeInTheDocument();
    expect(adminOrderService.updateAdminOrderStatus).not.toHaveBeenCalled();
  });

  it("prevents duplicate status submissions", async () => {
    let resolveUpdate;
    adminOrderService.updateAdminOrderStatus.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveUpdate = resolve;
        })
    );
    await renderLoaded();
    fireEvent.click(screen.getByRole("button", { name: "Shipped" }));

    const confirm = screen.getByRole("button", { name: /confirm status change/i });
    fireEvent.click(confirm);
    fireEvent.click(confirm);

    expect(adminOrderService.updateAdminOrderStatus).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveUpdate(shippedOrder);
    });
    expect(await screen.findByText("Order status updated.")).toBeInTheDocument();
  });

  it("explains a rejected transition and refreshes the order", async () => {
    const user = userEvent.setup();
    adminOrderService.updateAdminOrderStatus.mockRejectedValue({
      response: {
        status: 409,
        data: {
          detail: "Invalid status transition.",
          code: "invalid_status_transition",
          fields: { allowed: ["SHIPPED"] },
        },
      },
    });
    await renderLoaded();

    await user.click(screen.getByRole("button", { name: "Cancelled" }));
    await user.click(screen.getByRole("button", { name: /confirm status change/i }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/no longer valid/i);
    expect(alert).toHaveTextContent(/Shipped/);
    await waitFor(() =>
      expect(adminOrderService.fetchAdminOrder).toHaveBeenCalledTimes(2)
    );
    expect(adminOrderService.fetchAdminOrder).toHaveBeenLastCalledWith("7");
  });

  it("marks an unpaid order as paid after confirmation", async () => {
    const user = userEvent.setup();
    await renderLoaded();

    expect(screen.queryByText("Marked paid on", { exact: false })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mark as paid" }));

    expect(screen.getByText(/no payment gateway is contacted/i)).toBeInTheDocument();
    expect(adminOrderService.updateAdminOrderPayment).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /confirm payment/i }));

    await waitFor(() =>
      expect(adminOrderService.updateAdminOrderPayment).toHaveBeenCalledWith(7, true)
    );
    expect(await screen.findByText("Payment status updated.")).toBeInTheDocument();
    expect(
      screen.getByText(`Marked paid on ${formatDate("2026-12-02T09:00:00Z")}.`)
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as paid" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark as unpaid/i })).not.toBeInTheDocument();
  });

  it("allows cancelling the payment confirmation", async () => {
    const user = userEvent.setup();
    await renderLoaded();

    await user.click(screen.getByRole("button", { name: "Mark as paid" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByText(/no payment gateway is contacted/i)).not.toBeInTheDocument();
    expect(adminOrderService.updateAdminOrderPayment).not.toHaveBeenCalled();
  });

  it("shows a payment update error", async () => {
    const user = userEvent.setup();
    adminOrderService.updateAdminOrderPayment.mockRejectedValue({
      response: {
        status: 400,
        data: { detail: "Payment update rejected." },
      },
    });
    await renderLoaded();

    await user.click(screen.getByRole("button", { name: "Mark as paid" }));
    await user.click(screen.getByRole("button", { name: /confirm payment/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Payment update rejected."
    );
    expect(screen.getByRole("button", { name: /confirm payment/i })).toBeInTheDocument();
  });

  it("shows a not-found state for unknown orders", async () => {
    adminOrderService.fetchAdminOrder.mockRejectedValue({ response: { status: 404 } });
    renderDetail("/admin/orders/999");

    expect(await screen.findByText("Order not found")).toBeInTheDocument();
  });

  it("does not query for an invalid order id", async () => {
    renderDetail("/admin/orders/abc");

    expect(await screen.findByText("Order not found")).toBeInTheDocument();
    expect(adminOrderService.fetchAdminOrder).not.toHaveBeenCalled();
  });

  it("shows a retryable load error", async () => {
    const user = userEvent.setup();
    adminOrderService.fetchAdminOrder
      .mockRejectedValueOnce({
        response: { status: 500, data: { detail: "Server exploded." } },
      })
      .mockResolvedValue(BASE_ORDER);
    renderDetail();

    expect(await screen.findByRole("alert")).toHaveTextContent("Server exploded.");

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText(BASE_ORDER.order_number)).toBeInTheDocument();
  });

  it("falls back to status codes and retries the status catalog", async () => {
    const user = userEvent.setup();
    adminOrderService.fetchAdminOrderStatuses
      .mockRejectedValueOnce({
        response: { status: 500, data: { detail: "Catalog unavailable." } },
      })
      .mockResolvedValue(STATUSES);
    await renderLoaded();

    expect(await screen.findByText(/catalog unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "SHIPPED" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByRole("button", { name: "Shipped" })).toBeInTheDocument();
    expect(adminOrderService.fetchAdminOrderStatuses).toHaveBeenCalledTimes(2);
  });
});
