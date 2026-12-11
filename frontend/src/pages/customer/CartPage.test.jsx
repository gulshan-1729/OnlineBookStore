import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../../api/client";
import { AuthProvider } from "../../context/AuthContext";
import { CartProvider } from "../../context/CartContext";
import { ToastProvider } from "../../context/ToastContext";
import * as authService from "../../services/authService";
import * as cartService from "../../services/cartService";
import CartPage from "./CartPage";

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

const DUNE_ITEM = {
  id: 10,
  book: {
    id: 7,
    title: "Dune",
    author: "Frank Herbert",
    price: "499.00",
    cover_image: null,
    genre_name: "Fiction",
  },
  quantity: 2,
  unit_price: "499.00",
  line_total: "998.00",
  stock_quantity: 3,
  can_increment: true,
};

const HYPERION_ITEM = {
  id: 11,
  book: {
    id: 8,
    title: "Hyperion",
    author: "Dan Simmons",
    price: "399.00",
    cover_image: null,
    genre_name: "Sci-Fi",
  },
  quantity: 3,
  unit_price: "399.00",
  line_total: "1197.00",
  stock_quantity: 3,
  can_increment: false,
};

const CART = {
  id: 3,
  items: [DUNE_ITEM, HYPERION_ITEM],
  item_count: 2,
  total_quantity: 5,
  subtotal: "2195.00",
};

const EMPTY_CART = { id: null, items: [], item_count: 0, total_quantity: 0, subtotal: "0.00" };

function renderCartPage() {
  return render(
    <MemoryRouter initialEntries={["/cart"]}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route path="/cart" element={<CartPage />} />
              <Route path="/catalog" element={<div>Catalog page</div>} />
              <Route path="/checkout" element={<div>Checkout page</div>} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

function mockCustomer() {
  authService.refreshSession.mockResolvedValue({ access: "token" });
  authService.fetchMe.mockResolvedValue({ id: 1, email: "jane@example.com", role: "CUSTOMER" });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCustomer();
  cartService.fetchCart.mockResolvedValue(CART);
});

afterEach(() => {
  setAccessToken(null);
});

describe("CartPage", () => {
  it("renders server-confirmed lines, quantities, totals, and links", async () => {
    renderCartPage();

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hyperion" })).toBeInTheDocument();
    expect(screen.getByText("Frank Herbert")).toBeInTheDocument();
    expect(screen.getByText("₹499.00 each")).toBeInTheDocument();
    expect(screen.getByText("₹998.00")).toBeInTheDocument();
    expect(screen.getByText("₹1,197.00")).toBeInTheDocument();
    expect(screen.getByText("Items (5 units)")).toBeInTheDocument();
    expect(screen.getAllByText("₹2,195.00")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Continue Shopping" })).toHaveAttribute(
      "href",
      "/catalog"
    );
    expect(screen.getByRole("button", { name: "Proceed to Checkout" })).toBeEnabled();
  });

  it("increments a line quantity using the server response", async () => {
    const user = userEvent.setup();
    cartService.updateCartItem.mockResolvedValue({
      ...CART,
      items: [
        { ...DUNE_ITEM, quantity: 3, line_total: "1497.00", can_increment: false },
        HYPERION_ITEM,
      ],
      total_quantity: 6,
      subtotal: "2694.00",
    });

    renderCartPage();
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: "Increase quantity of Dune" }));

    await waitFor(() => expect(cartService.updateCartItem).toHaveBeenCalledWith(7, 3));
    expect(await screen.findByText("₹1,497.00")).toBeInTheDocument();
    expect(screen.getAllByText("₹2,694.00")).toHaveLength(2);
  });

  it("enforces per-line stock limits from the server payload", async () => {
    renderCartPage();
    await screen.findByRole("heading", { name: "Hyperion" });

    const rows = screen.getAllByRole("listitem");
    const hyperionRow = rows[1];

    expect(
      within(hyperionRow).getByRole("button", { name: "Increase quantity of Hyperion" })
    ).toBeDisabled();
    expect(within(hyperionRow).getByText(/maximum quantity reached/i)).toBeInTheDocument();
    expect(
      within(hyperionRow).getByRole("button", { name: "Decrease quantity of Hyperion" })
    ).toBeEnabled();
  });

  it("removes a line item", async () => {
    const user = userEvent.setup();
    cartService.removeCartItem.mockResolvedValue({
      id: CART.id,
      items: [HYPERION_ITEM],
      item_count: 1,
      total_quantity: 3,
      subtotal: "1197.00",
    });

    renderCartPage();
    await screen.findByRole("heading", { name: "Dune" });

    const rows = screen.getAllByRole("listitem");
    await user.click(within(rows[0]).getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(cartService.removeCartItem).toHaveBeenCalledWith(7));
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Dune" })).not.toBeInTheDocument()
    );
    expect(screen.getByText("Item removed from your cart.")).toBeInTheDocument();
  });

  it("shows the empty state with a catalog link and no checkout action", async () => {
    cartService.fetchCart.mockResolvedValue(EMPTY_CART);

    renderCartPage();

    await waitFor(() => expect(cartService.fetchCart).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.queryByText("Loading your cart…")).not.toBeInTheDocument()
    );
    expect(screen.getByText("Your cart is empty")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse Books" })).toHaveAttribute(
      "href",
      "/catalog"
    );
    expect(
      screen.queryByRole("button", { name: "Proceed to Checkout" })
    ).not.toBeInTheDocument();
  });

  it("shows an accessible loading state", async () => {
    cartService.fetchCart.mockReturnValue(new Promise(() => {}));

    renderCartPage();

    expect(await screen.findByText("Loading your cart…")).toBeInTheDocument();
  });

  it("shows a fetch error and retries", async () => {
    const user = userEvent.setup();
    cartService.fetchCart
      .mockRejectedValueOnce({ response: { data: { detail: "Cart unavailable." } } })
      .mockResolvedValueOnce(CART);

    renderCartPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Cart unavailable.");

    await user.click(within(alert).getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "Dune" })).toBeInTheDocument();
    expect(cartService.fetchCart).toHaveBeenCalledTimes(2);
  });

  it("navigates to checkout when the cart is not empty", async () => {
    const user = userEvent.setup();
    renderCartPage();
    await screen.findByRole("heading", { name: "Dune" });

    await user.click(screen.getByRole("button", { name: "Proceed to Checkout" }));

    expect(screen.getByText("Checkout page")).toBeInTheDocument();
  });
});
