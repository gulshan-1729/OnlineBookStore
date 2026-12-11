import { StrictMode } from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../../context/AuthContext";
import { CartProvider } from "../../context/CartContext";
import { ToastProvider } from "../../context/ToastContext";
import * as authService from "../../services/authService";
import { fetchBookById } from "../../services/bookService";
import * as cartService from "../../services/cartService";
import BookDetailPage from "./BookDetailPage";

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

const BOOK = {
  id: 7,
  title: "Dune",
  author: "Frank Herbert",
  price: "499.00",
  cover_image: "https://cdn.example.com/covers/dune.jpg",
  genre: { id: 1, name: "Fiction" },
  stock_quantity: 3,
  in_stock: true,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-02T00:00:00Z",
};

function NavTo({ to, label }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(to)}>
      {label}
    </button>
  );
}

function renderRoutes() {
  return (
    <>
      <Routes>
        <Route path="/books/:id" element={<BookDetailPage />} />
        <Route path="/catalog" element={<div>Catalog page</div>} />
      </Routes>
      <NavTo to="/books/8" label="Go to book 8" />
    </>
  );
}

function renderDetail(id = "7") {
  return render(
    <MemoryRouter initialEntries={[`/books/${id}`]}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>{renderRoutes()}</CartProvider>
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

describe("BookDetailPage", () => {
  it("shows an accessible loading state", async () => {
    fetchBookById.mockReturnValue(new Promise(() => {}));

    renderDetail();
    await act(async () => {});

    expect(screen.getByRole("status")).toHaveTextContent("Loading book…");
    expect(screen.getByRole("link", { name: /back to catalog/i })).toBeInTheDocument();
  });

  it("renders title, author, genre, price, cover, and stock", async () => {
    fetchBookById.mockResolvedValue(BOOK);

    renderDetail();

    expect(await screen.findByRole("heading", { level: 1, name: "Dune" })).toBeInTheDocument();
    expect(screen.getByText(/by Frank Herbert/)).toBeInTheDocument();
    expect(screen.getByText("Fiction")).toBeInTheDocument();
    expect(screen.getByText(/₹499/)).toBeInTheDocument();
    expect(screen.getByText("In stock (3)")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cover of Dune" })).toHaveAttribute(
      "src",
      BOOK.cover_image
    );
    expect(fetchBookById).toHaveBeenCalledWith("7");
    expect(fetchBookById).toHaveBeenCalledTimes(1);
  });

  it("falls back to the placeholder cover through BookCover", async () => {
    fetchBookById.mockResolvedValue({ ...BOOK, cover_image: null });

    renderDetail();

    const image = await screen.findByRole("img", { name: "Placeholder cover for Dune" });
    expect(image).toHaveAttribute("src", "/placeholder-cover.svg");
  });

  it("shows an out-of-stock badge", async () => {
    fetchBookById.mockResolvedValue({ ...BOOK, in_stock: false, stock_quantity: 0 });

    renderDetail();

    expect((await screen.findAllByText("Out of stock")).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Out of stock" })).toBeDisabled();
    expect(screen.queryByText(/in stock/i)).not.toBeInTheDocument();
  });

  it("links back to the catalog", async () => {
    const user = userEvent.setup();
    fetchBookById.mockResolvedValue(BOOK);

    renderDetail();
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("link", { name: /back to catalog/i }));

    expect(screen.getByText("Catalog page")).toBeInTheDocument();
  });

  it("shows a not-found state for a 404 response", async () => {
    fetchBookById.mockRejectedValue({ response: { status: 404 } });

    renderDetail();

    expect(await screen.findByRole("heading", { name: "Book not found" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /back to catalog/i }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /retry/i })).not.toBeInTheDocument();
  });

  it("shows a retryable error for non-404 responses", async () => {
    fetchBookById.mockRejectedValue({ response: { status: 500 } });

    renderDetail();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Something went wrong while loading this book.");
    expect(screen.getByRole("heading", { name: "Unable to load this book" })).toBeInTheDocument();
    expect(screen.queryByText("Book not found")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("retries after an API failure", async () => {
    const user = userEvent.setup();
    fetchBookById
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValue(BOOK);

    renderDetail();

    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: /retry/i }));

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(fetchBookById).toHaveBeenCalledTimes(2);
  });

  it("treats invalid route ids as not found without calling the API", async () => {
    const { unmount } = renderDetail("abc");
    await act(async () => {});

    expect(screen.getByRole("heading", { name: "Book not found" })).toBeInTheDocument();
    expect(fetchBookById).not.toHaveBeenCalled();

    unmount();
    renderDetail("0");
    await act(async () => {});

    expect(screen.getByRole("heading", { name: "Book not found" })).toBeInTheDocument();
    expect(fetchBookById).not.toHaveBeenCalled();
  });

  it("ignores stale responses after the route id changes", async () => {
    const user = userEvent.setup();
    let resolveFirst;
    fetchBookById.mockImplementation((id) => {
      if (id === "7") {
        return new Promise((resolve) => {
          resolveFirst = resolve;
        });
      }
      return Promise.resolve({ ...BOOK, id: 8, title: "Hyperion", author: "Dan Simmons" });
    });

    renderDetail();
    await user.click(screen.getByRole("button", { name: "Go to book 8" }));

    expect(await screen.findByRole("heading", { name: "Hyperion" })).toBeInTheDocument();

    await act(async () => {
      resolveFirst({ ...BOOK, title: "Stale title" });
      await Promise.resolve();
    });

    expect(screen.queryByText("Stale title")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hyperion" })).toBeInTheDocument();
  });

  it("caps the purchase quantity at the available stock", async () => {
    const user = userEvent.setup();
    fetchBookById.mockResolvedValue(BOOK);

    renderDetail();
    await screen.findByRole("heading", { name: "Dune" });

    const quantity = screen.getByRole("spinbutton", { name: "Quantity" });
    expect(quantity).toHaveValue(1);

    await user.click(screen.getByRole("button", { name: "Increase quantity" }));
    await user.click(screen.getByRole("button", { name: "Increase quantity" }));

    expect(quantity).toHaveValue(3);
    expect(screen.getByRole("button", { name: "Increase quantity" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Decrease quantity" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Add to cart" })).toBeEnabled();
    expect(screen.getByText(/maximum 3 per order/i)).toBeInTheDocument();
  });

  it("requests a book only once under StrictMode", async () => {
    fetchBookById.mockResolvedValue(BOOK);

    render(
      <StrictMode>
        <MemoryRouter initialEntries={["/books/7"]}>
          <ToastProvider>
            <AuthProvider>
              <CartProvider>
                <Routes>
                  <Route path="/books/:id" element={<BookDetailPage />} />
                </Routes>
              </CartProvider>
            </AuthProvider>
          </ToastProvider>
        </MemoryRouter>
      </StrictMode>
    );

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(fetchBookById).toHaveBeenCalledTimes(1);
  });
});
