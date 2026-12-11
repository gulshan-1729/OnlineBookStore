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
import * as checkoutService from "../../services/checkoutService";
import CheckoutPage from "./CheckoutPage";
import OrderConfirmationPage from "./OrderConfirmationPage";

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

vi.mock("../../services/checkoutService", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, placeOrder: vi.fn() };
});

const CART = {
  id: 3,
  items: [
    {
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
      stock_quantity: 5,
      can_increment: true,
    },
  ],
  item_count: 1,
  total_quantity: 2,
  subtotal: "998.00",
};

const EMPTY_CART = { id: null, items: [], item_count: 0, total_quantity: 0, subtotal: "0.00" };

const ORDER = {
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
  items: [
    {
      book_id: 7,
      book_title: "Dune",
      book_author: "Frank Herbert",
      quantity: 2,
      unit_price: "499.00",
      line_total: "998.00",
    },
  ],
};

function renderCheckout() {
  return render(
    <MemoryRouter initialEntries={["/checkout"]}>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/checkout/success" element={<OrderConfirmationPage />} />
              <Route path="/catalog" element={<div>Catalog page</div>} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

function mockCustomer() {
  authService.refreshSession.mockResolvedValue({ access: "token" });
  authService.fetchMe.mockResolvedValue({
    id: 1,
    email: "jane@example.com",
    role: "CUSTOMER",
    full_name: "Jane Doe",
    phone_number: "9876543210",
    date_joined: "2026-01-01T00:00:00Z",
  });
}

async function openForm() {
  await screen.findByRole("heading", { name: "Delivery details" });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCustomer();
  cartService.fetchCart.mockResolvedValue(CART);
  checkoutService.placeOrder.mockResolvedValue(ORDER);
});

afterEach(() => {
  setAccessToken(null);
});

describe("CheckoutPage", () => {
  it("renders the server-confirmed order summary without extra charges", async () => {
    renderCheckout();
    await openForm();

    expect(screen.getByText("Dune")).toBeInTheDocument();
    expect(screen.getByText("Subtotal (2 units)")).toBeInTheDocument();
    expect(screen.getAllByText("₹998.00").length).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByText("No taxes or shipping charges are added.")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit cart" })).toHaveAttribute("href", "/cart");
    expect(screen.getByRole("button", { name: "Place order" })).toBeEnabled();
  });

  it("blocks checkout when the cart is empty", async () => {
    cartService.fetchCart.mockResolvedValue(EMPTY_CART);

    renderCheckout();

    await waitFor(() => expect(cartService.fetchCart).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.queryByText("Loading your cart…")).not.toBeInTheDocument()
    );
    expect(screen.getByText("Your cart is empty")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Browse Books" })).toHaveAttribute(
      "href",
      "/catalog"
    );
    expect(screen.queryByRole("button", { name: "Place order" })).not.toBeInTheDocument();
    expect(checkoutService.placeOrder).not.toHaveBeenCalled();
  });

  it("validates required delivery fields before submitting", async () => {
    const user = userEvent.setup();
    renderCheckout();
    await openForm();

    await user.clear(screen.getByLabelText("Customer name"));
    await user.clear(screen.getByLabelText("Phone number"));
    await user.click(screen.getByRole("button", { name: "Place order" }));

    expect(screen.getByText("Enter the recipient's name.")).toBeInTheDocument();
    expect(screen.getByText("Enter a phone number.")).toBeInTheDocument();
    expect(screen.getByText("Enter a shipping address.")).toBeInTheDocument();
    expect(checkoutService.placeOrder).not.toHaveBeenCalled();
  });

  it("places the order, refreshes the cart, and shows the confirmation", async () => {
    const user = userEvent.setup();
    renderCheckout();
    await openForm();

    await user.type(screen.getByLabelText("Shipping address"), "12 Main Street, Pune");
    await user.click(screen.getByRole("button", { name: "Place order" }));

    await waitFor(() =>
      expect(checkoutService.placeOrder).toHaveBeenCalledWith({
        customer_name: "Jane Doe",
        customer_email: "jane@example.com",
        customer_phone: "9876543210",
        shipping_address: "12 Main Street, Pune",
        payment_method: "COD",
      })
    );
    expect(checkoutService.placeOrder).toHaveBeenCalledTimes(1);

    expect(
      await screen.findByRole("heading", { name: /thank you — your order has been placed/i })
    ).toBeInTheDocument();
    expect(screen.getByText("ORD-20261210-000042")).toBeInTheDocument();
    expect(screen.getAllByText("Cash on Delivery").length).toBeGreaterThan(0);
    expect(screen.getByText(/Payment pending/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue Shopping" })).toHaveAttribute(
      "href",
      "/catalog"
    );
    await waitFor(() => expect(cartService.fetchCart).toHaveBeenCalledTimes(2));
  });

  it("prevents duplicate submissions while the request is in flight", async () => {
    const user = userEvent.setup();
    let resolveOrder;
    checkoutService.placeOrder.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveOrder = resolve;
        })
    );
    renderCheckout();
    await openForm();

    await user.type(screen.getByLabelText("Shipping address"), "12 Main Street, Pune");
    await user.click(screen.getByRole("button", { name: "Place order" }));

    const pendingButton = await screen.findByRole("button", { name: /placing order/i });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);
    expect(checkoutService.placeOrder).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveOrder(ORDER);
    });

    expect(
      await screen.findByRole("heading", { name: /thank you — your order has been placed/i })
    ).toBeInTheDocument();
  });

  it("reports insufficient stock with per-book availability and keeps the cart", async () => {
    const user = userEvent.setup();
    checkoutService.placeOrder.mockRejectedValue({
      response: {
        status: 409,
        data: {
          detail: "Insufficient stock.",
          code: "insufficient_stock",
          fields: { items: [{ book_id: 7, requested: 2, available: 1 }] },
        },
      },
    });
    renderCheckout();
    await openForm();

    await user.type(screen.getByLabelText("Shipping address"), "12 Main Street, Pune");
    await user.click(screen.getByRole("button", { name: "Place order" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Insufficient stock.");
    expect(alert).toHaveTextContent("Dune: requested 2, only 1 available.");
    expect(screen.getByText("Dune")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Place order" })).toBeEnabled();
    await waitFor(() => expect(cartService.fetchCart).toHaveBeenCalledTimes(2));
  });

  it("shows server field validation messages", async () => {
    const user = userEvent.setup();
    checkoutService.placeOrder.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          code: "invalid",
          fields: { customer_phone: ["Enter a valid phone number."] },
        },
      },
    });
    renderCheckout();
    await openForm();

    await user.type(screen.getByLabelText("Shipping address"), "12 Main Street, Pune");
    await user.click(screen.getByRole("button", { name: "Place order" }));

    expect(await screen.findByText("Enter a valid phone number.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Place order" })).toBeEnabled();
  });

  it("reports an expired session without clearing the cart", async () => {
    const user = userEvent.setup();
    checkoutService.placeOrder.mockRejectedValue({
      response: {
        status: 401,
        data: { detail: "Authentication credentials were not provided.", code: "not_authenticated" },
      },
    });
    renderCheckout();
    await openForm();

    await user.type(screen.getByLabelText("Shipping address"), "12 Main Street, Pune");
    await user.click(screen.getByRole("button", { name: "Place order" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your session has expired. Please sign in again.");
    expect(screen.getByText("Dune")).toBeInTheDocument();
  });

  it("reports a book that became unavailable", async () => {
    const user = userEvent.setup();
    checkoutService.placeOrder.mockRejectedValue({
      response: {
        status: 404,
        data: {
          detail: "A book in your cart is no longer available.",
          code: "book_unavailable",
        },
      },
    });
    renderCheckout();
    await openForm();

    await user.type(screen.getByLabelText("Shipping address"), "12 Main Street, Pune");
    await user.click(screen.getByRole("button", { name: "Place order" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("A book in your cart is no longer available.");
  });
});
