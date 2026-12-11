import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../api/client";
import { AuthProvider } from "../context/AuthContext";
import { CartProvider } from "../context/CartContext";
import { ToastProvider } from "../context/ToastContext";
import * as authService from "../services/authService";
import * as cartService from "../services/cartService";
import StoreLayout from "./StoreLayout";

vi.mock("../services/authService", () => ({
  refreshSession: vi.fn(),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../services/cartService", () => ({
  MAX_LINE_QUANTITY: 99,
  fetchCart: vi.fn(),
  addCartItem: vi.fn(),
  updateCartItem: vi.fn(),
  removeCartItem: vi.fn(),
  clearCart: vi.fn(),
}));

function renderLayout(initialEntries = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route element={<StoreLayout />}>
                <Route path="/" element={<div>Store home</div>} />
                <Route path="/catalog" element={<div>Catalog page</div>} />
              </Route>
              <Route path="/login" element={<div>Login page</div>} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

function mockSession(role) {
  authService.refreshSession.mockResolvedValue({ access: "token" });
  authService.fetchMe.mockResolvedValue({ id: 1, email: "jane@example.com", role });
}

beforeEach(() => {
  vi.clearAllMocks();
  cartService.fetchCart.mockResolvedValue({
    id: null,
    items: [],
    item_count: 0,
    total_quantity: 0,
    subtotal: "0.00",
  });
});

afterEach(() => {
  setAccessToken(null);
});

describe("StoreLayout navigation", () => {
  it("exposes a skip link and a main landmark", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no session"));
    const { container } = renderLayout();

    await screen.findByRole("link", { name: /sign in/i });
    expect(screen.getByRole("link", { name: /skip to content/i })).toHaveAttribute(
      "href",
      "#main"
    );
    expect(container.querySelector("main#main")).toBeInTheDocument();
  });

  it("shows Home, Catalog, Sign in, and Create account to anonymous visitors", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no session"));
    renderLayout();

    expect(await screen.findByRole("link", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Catalog" })).toHaveAttribute("href", "/catalog");
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute(
      "href",
      "/register"
    );
    expect(screen.queryByRole("link", { name: "Account" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "My Orders" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /admin/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sign out/i })).not.toBeInTheDocument();
  });

  it("shows Account and Sign out for customers, but no Admin link", async () => {
    mockSession("CUSTOMER");
    renderLayout();

    expect(await screen.findByRole("link", { name: "Account" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "My Orders" })).toHaveAttribute(
      "href",
      "/orders"
    );
    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /admin/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Create account" })).not.toBeInTheDocument();
  });

  it("shows the Admin link only for admins", async () => {
    mockSession("ADMIN");
    renderLayout();

    expect(await screen.findByRole("link", { name: /admin/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Create account" })).not.toBeInTheDocument();
  });

  it("signs out and returns to the anonymous navigation", async () => {
    const user = userEvent.setup();
    mockSession("CUSTOMER");
    authService.logout.mockResolvedValue(undefined);
    renderLayout();

    await user.click(await screen.findByRole("button", { name: /sign out/i }));

    await waitFor(() =>
      expect(screen.getByRole("link", { name: /sign in/i })).toBeInTheDocument()
    );
    expect(authService.logout).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link", { name: "Account" })).not.toBeInTheDocument();
  });

  it("links to the cart without a badge when it is empty", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no session"));
    renderLayout();

    await screen.findByRole("link", { name: /sign in/i });
    const cartLink = screen.getByRole("link", { name: "Cart" });
    expect(cartLink).toHaveAttribute("href", "/cart");
    expect(within(cartLink).queryByText(/^\d+$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });

  it("shows a live quantity badge from the server cart", async () => {
    mockSession("CUSTOMER");
    cartService.fetchCart.mockResolvedValue({
      id: 4,
      items: [],
      item_count: 1,
      total_quantity: 3,
      subtotal: "1497.00",
    });
    renderLayout();

    const cartLink = await screen.findByRole("link", { name: /3 items in cart/i });
    expect(cartLink).toHaveAttribute("href", "/cart");
    expect(within(cartLink).getByText("3")).toBeInTheDocument();
  });

  it("uses singular wording for a single unit in the cart badge", async () => {
    mockSession("CUSTOMER");
    cartService.fetchCart.mockResolvedValue({
      id: 4,
      items: [],
      item_count: 1,
      total_quantity: 1,
      subtotal: "499.00",
    });
    renderLayout();

    expect(await screen.findByRole("link", { name: /1 item in cart/i })).toBeInTheDocument();
  });

  it("does not keep Home active on other routes", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no session"));
    renderLayout();

    await screen.findByRole("link", { name: /sign in/i });
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Catalog" })).not.toHaveAttribute("aria-current");
  });

  it("marks Catalog active on the catalog route", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no session"));
    renderLayout(["/catalog"]);

    await screen.findByRole("link", { name: /sign in/i });
    expect(screen.getByRole("link", { name: "Catalog" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
  });
});
