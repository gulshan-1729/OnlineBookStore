import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAccessToken } from "../../api/client";
import { AuthProvider } from "../../context/AuthContext";
import { ToastProvider } from "../../context/ToastContext";
import * as authService from "../../services/authService";
import ProfilePage from "./ProfilePage";

vi.mock("../../services/authService", () => ({
  refreshSession: vi.fn(),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

const CUSTOMER = {
  id: 1,
  email: "jane@example.com",
  full_name: "Jane Doe",
  phone_number: "",
  role: "CUSTOMER",
  date_joined: "2026-11-20T09:00:00Z",
};

function renderProfile() {
  return render(
    <MemoryRouter initialEntries={["/account"]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/account" element={<ProfilePage />} />
            <Route path="/login" element={<div>Login page</div>} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  authService.refreshSession.mockResolvedValue({ access: "token" });
  authService.fetchMe.mockResolvedValue(CUSTOMER);
});

afterEach(() => {
  setAccessToken(null);
});

describe("ProfilePage", () => {
  it("shows the signed-in identity and updates the profile", async () => {
    const user = userEvent.setup();
    authService.updateProfile.mockResolvedValue({ ...CUSTOMER, full_name: "Jane Updated" });
    renderProfile();

    expect(await screen.findByText("jane@example.com")).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/full name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Jane Updated");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() =>
      expect(authService.updateProfile).toHaveBeenCalledWith({
        full_name: "Jane Updated",
        phone_number: "",
      })
    );
    expect(await screen.findByText("Profile updated.")).toBeInTheDocument();
  });

  it("signs the user out after a successful password change", async () => {
    const user = userEvent.setup();
    authService.changePassword.mockResolvedValue({ detail: "Password updated." });
    renderProfile();

    await screen.findByText("jane@example.com");
    await user.type(screen.getByLabelText(/current password/i), "Str0ng-Passphrase");
    await user.type(screen.getByLabelText(/^new password/i), "Brand-New-Passphrase");
    await user.type(screen.getByLabelText(/confirm new password/i), "Brand-New-Passphrase");
    await user.click(screen.getByRole("button", { name: /change password/i }));

    await waitFor(() => expect(screen.getByText("Login page")).toBeInTheDocument());
    expect(authService.changePassword).toHaveBeenCalledWith({
      current_password: "Str0ng-Passphrase",
      new_password: "Brand-New-Passphrase",
    });
  });

  it("rejects mismatched confirmation client-side", async () => {
    const user = userEvent.setup();
    renderProfile();

    await screen.findByText("jane@example.com");
    await user.type(screen.getByLabelText(/current password/i), "Str0ng-Passphrase");
    await user.type(screen.getByLabelText(/^new password/i), "Brand-New-Passphrase");
    await user.type(screen.getByLabelText(/confirm new password/i), "different");
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(authService.changePassword).not.toHaveBeenCalled();
  });

  it("shows the server error for a wrong current password", async () => {
    const user = userEvent.setup();
    authService.changePassword.mockRejectedValue({
      response: {
        status: 400,
        data: {
          detail: "Validation error.",
          fields: { current_password: ["Current password is incorrect."] },
        },
      },
    });
    renderProfile();

    await screen.findByText("jane@example.com");
    await user.type(screen.getByLabelText(/current password/i), "wrong");
    await user.type(screen.getByLabelText(/^new password/i), "Brand-New-Passphrase");
    await user.type(screen.getByLabelText(/confirm new password/i), "Brand-New-Passphrase");
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByText("Current password is incorrect.")).toBeInTheDocument();
  });
});