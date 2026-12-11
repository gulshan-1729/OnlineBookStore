import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../../api/client";
import { AuthProvider } from "../../context/AuthContext";
import { CartProvider } from "../../context/CartContext";
import { ToastProvider } from "../../context/ToastContext";
import * as authService from "../../services/authService";
import * as cartService from "../../services/cartService";
import AddToCartButton from "./AddToCartButton";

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
  stock_quantity: 3,
  in_stock: true,
};

function cartWithQuantity(quantity) {
  return {
    id: 1,
    items: [],
    item_count: 1,
    total_quantity: quantity,
    subtotal: "499.00",
  };
}

function renderButton(book = BOOK) {
  return render(
    <MemoryRouter initialEntries={["/books/7"]}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route path="/books/:id" element={<AddToCartButton book={book} />} />
              <Route path="/login" element={<div>Login page</div>} />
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
  cartService.fetchCart.mockResolvedValue(cartWithQuantity(0));
});

afterEach(() => {
  setAccessToken(null);
});

describe("AddToCartButton", () => {
  it("guides anonymous visitors to sign in without calling the cart API", async () => {
    const user = userEvent.setup();
    authService.refreshSession.mockRejectedValue(new Error("no session"));
    renderButton();

    await user.click(screen.getByRole("button", { name: "Add to cart" }));

    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(
      screen.getByText(/please sign in to add books to your cart/i)
    ).toBeInTheDocument();
    expect(cartService.addCartItem).not.toHaveBeenCalled();
  });

  it("adds the book for a signed-in customer and confirms with a toast", async () => {
    const user = userEvent.setup();
    mockCustomer();
    cartService.addCartItem.mockResolvedValue(cartWithQuantity(1));
    renderButton();

    await waitFor(() => expect(cartService.fetchCart).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Add to cart" }));

    await waitFor(() => expect(cartService.addCartItem).toHaveBeenCalledWith(7, 1));
    expect(await screen.findByText(/added .*dune.* to your cart/i)).toBeInTheDocument();
  });

  it("reports a stock conflict from the server", async () => {
    const user = userEvent.setup();
    mockCustomer();
    cartService.addCartItem.mockRejectedValue({
      response: {
        status: 409,
        data: {
          detail: "Only 2 item(s) available.",
          fields: { quantity: ["Only 2 item(s) available."] },
        },
      },
    });
    renderButton();

    await waitFor(() => expect(cartService.fetchCart).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Add to cart" }));

    expect(await screen.findByText("Only 2 item(s) available.")).toBeInTheDocument();
  });

  it("disables the control while a request is in flight", async () => {
    const user = userEvent.setup();
    mockCustomer();
    let resolveAdd;
    cartService.addCartItem.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAdd = resolve;
        })
    );
    renderButton();

    await waitFor(() => expect(cartService.fetchCart).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Add to cart" }));

    expect(await screen.findByRole("button", { name: /adding/i })).toBeDisabled();

    await act(async () => {
      resolveAdd(cartWithQuantity(1));
    });

    expect(await screen.findByRole("button", { name: "Add to cart" })).toBeEnabled();
  });

  it("shows a disabled out-of-stock state", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no session"));
    renderButton({ ...BOOK, in_stock: false, stock_quantity: 0 });

    await act(async () => {});

    expect(screen.getByRole("button", { name: "Out of stock" })).toBeDisabled();
  });
});
