import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../../api/client";
import { AuthProvider } from "../../context/AuthContext";
import * as authService from "../../services/authService";
import LoginPage from "./LoginPage";

vi.mock("../../services/authService", () => ({
  refreshSession: vi.fn().mockRejectedValue(new Error("no session")),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

function renderLogin(initialEntry = "/login") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div>Store home</div>} />
          <Route path="/account" element={<div>Account page</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  authService.refreshSession.mockRejectedValue(new Error("no session"));
});

afterEach(() => {
  setAccessToken(null);
});

describe("LoginPage", () => {
  it("shows client-side validation for empty fields", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
    expect(authService.login).not.toHaveBeenCalled();
  });

  it("signs in and redirects to the store", async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({
      access: "token",
      user: { id: 1, email: "jane@example.com", role: "CUSTOMER" },
    });
    renderLogin();

    await user.type(screen.getByLabelText(/email/i), "jane@example.com");
    await user.type(screen.getByLabelText(/password/i), "Str0ng-Passphrase");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(screen.getByText("Store home")).toBeInTheDocument());
    expect(authService.login).toHaveBeenCalledWith({
      email: "jane@example.com",
      password: "Str0ng-Passphrase",
    });
  });

  it("returns to the originally requested page after login", async () => {
    const user = userEvent.setup();
    authService.login.mockResolvedValue({
      access: "token",
      user: { id: 1, email: "jane@example.com", role: "CUSTOMER" },
    });
    renderLogin({ pathname: "/login", state: { from: "/account" } });

    await user.type(screen.getByLabelText(/email/i), "jane@example.com");
    await user.type(screen.getByLabelText(/password/i), "Str0ng-Passphrase");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => expect(screen.getByText("Account page")).toBeInTheDocument());
  });

  it("shows the server error for invalid credentials", async () => {
    const user = userEvent.setup();
    authService.login.mockRejectedValue({
      response: { status: 401, data: { detail: "Invalid email or password." } },
    });
    renderLogin();

    await user.type(screen.getByLabelText(/email/i), "jane@example.com");
    await user.type(screen.getByLabelText(/password/i), "wrong-password");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
    expect(screen.queryByText("Store home")).not.toBeInTheDocument();
  });
});