import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as reportService from "../../services/reportService";
import ReportsPage from "./ReportsPage";

vi.mock("../../services/reportService", () => ({
  fetchTopSelling: vi.fn(),
}));

const DEFAULT_RANGE = { start_date: "2026-11-25", end_date: "2026-12-02" };

const ROWS = [
  {
    book_id: 1,
    book_title: "Dune",
    author: "Frank Herbert",
    cover_image: null,
    units_sold: 5,
  },
  {
    book_id: 2,
    book_title: "Emma",
    author: "Jane Austen",
    cover_image: null,
    units_sold: 4,
  },
];

function renderPage() {
  return render(<ReportsPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  reportService.fetchTopSelling.mockResolvedValue({ ...DEFAULT_RANGE, results: ROWS });
});

describe("ReportsPage", () => {
  it("shows a loading state before rendering results", async () => {
    let resolveFetch;
    reportService.fetchTopSelling.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    renderPage();

    expect(screen.getByText(/loading report/i)).toBeInTheDocument();

    resolveFetch({ ...DEFAULT_RANGE, results: [ROWS[0]] });

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByText(/loading report/i)).not.toBeInTheDocument();
  });

  it("loads the default range without date params and seeds the inputs from the response", async () => {
    renderPage();

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(reportService.fetchTopSelling).toHaveBeenCalledWith({
      startDate: "",
      endDate: "",
    });
    expect(screen.getByLabelText("Start date")).toHaveValue("2026-11-25");
    expect(screen.getByLabelText("End date")).toHaveValue("2026-12-02");
    expect(
      screen.getByText("Paid sales from 2026-11-25 to 2026-12-02 (UTC).")
    ).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("Emma")).toBeInTheDocument();
  });

  it("applies a custom date range", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    reportService.fetchTopSelling.mockResolvedValueOnce({
      start_date: "2026-11-01",
      end_date: "2026-11-10",
      results: [
        {
          book_id: 3,
          book_title: "Middlemarch",
          author: "George Eliot",
          cover_image: null,
          units_sold: 9,
        },
      ],
    });

    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-11-10" } });
    await user.click(screen.getByRole("button", { name: /apply/i }));

    expect(await screen.findByText("Middlemarch")).toBeInTheDocument();
    expect(reportService.fetchTopSelling).toHaveBeenLastCalledWith({
      startDate: "2026-11-01",
      endDate: "2026-11-10",
    });
    expect(screen.getByText("Paid sales from 2026-11-01 to 2026-11-10 (UTC).")).toBeInTheDocument();
  });

  it("rejects an end date before the start date without calling the API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-11-10" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-11-01" } });
    await user.click(screen.getByRole("button", { name: /apply/i }));

    expect(
      await screen.findByText("End date must be on or after the start date.")
    ).toBeInTheDocument();
    expect(reportService.fetchTopSelling).toHaveBeenCalledTimes(1);
  });

  it("shows an empty state when no orders match", async () => {
    reportService.fetchTopSelling.mockResolvedValue({ ...DEFAULT_RANGE, results: [] });
    renderPage();

    expect(await screen.findByText("No paid sales in this range.")).toBeInTheDocument();
  });

  it("shows an error with retry", async () => {
    const user = userEvent.setup();
    reportService.fetchTopSelling
      .mockRejectedValueOnce({ response: { status: 500, data: { detail: "Boom" } } })
      .mockResolvedValueOnce({ ...DEFAULT_RANGE, results: ROWS });
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("surfaces server field errors for an invalid range", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    reportService.fetchTopSelling.mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          code: "invalid",
          fields: { end_date: ["Maximum range is 1 year."] },
        },
      },
    });

    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2024-01-01" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-01-01" } });
    await user.click(screen.getByRole("button", { name: /apply/i }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Maximum range is 1 year.")
    );
  });
});
