import { StrictMode } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../../context/AuthContext";
import { CartProvider } from "../../context/CartContext";
import { ToastProvider } from "../../context/ToastContext";
import * as authService from "../../services/authService";
import { fetchBooks } from "../../services/bookService";
import * as cartService from "../../services/cartService";
import HomePage from "./HomePage";

vi.mock("../../services/bookService", () => ({
  fetchBooks: vi.fn(),
  fetchBookById: vi.fn(),
}));

vi.mock("../../services/authService", () => ({
  refreshSession: vi.fn(),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../../services/cartService", () => ({
  MAX_LINE_QUANTITY: 99,
  fetchCart: vi.fn(),
  addCartItem: vi.fn(),
  updateCartItem: vi.fn(),
  removeCartItem: vi.fn(),
  clearCart: vi.fn(),
}));

function makeBook(index) {
  return {
    id: index,
    title: `Book ${index}`,
    author: `Author ${index}`,
    price: "199.00",
    cover_image: null,
    genre: { id: 1, name: "Fiction" },
    stock_quantity: 2,
    in_stock: true,
  };
}

const EIGHT_BOOKS = Array.from({ length: 8 }, (_, index) => makeBook(index + 1));

function booksResponse(results) {
  return { count: results.length, next: null, previous: null, results };
}

function renderHome() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/catalog" element={<div>Catalog page</div>} />
              <Route path="/books/:id" element={<div>Book detail page</div>} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

afterEach(async () => {
  await act(async () => {});
});

beforeEach(() => {
  vi.clearAllMocks();
  authService.refreshSession.mockRejectedValue(new Error("no session"));
  cartService.fetchCart.mockResolvedValue({
    id: null,
    items: [],
    item_count: 0,
    total_quantity: 0,
    subtotal: "0.00",
  });
});

describe("HomePage", () => {
  it("renders the hero with a Browse Books call to action", async () => {
    fetchBooks.mockReturnValue(new Promise(() => {}));

    renderHome();
    await act(async () => {});

    expect(screen.getByRole("heading", { level: 1, name: "Find your next read" })).toBeInTheDocument();
    expect(
      screen.getByText("Explore books across genres and discover your next favourite.")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse Books" })).toHaveAttribute(
      "href",
      "/catalog"
    );
  });

  it("navigates to the catalog from the hero CTA", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse([]));

    renderHome();
    await user.click(screen.getByRole("link", { name: "Browse Books" }));

    expect(screen.getByText("Catalog page")).toBeInTheDocument();
  });

  it("shows an accessible loading state without hiding the hero", async () => {
    fetchBooks.mockReturnValue(new Promise(() => {}));

    renderHome();
    await act(async () => {});

    expect(screen.getByRole("status")).toHaveTextContent("Loading books…");
    expect(screen.getByRole("heading", { name: "Find your next read" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Explore Books" })).toBeInTheDocument();
  });

  it("loads the first eight books through the existing service", async () => {
    fetchBooks.mockResolvedValue(booksResponse(EIGHT_BOOKS));

    renderHome();

    expect(await screen.findByRole("link", { name: "Book 1" })).toHaveAttribute(
      "href",
      "/books/1"
    );
    expect(
      screen.getAllByRole("link", { name: /^Book \d+$/ }).length
    ).toBe(8);
    expect(fetchBooks).toHaveBeenCalledWith({ page_size: 8 });
    expect(fetchBooks).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/featured|trending|bestseller/i)).not.toBeInTheDocument();
  });

  it("navigates to a book detail page from a card", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse(EIGHT_BOOKS));

    renderHome();
    await user.click(await screen.findByRole("link", { name: "Book 3" }));

    expect(screen.getByText("Book detail page")).toBeInTheDocument();
  });

  it("navigates to the catalog from the browse-all link", async () => {
    const user = userEvent.setup();
    fetchBooks.mockResolvedValue(booksResponse(EIGHT_BOOKS));

    renderHome();
    await screen.findByRole("link", { name: "Book 1" });
    await user.click(screen.getByRole("link", { name: "Browse all books" }));

    expect(screen.getByText("Catalog page")).toBeInTheDocument();
  });

  it("shows an empty state while keeping the hero visible", async () => {
    fetchBooks.mockResolvedValue(booksResponse([]));

    renderHome();

    expect(
      await screen.findByText("No books are available right now. Please check back soon.")
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Find your next read" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse Books" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Book \d+$/ })).not.toBeInTheDocument();
  });

  it("shows a friendly error with a retry action", async () => {
    fetchBooks.mockRejectedValue(new Error("boom"));

    renderHome();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to load books right now. Please try again.");
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Find your next read" })).toBeInTheDocument();
  });

  it("issues a new request when retrying", async () => {
    const user = userEvent.setup();
    fetchBooks
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue(booksResponse([makeBook(1)]));

    renderHome();

    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByRole("link", { name: "Book 1" })).toBeInTheDocument();
    expect(fetchBooks).toHaveBeenCalledTimes(2);
  });

  it("requests books only once under StrictMode", async () => {
    fetchBooks.mockResolvedValue(booksResponse([makeBook(1)]));

    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/"]}>
          <ToastProvider>
            <AuthProvider>
              <CartProvider>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                </Routes>
              </CartProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </StrictMode>
    );

    expect(await screen.findByRole("link", { name: "Book 1" })).toBeInTheDocument();
    expect(fetchBooks).toHaveBeenCalledTimes(1);
  });
});
