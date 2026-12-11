import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useAuth } from "../context/AuthContext";
import AdminRoute from "./AdminRoute";
import ProtectedRoute from "./ProtectedRoute";

vi.mock("../context/AuthContext", () => ({ useAuth: vi.fn() }));

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div>Store home</div>} />
        <Route path="/login" element={<div>Login page</div>} />
        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <div>Account page</div>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <div>Admin area</div>
            </AdminRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("route guards", () => {
  it("shows a loader while auth is initializing", () => {
    useAuth.mockReturnValue({ user: null, initializing: true });
    renderAt("/account");
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  it("redirects anonymous users from protected routes to login", () => {
    useAuth.mockReturnValue({ user: null, initializing: false });
    renderAt("/account");
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("allows authenticated users into protected routes", () => {
    useAuth.mockReturnValue({ user: { role: "CUSTOMER" }, initializing: false });
    renderAt("/account");
    expect(screen.getByText("Account page")).toBeInTheDocument();
  });

  it("redirects customers away from admin routes", () => {
    useAuth.mockReturnValue({ user: { role: "CUSTOMER" }, initializing: false });
    renderAt("/admin");
    expect(screen.getByText("Store home")).toBeInTheDocument();
  });

  it("redirects anonymous users from admin routes to login", () => {
    useAuth.mockReturnValue({ user: null, initializing: false });
    renderAt("/admin");
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  it("allows admins into admin routes", () => {
    useAuth.mockReturnValue({ user: { role: "ADMIN" }, initializing: false });
    renderAt("/admin");
    expect(screen.getByText("Admin area")).toBeInTheDocument();
  });
});