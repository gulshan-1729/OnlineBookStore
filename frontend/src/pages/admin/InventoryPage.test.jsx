import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "../../context/ToastContext";
import * as inventoryService from "../../services/inventoryService";
import InventoryPage from "./InventoryPage";

vi.mock("../../services/inventoryService", () => ({
  fetchStock: vi.fn(),
  updateStock: vi.fn(),
}));

const DUNE = {
  book_id: 1,
  title: "Dune",
  author: "Frank Herbert",
  quantity: 10,
  updated_at: "2026-11-20T09:00:00Z",
  exists: true,
};

const EMMA = {
  book_id: 2,
  title: "Emma",
  author: "Jane Austen",
  quantity: 0,
  updated_at: null,
  exists: false,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <InventoryPage />
      </ToastProvider>
    </MemoryRouter>
  );
}

function makeRow(index) {
  return {
    book_id: index,
    title: `Book ${index}`,
    author: "Author",
    quantity: index,
    updated_at: "2026-11-20T09:00:00Z",
    exists: true,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  inventoryService.fetchStock.mockResolvedValue({ count: 2, results: [DUNE, EMMA] });
});

describe("InventoryPage", () => {
  it("shows a loading state before rendering rows", async () => {
    let resolveFetch;
    inventoryService.fetchStock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        })
    );
    renderPage();

    expect(screen.getByText(/loading inventory/i)).toBeInTheDocument();

    resolveFetch({ count: 1, results: [DUNE] });

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByText(/loading inventory/i)).not.toBeInTheDocument();
  });

  it("renders stock rows with a placeholder for missing timestamps", async () => {
    renderPage();

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("Emma")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    inventoryService.fetchStock.mockResolvedValue({ count: 0, results: [] });
    renderPage();

    expect(await screen.findByText("No books match your search.")).toBeInTheDocument();
  });

  it("shows an error with retry", async () => {
    const user = userEvent.setup();
    inventoryService.fetchStock
      .mockRejectedValueOnce({ response: { status: 500, data: { detail: "Boom" } } })
      .mockResolvedValueOnce({ count: 1, results: [DUNE] });
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Dune")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("debounces search and resets to the first page", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    await user.type(screen.getByLabelText(/search by title/i), "dune");

    await waitFor(
      () =>
        expect(inventoryService.fetchStock).toHaveBeenLastCalledWith({
          search: "dune",
          page: 1,
          pageSize: 12,
        }),
      { timeout: 2000 }
    );
  });

  it("paginates through results", async () => {
    const user = userEvent.setup();
    const firstPage = Array.from({ length: 12 }, (_, index) => makeRow(index + 1));
    inventoryService.fetchStock.mockImplementation(({ page: requested }) =>
      Promise.resolve(
        requested === 1
          ? { count: 13, results: firstPage }
          : { count: 13, results: [makeRow(13)] }
      )
    );
    renderPage();

    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next/i }));

    await waitFor(() =>
      expect(inventoryService.fetchStock).toHaveBeenLastCalledWith({
        search: "",
        page: 2,
        pageSize: 12,
      })
    );
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByText("Book 13")).toBeInTheDocument();
  });

  it("saves an inline edit and shows a success toast", async () => {
    const user = userEvent.setup();
    inventoryService.updateStock.mockResolvedValue({ ...DUNE, quantity: 25 });
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getAllByRole("button", { name: /^edit$/i })[0]);
    const input = screen.getByLabelText("Quantity for Dune");
    await user.clear(input);
    await user.type(input, "25");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => expect(inventoryService.updateStock).toHaveBeenCalledWith(1, 25));
    expect(await screen.findByText("Stock updated.")).toBeInTheDocument();
    expect(screen.getByText("25")).toBeInTheDocument();
    expect(screen.queryByLabelText("Quantity for Dune")).not.toBeInTheDocument();
  });

  it("rejects fractional quantities without calling the API", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getAllByRole("button", { name: /^edit$/i })[0]);
    const input = screen.getByLabelText("Quantity for Dune");
    await user.clear(input);
    await user.type(input, "25.5");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(await screen.findByText(/whole number between 0 and 1000000/i)).toBeInTheDocument();
    expect(inventoryService.updateStock).not.toHaveBeenCalled();
  });

  it("shows server field errors for the quantity", async () => {
    const user = userEvent.setup();
    inventoryService.updateStock.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          code: "invalid",
          fields: { quantity: ["Ensure this value is less than or equal to 1000000."] },
        },
      },
    });
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getAllByRole("button", { name: /^edit$/i })[0]);
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    expect(
      await screen.findByText("Ensure this value is less than or equal to 1000000.")
    ).toBeInTheDocument();
  });

  it("cancels an edit without changing the row", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Dune");

    await user.click(screen.getAllByRole("button", { name: /^edit$/i })[0]);
    const input = screen.getByLabelText("Quantity for Dune");
    await user.clear(input);
    await user.type(input, "99");
    await user.click(screen.getByRole("button", { name: /^cancel$/i }));

    expect(inventoryService.updateStock).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Quantity for Dune")).not.toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
  });
});
