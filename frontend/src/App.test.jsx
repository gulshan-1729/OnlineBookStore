import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { setAccessToken } from "./api/client";
import * as authService from "./services/authService";

vi.mock("./services/bookService", () => ({
  fetchBooks: vi.fn().mockResolvedValue({ count: 0, next: null, previous: null, results: [] }),
  fetchBookById: vi.fn().mockResolvedValue({
    id: 7,
    title: "Dune",
    author: "Frank Herbert",
    price: "499.00",
    cover_image: null,
    genre: { id: 1, name: "Fiction" },
    stock_quantity: 3,
    in_stock: true,
  }),
}));

vi.mock("./services/genreService", () => ({
  fetchGenres: vi.fn().mockResolvedValue([]),
}));

vi.mock("./services/authService", () => ({
  refreshSession: vi.fn().mockRejectedValue(new Error("no session")),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("./services/cartService", () => ({
  MAX_LINE_QUANTITY: 99,
  fetchCart: vi.fn().mockResolvedValue({
    id: null,
    items: [],
    item_count: 0,
    total_quantity: 0,
    subtotal: "0.00",
  }),
  addCartItem: vi.fn(),
  updateCartItem: vi.fn(),
  removeCartItem: vi.fn(),
  clearCart: vi.fn(),
}));

vi.mock("./services/adminBookService", () => ({
  fetchAdminBooks: vi.fn().mockResolvedValue({
    count: 0,
    next: null,
    previous: null,
    results: [],
  }),
  fetchAdminBook: vi.fn(),
  createAdminBook: vi.fn(),
  updateAdminBook: vi.fn(),
  archiveAdminBook: vi.fn(),
}));

vi.mock("./services/adminGenreService", () => ({
  fetchGenres: vi.fn().mockResolvedValue([]),
  createGenre: vi.fn(),
  updateGenre: vi.fn(),
  deleteGenre: vi.fn(),
}));

vi.mock("./services/adminOrderService", () => ({
  fetchAdminOrders: vi.fn().mockResolvedValue({
    count: 0,
    next: null,
    previous: null,
    results: [],
  }),
  fetchAdminOrder: vi.fn().mockResolvedValue({
    id: 43,
    order_number: "ORD-20261101-000043",
    status: { id: 1, name: "Pending", code: "PENDING" },
    is_paid: false,
    paid_at: null,
    payment_method: "COD",
    created_at: "2026-11-01T10:00:00Z",
    customer_name: "Jane Doe",
    customer_email: "jane@example.com",
    customer_phone: "9876543210",
    shipping_address: "12 Main Street, Pune",
    subtotal: "998.00",
    items: [],
  }),
  fetchAdminOrderStatuses: vi.fn().mockResolvedValue([
    { id: 1, name: "Pending", code: "PENDING", sort_order: 1 },
    { id: 2, name: "Shipped", code: "SHIPPED", sort_order: 2 },
    { id: 3, name: "Delivered", code: "DELIVERED", sort_order: 3 },
    { id: 4, name: "Cancelled", code: "CANCELLED", sort_order: 4 },
    { id: 5, name: "Returned", code: "RETURNED", sort_order: 5 },
    { id: 6, name: "Refund", code: "REFUND", sort_order: 6 },
  ]),
  updateAdminOrderStatus: vi.fn(),
  updateAdminOrderPayment: vi.fn(),
}));

vi.mock("./services/orderService", () => ({
  fetchOrders: vi.fn().mockResolvedValue({
    count: 0,
    next: null,
    previous: null,
    results: [],
  }),
  fetchOrderById: vi.fn().mockResolvedValue({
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
    items: [],
  }),
}));

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  );
}

afterEach(() => {
  setAccessToken(null);
});

describe("App routing shell", () => {
  it("renders the storefront home page", async () => {
    renderAt("/");

    expect(screen.getByRole("heading", { name: /find your next read/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse Books" })).toHaveAttribute(
      "href",
      "/catalog"
    );
    expect(
      await screen.findByText(/no books are available right now/i)
    ).toBeInTheDocument();
  });

  it("renders a 404 page with the storefront chrome for unknown routes", async () => {
    renderAt("/missing");

    expect(screen.getByRole("heading", { name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return to the store" })).toHaveAttribute(
      "href",
      "/"
    );
    expect(screen.getByRole("link", { name: /skip to content/i })).toHaveAttribute(
      "href",
      "#main"
    );
    expect(screen.getByRole("navigation", { name: /main navigation/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByText(/django \+ react rebuild/i)).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  });

  it.each([
    ["/", "Home — Online Book Store"],
    ["/catalog", "Catalog — Online Book Store"],
    ["/books/7", "Book Details — Online Book Store"],
    ["/login", "Sign In — Online Book Store"],
    ["/register", "Create Account — Online Book Store"],
    ["/missing", "Not Found — Online Book Store"],
  ])("sets the document title for %s", async (path, title) => {
    renderAt(path);

    await waitFor(() => expect(document.title).toBe(title));
  });

  it("uses the sign-in title after redirecting anonymous users from /account", async () => {
    renderAt("/account");

    await waitFor(() => expect(document.title).toBe("Sign In — Online Book Store"));
    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
  });

  it("uses the account title for signed-in customers", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
      full_name: "Jane Doe",
      phone_number: "",
      date_joined: "2026-01-01T00:00:00Z",
    });

    renderAt("/account");

    expect(await screen.findByRole("heading", { name: /my account/i })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Account — Online Book Store"));
  });

  it("redirects anonymous visitors from /cart to sign in", async () => {
    renderAt("/cart");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Sign In — Online Book Store"));
  });

  it("renders the cart page for signed-in customers", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
      full_name: "Jane Doe",
      phone_number: "",
      date_joined: "2026-01-01T00:00:00Z",
    });

    renderAt("/cart");

    expect(await screen.findByText("Your cart is empty")).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Cart — Online Book Store"));
  });

  it("redirects anonymous visitors from /checkout to sign in", async () => {
    renderAt("/checkout");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Sign In — Online Book Store"));
  });

  it("redirects anonymous visitors from the order confirmation to sign in", async () => {
    renderAt("/checkout/success");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
  });

  it("renders checkout for signed-in customers", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
      full_name: "Jane Doe",
      phone_number: "9876543210",
      date_joined: "2026-01-01T00:00:00Z",
    });

    renderAt("/checkout");

    expect(await screen.findByRole("heading", { name: "Checkout" })).toBeInTheDocument();
    expect(await screen.findByText("Your cart is empty")).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Checkout — Online Book Store"));
  });

  it("renders the safe confirmation fallback for direct visits", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
    });

    renderAt("/checkout/success");

    expect(await screen.findByText("No order to display")).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Order Confirmed — Online Book Store"));
  });

  it("redirects anonymous visitors from /orders to sign in", async () => {
    renderAt("/orders");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Sign In — Online Book Store"));
    expect(screen.queryByRole("link", { name: "My Orders" })).not.toBeInTheDocument();
  });

  it("redirects anonymous visitors from an order detail to sign in", async () => {
    renderAt("/orders/42");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
  });

  it("renders the signed-in customer's order history", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
    });

    renderAt("/orders");

    expect(await screen.findByRole("heading", { name: "My Orders" })).toBeInTheDocument();
    expect(
      await screen.findByText("You haven't placed any orders yet")
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("My Orders — Online Book Store"));
  });

  it("renders the signed-in customer's order detail", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
    });

    renderAt("/orders/42");

    expect(
      await screen.findByRole("heading", { name: "ORD-20261210-000042" })
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Order Details — Online Book Store"));
  });

  it("keeps unknown admin paths behind the admin guard", async () => {
    renderAt("/admin/unknown");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Sign In — Online Book Store"));
  });

  it("renders unknown admin paths inside the admin layout for admins", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "admin@example.com",
      role: "ADMIN",
    });

    renderAt("/admin/unknown");

    expect(await screen.findByRole("navigation", { name: /admin navigation/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /page not found/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Store" })).toHaveAttribute("href", "/");
    await waitFor(() => expect(document.title).toBe("Admin — Online Book Store"));
  });

  it("redirects anonymous visitors from the admin books page to sign in", async () => {
    renderAt("/admin/books");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: /admin navigation/i })
    ).not.toBeInTheDocument();
  });

  it("redirects customers away from the admin books page", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
    });

    renderAt("/admin/books");

    expect(
      await screen.findByRole("heading", { name: /find your next read/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: /admin navigation/i })
    ).not.toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Home — Online Book Store"));
  });

  it("renders the admin books page for admins", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "admin@example.com",
      role: "ADMIN",
    });

    renderAt("/admin/books");

    expect(await screen.findByRole("heading", { name: "Books" })).toBeInTheDocument();
    expect(await screen.findByText("No books yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Genres" })).toHaveAttribute(
      "href",
      "/admin/genres"
    );
    await waitFor(() => expect(document.title).toBe("Admin — Online Book Store"));
  });

  it("renders the admin genres page for admins", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "admin@example.com",
      role: "ADMIN",
    });

    renderAt("/admin/genres");

    expect(await screen.findByRole("heading", { name: "Genres" })).toBeInTheDocument();
    expect(await screen.findByText("No genres yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Books" })).toHaveAttribute(
      "href",
      "/admin/books"
    );
    await waitFor(() => expect(document.title).toBe("Admin — Online Book Store"));
  });

  it("redirects anonymous visitors from the admin orders page to sign in", async () => {
    renderAt("/admin/orders");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: /admin navigation/i })
    ).not.toBeInTheDocument();
  });

  it("redirects customers away from admin orders", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
    });

    renderAt("/admin/orders");

    expect(
      await screen.findByRole("heading", { name: /find your next read/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("navigation", { name: /admin navigation/i })
    ).not.toBeInTheDocument();
  });

  it("renders the admin orders page and navigation for admins", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "admin@example.com",
      role: "ADMIN",
    });

    renderAt("/admin/orders");

    expect(await screen.findByRole("heading", { name: "Orders" })).toBeInTheDocument();
    expect(await screen.findByText("No orders yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute(
      "href",
      "/admin/orders"
    );
    expect(screen.getByRole("link", { name: "Inventory" })).toHaveAttribute(
      "href",
      "/admin/inventory"
    );
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Admin — Online Book Store"));
  });

  it("redirects anonymous visitors from an admin order detail to sign in", async () => {
    renderAt("/admin/orders/43");

    expect(await screen.findByRole("heading", { name: /^sign in$/i })).toBeInTheDocument();
  });

  it("redirects customers away from an admin order detail", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "jane@example.com",
      role: "CUSTOMER",
    });

    renderAt("/admin/orders/43");

    expect(
      await screen.findByRole("heading", { name: /find your next read/i })
    ).toBeInTheDocument();
  });

  it("renders an admin order detail for admins", async () => {
    authService.refreshSession.mockResolvedValueOnce({ access: "token" });
    authService.fetchMe.mockResolvedValueOnce({
      id: 1,
      email: "admin@example.com",
      role: "ADMIN",
    });

    renderAt("/admin/orders/43");

    expect(
      await screen.findByRole("heading", { name: "ORD-20261101-000043" })
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Customer details" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Shipped" })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe("Admin — Online Book Store"));
  });
});
