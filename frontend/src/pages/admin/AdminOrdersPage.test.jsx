import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as adminOrderService from "../../services/adminOrderService";
import { formatDate, formatINR } from "../../utils/format";
import AdminOrdersPage from "./AdminOrdersPage";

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

const JANE_ORDER = {
  id: 1,
  order_number: "ORD-20261201-000001",
  status: { id: 1, name: "Pending", code: "PENDING" },
  is_paid: false,
  payment_method: "COD",
  created_at: "2026-12-01T10:00:00Z",
  item_count: 2,
  total_quantity: 3,
  subtotal: "1497.00",
};

const RAVI_ORDER = {
  id: 2,
  order_number: "ORD-20261202-000002",
  status: { id: 2, name: "Shipped", code: "SHIPPED" },
  is_paid: true,
  payment_method: "ONLINE",
  created_at: "2026-12-02T11:30:00Z",
  item_count: 1,
  total_quantity: 1,
  subtotal: "499.00",
};

function makeOrder(index) {
  return {
    ...JANE_ORDER,
    id: index,
    order_number: `ORD-BULK-${index}`,
    created_at: "2026-12-03T09:00:00Z",
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminOrdersPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  adminOrderService.fetchAdminOrders.mockResolvedValue({
    count: 2,
    results: [JANE_ORDER, RAVI_ORDER],
  });
  adminOrderService.fetchAdminOrderStatuses.mockResolvedValue(STATUSES);
  adminOrderService.fetchAdminOrder.mockImplementation((orderId) =>
    Promise.resolve({
      id: orderId,
      customer_name: orderId === 1 ? "Jane Doe" : orderId === 2 ? "Ravi Kumar" : `Customer ${orderId}`,
    })
  );
});

describe("AdminOrdersPage", () => {
  it("shows a loading state before rendering orders", async () => {
    let resolveFetch;
    adminOrderService.fetchAdminOrders.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    renderPage();

    expect(screen.getByText(/loading orders/i)).toBeInTheDocument();

    await act(async () => {
      resolveFetch({ count: 1, results: [JANE_ORDER] });
    });

    expect(await screen.findByText(JANE_ORDER.order_number)).toBeInTheDocument();
    expect(screen.queryByText(/loading orders/i)).not.toBeInTheDocument();
  });

  it("renders order summaries with customers from the detail endpoint", async () => {
    renderPage();

    const table = await screen.findByRole("table");
    expect(within(table).getByText(JANE_ORDER.order_number)).toBeInTheDocument();
    expect(await screen.findByText("Jane Doe")).toBeInTheDocument();
    expect(await screen.findByText("Ravi Kumar")).toBeInTheDocument();

    expect(within(table).getByText(formatDate(JANE_ORDER.created_at))).toBeInTheDocument();
    expect(within(table).getByText("Pending")).toBeInTheDocument();
    expect(within(table).getByText("Cash on Delivery")).toBeInTheDocument();
    expect(within(table).getByText("Online payment")).toBeInTheDocument();
    expect(within(table).getByText("Unpaid")).toBeInTheDocument();
    expect(within(table).getByText("Paid")).toBeInTheDocument();
    expect(within(table).getByText("2 items · 3 units")).toBeInTheDocument();
    expect(within(table).getByText("1 item · 1 unit")).toBeInTheDocument();
    expect(within(table).getByText(formatINR("1497.00"))).toBeInTheDocument();

    const detailLinks = within(table).getAllByRole("link", { name: "View Details" });
    expect(detailLinks).toHaveLength(2);
    expect(detailLinks[0]).toHaveAttribute("href", "/admin/orders/1");
  });

  it("debounces search with the supported query parameters", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText(JANE_ORDER.order_number);

    await user.type(screen.getByLabelText(/search orders/i), "jane");

    await waitFor(
      () =>
        expect(adminOrderService.fetchAdminOrders).toHaveBeenLastCalledWith({
          search: "jane",
          status: "",
          isPaid: "",
          dateFrom: "",
          dateTo: "",
          page: 1,
          pageSize: 12,
        }),
      { timeout: 2000 }
    );
  });

  it("applies the status and payment filters", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText(JANE_ORDER.order_number);

    await user.selectOptions(screen.getByLabelText("Status"), "SHIPPED");

    await waitFor(() =>
      expect(adminOrderService.fetchAdminOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "SHIPPED", page: 1 })
      )
    );

    await user.selectOptions(screen.getByLabelText("Payment status"), "true");

    await waitFor(() =>
      expect(adminOrderService.fetchAdminOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "SHIPPED", isPaid: "true", page: 1 })
      )
    );
  });

  it("applies inclusive date filters", async () => {
    renderPage();
    await screen.findByText(JANE_ORDER.order_number);

    fireEvent.change(screen.getByLabelText("From date"), {
      target: { value: "2026-12-01" },
    });
    fireEvent.change(screen.getByLabelText("To date"), {
      target: { value: "2026-12-05" },
    });

    await waitFor(() =>
      expect(adminOrderService.fetchAdminOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ dateFrom: "2026-12-01", dateTo: "2026-12-05" })
      )
    );
  });

  it("rejects an inverted date range without querying", async () => {
    renderPage();
    await screen.findByText(JANE_ORDER.order_number);

    fireEvent.change(screen.getByLabelText("From date"), {
      target: { value: "2026-12-10" },
    });
    await waitFor(() =>
      expect(adminOrderService.fetchAdminOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ dateFrom: "2026-12-10", dateTo: "" })
      )
    );
    const callsBeforeInvalidRange = adminOrderService.fetchAdminOrders.mock.calls.length;

    fireEvent.change(screen.getByLabelText("To date"), {
      target: { value: "2026-12-05" },
    });

    expect(
      screen.getByText("The end date must be on or after the start date.")
    ).toBeInTheDocument();
    expect(adminOrderService.fetchAdminOrders).toHaveBeenCalledTimes(
      callsBeforeInvalidRange
    );
  });

  it("paginates with backend pages", async () => {
    const user = userEvent.setup();
    const firstPage = Array.from({ length: 12 }, (_, index) => makeOrder(index + 1));
    adminOrderService.fetchAdminOrders.mockImplementation(({ page: requested }) =>
      Promise.resolve(
        requested === 1
          ? { count: 13, results: firstPage }
          : { count: 13, results: [makeOrder(13)] }
      )
    );
    renderPage();

    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next/i }));

    expect(await screen.findByText("ORD-BULK-13")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(adminOrderService.fetchAdminOrders).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, pageSize: 12 })
    );
  });

  it("shows empty and filtered-empty states", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText(JANE_ORDER.order_number);

    adminOrderService.fetchAdminOrders.mockResolvedValue({ count: 0, results: [] });
    await user.selectOptions(screen.getByLabelText("Status"), "CANCELLED");

    expect(
      await screen.findByText("No orders match the current filters.")
    ).toBeInTheDocument();
  });

  it("shows a retryable error", async () => {
    const user = userEvent.setup();
    adminOrderService.fetchAdminOrders
      .mockRejectedValueOnce({ response: { data: { detail: "Boom" } } })
      .mockResolvedValue({ count: 1, results: [JANE_ORDER] });
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText(JANE_ORDER.order_number)).toBeInTheDocument();
  });

  it("surfaces backend date filter validation", async () => {
    adminOrderService.fetchAdminOrders.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          fields: { date_from: ["Invalid ISO date (YYYY-MM-DD)."] },
        },
      },
    });
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid ISO date (YYYY-MM-DD)."
    );
  });
});
