import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../../api/client";
import { AuthProvider } from "../../context/AuthContext";
import * as authService from "../../services/authService";
import RegisterPage from "./RegisterPage";

vi.mock("../../services/authService", () => ({
  refreshSession: vi.fn().mockRejectedValue(new Error("no session")),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={["/register"]}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<div>Store home</div>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

async function fillForm(user, { email = "jane@example.com", password = "Str0ng-Passphrase" } = {}) {
  await user.type(screen.getByLabelText(/full name/i), "Jane Doe");
  await user.type(screen.getByLabelText(/email/i), email);
  await user.type(screen.getByLabelText(/^password/i), password);
}

beforeEach(() => {
  vi.clearAllMocks();
  authService.refreshSession.mockRejectedValue(new Error("no session"));
});

afterEach(() => {
  setAccessToken(null);
});

describe("RegisterPage", () => {
  it("links back to the store", async () => {
    const user = userEvent.setup();
    renderRegister();

    const link = screen.getByRole("link", { name: /back to store/i });
    expect(link).toHaveAttribute("href", "/");

    await user.click(link);

    expect(screen.getByText("Store home")).toBeInTheDocument();
  });

  it("rejects short passwords client-side", async () => {
    const user = userEvent.setup();
    renderRegister();

    await fillForm(user, { password: "short" });
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(screen.getByText("Password must be at least 12 characters.")).toBeInTheDocument();
    expect(authService.register).not.toHaveBeenCalled();
  });

  it("registers and redirects to the store", async () => {
    const user = userEvent.setup();
    authService.register.mockResolvedValue({
      access: "token",
      user: { id: 1, email: "jane@example.com", role: "CUSTOMER" },
    });
    renderRegister();

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));

    await waitFor(() => expect(screen.getByText("Store home")).toBeInTheDocument());
    expect(authService.register).toHaveBeenCalledWith({
      email: "jane@example.com",
      password: "Str0ng-Passphrase",
      full_name: "Jane Doe",
    });
  });

  it("shows the duplicate-email field error from the API", async () => {
    const user = userEvent.setup();
    authService.register.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          fields: { email: ["An account with this email already exists."] },
        },
      },
    });
    renderRegister();

    await fillForm(user);
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByText("An account with this email already exists.")
    ).toBeInTheDocument();
    expect(screen.queryByText("Store home")).not.toBeInTheDocument();
  });

  it("shows the password policy error from the API", async () => {
    const user = userEvent.setup();
    authService.register.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          fields: { password: ["This password is too common."] },
        },
      },
    });
    renderRegister();

    await fillForm(user, { password: "password1234" });
    await user.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByText("This password is too common.")).toBeInTheDocument();
  });
});