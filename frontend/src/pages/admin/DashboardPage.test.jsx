import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as dashboardService from "../../services/dashboardService";
import * as reportService from "../../services/reportService";
import { formatINR } from "../../utils/format";
import DashboardPage from "./DashboardPage";

vi.mock("../../services/dashboardService", () => ({
  fetchDashboard: vi.fn(),
}));

vi.mock("../../services/reportService", () => ({
  fetchTopSelling: vi.fn(),
}));

const DASHBOARD = {
  start_date: "2026-12-05",
  end_date: "2026-12-11",
  stats: {
    total_books: 30,
    total_genres: 6,
    total_orders: 42,
    paid_revenue: "12540.75",
    low_stock_books: 1,
    out_of_stock_books: 1,
  },
  sales_overview: [
    { date: "2026-12-05", revenue: "0.00", order_count: 0 },
    { date: "2026-12-06", revenue: "1250.00", order_count: 3 },
    { date: "2026-12-07", revenue: "700.00", order_count: 2 },
    { date: "2026-12-08", revenue: "0.00", order_count: 0 },
    { date: "2026-12-09", revenue: "900.00", order_count: 1 },
    { date: "2026-12-10", revenue: "400.00", order_count: 1 },
    { date: "2026-12-11", revenue: "1000.00", order_count: 2 },
  ],
  recent_orders: [
    {
      id: 42,
      order_number: "ORD-20261211-000042",
      customer_name: "Jane Doe",
      customer_email: "jane@example.com",
      status: { id: 1, name: "Pending", code: "PENDING" },
      is_paid: true,
      payment_method: "ONLINE",
      created_at: "2026-12-11T09:30:00Z",
      item_count: 2,
      total_quantity: 3,
      subtotal: "1499.97",
    },
  ],
  inventory_alerts: {
    threshold: 5,
    low_stock: [
      { book_id: 7, title: "Low Stock Book", author: "Author One", quantity: 3 },
    ],
    out_of_stock: [
      { book_id: 8, title: "Sold Out Book", author: "Author Two", quantity: 0 },
    ],
  },
};

const REPORT = {
  start_date: "2026-12-05",
  end_date: "2026-12-11",
  results: [
    {
      book_id: 1,
      book_title: "Dune",
      author: "Frank Herbert",
      cover_image: null,
      units_sold: 5,
    },
  ],
};

function renderPage() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  dashboardService.fetchDashboard.mockResolvedValue(DASHBOARD);
  reportService.fetchTopSelling.mockResolvedValue(REPORT);
});

