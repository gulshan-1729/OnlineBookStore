import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../api/client";
import { AuthProvider } from "../context/AuthContext";
import * as authService from "../services/authService";
import AdminLayout from "./AdminLayout";

vi.mock("../services/authService", () => ({
  refreshSession: vi.fn(),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

async function renderAdmin() {
  const result = render(
    <MemoryRouter initialEntries={["/admin"]}>
      <AuthProvider>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<div>Admin dashboard</div>} />
          </Route>
          <Route path="/" element={<div>Store home</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
  await waitFor(() => expect(authService.refreshSession).toHaveBeenCalled());
  return result;
}

beforeEach(() => {
  vi.clearAllMocks();
  authService.refreshSession.mockRejectedValue(new Error("no session"));
  authService.logout.mockResolvedValue(undefined);
});

afterEach(() => {
  setAccessToken(null);
});

describe("AdminLayout", () => {
  it("links to the books, genres, orders, inventory and reports pages", async () => {
    await renderAdmin();

    expect(screen.getByRole("link", { name: "Books" })).toHaveAttribute(
      "href",
      "/admin/books"
    );
    expect(screen.getByRole("link", { name: "Genres" })).toHaveAttribute(
      "href",
      "/admin/genres"
    );
    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute(
      "href",
      "/admin/orders"
    );
    expect(screen.getByRole("link", { name: "Inventory" })).toHaveAttribute(
      "href",
      "/admin/inventory"
    );
    expect(screen.getByRole("link", { name: "Reports" })).toHaveAttribute(
      "href",
      "/admin/reports"
    );
  });

  it("provides a skip link, a labelled navigation and a main landmark", async () => {
    const { container } = await renderAdmin();

    expect(screen.getByRole("link", { name: /skip to content/i })).toHaveAttribute(
      "href",
      "#main"
    );
    expect(screen.getByRole("navigation", { name: /admin navigation/i })).toBeInTheDocument();
    expect(container.querySelector("main#main")).toBeInTheDocument();
  });

  it("links back to the storefront", async () => {
    await renderAdmin();

    expect(screen.getByRole("link", { name: "View Store" })).toHaveAttribute("href", "/");
  });

  it("shows a sign-out button", async () => {
    await renderAdmin();

    expect(screen.getByRole("button", { name: /sign out/i })).toBeInTheDocument();
  });

  it("signs out and returns to the storefront", async () => {
    const user = userEvent.setup();
    await renderAdmin();

    await user.click(screen.getByRole("button", { name: /sign out/i }));

    expect(await screen.findByText("Store home")).toBeInTheDocument();
    expect(authService.logout).toHaveBeenCalledTimes(1);
  });

  it("still returns to the storefront when the logout request fails", async () => {
    const user = userEvent.setup();
    authService.logout.mockRejectedValue(new Error("session already gone"));
    await renderAdmin();

    await user.click(screen.getByRole("button", { name: /sign out/i }));

    expect(await screen.findByText("Store home")).toBeInTheDocument();
    expect(authService.logout).toHaveBeenCalledTimes(1);
  });

  it("no longer shows any coming soon placeholders", async () => {
    await renderAdmin();

    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });

  it("marks Dashboard active only on the admin index", async () => {
    await renderAdmin();

    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "aria-current",
      "page"
    );
    expect(screen.getByRole("link", { name: "Inventory" })).not.toHaveAttribute(
      "aria-current"
    );
  });
});
