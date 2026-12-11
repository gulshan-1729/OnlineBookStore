import { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authService from "../services/authService";
import * as cartService from "../services/cartService";
import { AuthProvider, useAuth } from "./AuthContext";
import { CartProvider, useCart } from "./CartContext";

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

const EMPTY_CART = { id: null, items: [], item_count: 0, total_quantity: 0, subtotal: "0.00" };

function makeCart({ cartId = 1, title = "Dune", quantity = 2 } = {}) {
  const price = "499.00";
  const lineTotal = (Number(price) * quantity).toFixed(2);
  return {
    id: cartId,
    items: [
      {
        id: cartId * 10,
        book: {
          id: 7,
          title,
          author: "Frank Herbert",
          price,
          cover_image: null,
          genre_name: "Fiction",
        },
        quantity,
        unit_price: price,
        line_total: lineTotal,
        stock_quantity: 5,
        can_increment: quantity < 5,
      },
    ],
    item_count: 1,
    total_quantity: quantity,
    subtotal: lineTotal,
  };
}

function Probe() {
  const { login, logout } = useAuth();
  const cart = useCart();

  return (
    <div>
      <p data-testid="count">{cart.itemCount}</p>
      <p data-testid="subtotal">{cart.subtotal}</p>
      <p data-testid="titles">{cart.items.map((item) => item.book.title).join(",")}</p>
      <p data-testid="loading">{String(cart.loading)}</p>
      <p data-testid="error">{cart.error || ""}</p>
      <button type="button" onClick={() => logout()}>
        logout
      </button>
      <button
        type="button"
        onClick={() => {
          login({ email: "second@example.com", password: "secret" }).catch(() => {});
        }}
      >
        login-second
      </button>
      <button
        type="button"
        onClick={() => {
          cart.addItem(7, 1).catch(() => {});
        }}
      >
        add
      </button>
      <button type="button" onClick={() => cart.refresh()}>
        refresh
      </button>
    </div>
  );
}

function Providers() {
  return (
    <AuthProvider>
      <CartProvider>
        <Probe />
      </CartProvider>
    </AuthProvider>
  );
}

function mockCustomer({ id = 1, email = "jane@example.com" } = {}) {
  authService.refreshSession.mockResolvedValue({ access: "token" });
  authService.fetchMe.mockResolvedValue({ id, email, role: "CUSTOMER" });
}

beforeEach(() => {
  vi.clearAllMocks();
  cartService.fetchCart.mockResolvedValue(EMPTY_CART);
});

describe("CartProvider", () => {
  it("does not request a cart for anonymous visitors", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no session"));

    render(<Providers />);

    await waitFor(() => expect(screen.getByTestId("loading")).toHaveTextContent("false"));
    expect(screen.getByTestId("count")).toHaveTextContent("0");
    expect(screen.getByTestId("titles").textContent).toBe("");
    expect(cartService.fetchCart).not.toHaveBeenCalled();
  });

  it("loads the server cart for an authenticated user", async () => {
    mockCustomer();
    cartService.fetchCart.mockResolvedValue(makeCart());

    render(<Providers />);

    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("2"));
    expect(screen.getByTestId("subtotal")).toHaveTextContent("998.00");
    expect(screen.getByTestId("titles")).toHaveTextContent("Dune");
    expect(cartService.fetchCart).toHaveBeenCalledTimes(1);
  });

  it("requests the cart only once under StrictMode", async () => {
    mockCustomer();
    cartService.fetchCart.mockResolvedValue(makeCart());

    render(
      <StrictMode>
        <Providers />
      </StrictMode>
    );

    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("2"));
    expect(cartService.fetchCart).toHaveBeenCalledTimes(1);
  });

  it("applies server responses from cart mutations", async () => {
    const user = userEvent.setup();
    mockCustomer();
    cartService.fetchCart.mockResolvedValue(makeCart({ quantity: 1 }));
    cartService.addCartItem.mockResolvedValue(makeCart({ quantity: 2 }));

    render(<Providers />);
    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("1"));

    await user.click(screen.getByRole("button", { name: "add" }));

    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("2"));
    expect(cartService.addCartItem).toHaveBeenCalledWith(7, 1);
  });

  it("clears the cart on sign out and never reuses another customer's data", async () => {
    const user = userEvent.setup();
    mockCustomer({ id: 1, email: "jane@example.com" });
    authService.logout.mockResolvedValue(undefined);
    authService.login.mockResolvedValue({
      access: "token-2",
      user: { id: 2, email: "second@example.com", role: "CUSTOMER" },
    });
    cartService.fetchCart
      .mockResolvedValueOnce(makeCart({ cartId: 1, title: "Dune" }))
      .mockResolvedValueOnce(makeCart({ cartId: 2, title: "Hyperion" }));

    render(<Providers />);

    await waitFor(() => expect(screen.getByTestId("titles")).toHaveTextContent("Dune"));

    await user.click(screen.getByRole("button", { name: "logout" }));

    await waitFor(() => expect(screen.getByTestId("count")).toHaveTextContent("0"));
    expect(screen.getByTestId("titles").textContent).toBe("");

    await user.click(screen.getByRole("button", { name: "login-second" }));

    await waitFor(() => expect(screen.getByTestId("titles")).toHaveTextContent("Hyperion"));
    expect(screen.getByTestId("titles")).not.toHaveTextContent("Dune");
    expect(cartService.fetchCart).toHaveBeenCalledTimes(2);
  });

  it("surfaces fetch errors and allows a refresh", async () => {
    const user = userEvent.setup();
    mockCustomer();
    cartService.fetchCart
      .mockRejectedValueOnce({ response: { data: { detail: "Cart unavailable." } } })
      .mockResolvedValueOnce(makeCart());

    render(<Providers />);

    await waitFor(() =>
      expect(screen.getByTestId("error")).toHaveTextContent("Cart unavailable.")
    );

    await user.click(screen.getByRole("button", { name: "refresh" }));

    await waitFor(() => expect(screen.getByTestId("titles")).toHaveTextContent("Dune"));
    expect(screen.getByTestId("error").textContent).toBe("");
    expect(cartService.fetchCart).toHaveBeenCalledTimes(2);
  });
});