describe("DashboardPage", () => {
  it("shows a dashboard skeleton while the initial request is pending", async () => {
    let resolveDashboard;
    dashboardService.fetchDashboard.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDashboard = resolve;
        })
    );
    renderPage();

    expect(screen.getByText(/loading dashboard/i)).toBeInTheDocument();

    resolveDashboard(DASHBOARD);

    expect(await screen.findByRole("heading", { name: "Active books" })).toBeInTheDocument();
    expect(screen.queryByText(/loading dashboard/i)).not.toBeInTheDocument();
  });

  it("renders the KPI values using backend totals and INR formatting", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Active books" })).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
    expect(screen.getByText(formatINR("12540.75"))).toBeInTheDocument();
  });

  it("renders an accessible seven-day chart with UTC date data", async () => {
    renderPage();

    expect(
      await screen.findByRole("img", { name: "Paid revenue by day" })
    ).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Daily paid revenue" });
    expect(within(table).getAllByRole("row")).toHaveLength(8);
    expect(within(table).getByText("2026-12-05")).toBeInTheDocument();
    expect(within(table).getByText("2026-12-11")).toBeInTheDocument();
    expect(within(table).getByText(formatINR("1250.00"))).toBeInTheDocument();
    expect(screen.getByText("2026-12-05 to 2026-12-11 (UTC)")).toBeInTheDocument();
  });

  it("renders recent orders with customer, payment, status and detail links", async () => {
    renderPage();

    expect(await screen.findByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("jane@example.com")).toBeInTheDocument();
    expect(screen.getByText("Online payment")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText("Paid")).toBeInTheDocument();
    expect(screen.getByText(formatINR("1499.97"))).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "ORD-20261211-000042" })
    ).toHaveAttribute("href", "/admin/orders/42");
  });

  it("loads top-selling books with the dashboard's exact date range", async () => {
    renderPage();

    await waitFor(() =>
      expect(reportService.fetchTopSelling).toHaveBeenCalledWith({
        startDate: "2026-12-05",
        endDate: "2026-12-11",
      })
    );
    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("Paid sales from 2026-12-05 to 2026-12-11.")).toBeInTheDocument();
  });

  it("renders low-stock and out-of-stock groups with quantities", async () => {
    renderPage();

    expect(await screen.findByRole("heading", { name: "Low stock" })).toBeInTheDocument();
    expect(screen.getByText("Low Stock Book")).toBeInTheDocument();
    expect(screen.getByText("3 left")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Out of stock" })).toBeInTheDocument();
    expect(screen.getByText("Sold Out Book")).toBeInTheDocument();
    expect(screen.getByText("0 in stock")).toBeInTheDocument();
    expect(
      screen.getByText("Active books at or below 5 units, including titles with no stock.")
    ).toBeInTheDocument();
  });

  it("links quick actions to the existing admin pages", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Active books" });

    expect(screen.getByRole("link", { name: /add book/i })).toHaveAttribute(
      "href",
      "/admin/books"
    );
    expect(screen.getByRole("link", { name: /add genre/i })).toHaveAttribute(
      "href",
      "/admin/genres"
    );
    expect(screen.getByRole("link", { name: /manage orders/i })).toHaveAttribute(
      "href",
      "/admin/orders"
    );
  });

  it("shows a dashboard error and retries the request", async () => {
    const user = userEvent.setup();
    dashboardService.fetchDashboard
      .mockRejectedValueOnce({ response: { status: 500, data: { detail: "Dashboard down" } } })
      .mockResolvedValueOnce(DASHBOARD);
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Dashboard down");

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByRole("heading", { name: "Active books" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps top-selling failures isolated and retries that card only", async () => {
    const user = userEvent.setup();
    reportService.fetchTopSelling
      .mockRejectedValueOnce({ response: { status: 500, data: { detail: "Report down" } } })
      .mockResolvedValueOnce(REPORT);
    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Active books" })
    ).toBeInTheDocument();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Report down");
    expect(screen.getByText("Lifetime paid revenue")).toBeInTheDocument();

    await user.click(
      within(alert).getByRole("button", { name: /retry top-selling books/i })
    );

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(dashboardService.fetchDashboard).toHaveBeenCalledTimes(1);
  });

  it("renders safe empty states for orders, sales, top sellers and inventory", async () => {
    dashboardService.fetchDashboard.mockResolvedValue({
      ...DASHBOARD,
      stats: {
        ...DASHBOARD.stats,
        total_books: 0,
        total_genres: 0,
        total_orders: 0,
        paid_revenue: "0.00",
        low_stock_books: 0,
        out_of_stock_books: 0,
      },
      sales_overview: DASHBOARD.sales_overview.map((point) => ({
        ...point,
        revenue: "0.00",
        order_count: 0,
      })),
      recent_orders: [],
      inventory_alerts: {
        threshold: 5,
        low_stock: [],
        out_of_stock: [],
      },
    });
    reportService.fetchTopSelling.mockResolvedValue({ ...REPORT, results: [] });
    renderPage();

    expect(await screen.findByText("No orders yet.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByText("No paid sales in this period.")).toHaveLength(2)
    );
    expect(
      screen.getByText("All active books currently have stock above the low-stock threshold.")
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Paid revenue by day" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Daily paid revenue" })).toBeInTheDocument();
  });
});
