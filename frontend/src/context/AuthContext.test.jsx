import { act, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getAccessToken, setAccessToken, setSessionExpiredHandler } from "../api/client";
import * as authService from "../services/authService";
import { AuthProvider, useAuth } from "./AuthContext";

vi.mock("../services/authService", () => ({
  refreshSession: vi.fn(),
  fetchMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));

vi.mock("../api/client", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    setSessionExpiredHandler: vi.fn(actual.setSessionExpiredHandler),
  };
});

const CUSTOMER = { id: 1, email: "jane@example.com", full_name: "Jane Doe", role: "CUSTOMER" };

function setup() {
  const current = {};
  function Probe() {
    Object.assign(current, useAuth());
    return null;
  }
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
  return current;
}

beforeEach(() => {
  vi.clearAllMocks();
  setAccessToken(null);
});

afterEach(() => {
  setAccessToken(null);
});

describe("AuthContext", () => {
  it("restores the session on mount via silent refresh", async () => {
    authService.refreshSession.mockResolvedValue({ access: "boot-token" });
    authService.fetchMe.mockResolvedValue(CUSTOMER);

    const auth = setup();
    expect(auth.initializing).toBe(true);

    await waitFor(() => expect(auth.initializing).toBe(false));
    expect(auth.user).toEqual(CUSTOMER);
    expect(getAccessToken()).toBe("boot-token");
  });

  it("stays anonymous when there is no session", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no cookie"));

    const auth = setup();
    await waitFor(() => expect(auth.initializing).toBe(false));

    expect(auth.user).toBeNull();
    expect(getAccessToken()).toBeNull();
    expect(authService.fetchMe).not.toHaveBeenCalled();
  });

  it("login stores the user and the in-memory access token", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no cookie"));
    authService.login.mockResolvedValue({ access: "login-token", user: CUSTOMER });

    const auth = setup();
    await waitFor(() => expect(auth.initializing).toBe(false));

    await act(() => auth.login({ email: CUSTOMER.email, password: "secret" }));

    expect(auth.user).toEqual(CUSTOMER);
    expect(getAccessToken()).toBe("login-token");
  });

  it("register stores the user and the in-memory access token", async () => {
    authService.refreshSession.mockRejectedValue(new Error("no cookie"));
    authService.register.mockResolvedValue({ access: "reg-token", user: CUSTOMER });

    const auth = setup();
    await waitFor(() => expect(auth.initializing).toBe(false));

    await act(() => auth.register({ email: CUSTOMER.email, password: "secret" }));

    expect(auth.user).toEqual(CUSTOMER);
    expect(getAccessToken()).toBe("reg-token");
  });

  it("logout clears the session even if the server call fails", async () => {
    authService.refreshSession.mockResolvedValue({ access: "boot-token" });
    authService.fetchMe.mockResolvedValue(CUSTOMER);
    authService.logout.mockRejectedValue(new Error("network"));

    const auth = setup();
    await waitFor(() => expect(auth.user).toEqual(CUSTOMER));

    await act(() => auth.logout());

    expect(auth.user).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it("change-password ends the local session", async () => {
    authService.refreshSession.mockResolvedValue({ access: "boot-token" });
    authService.fetchMe.mockResolvedValue(CUSTOMER);
    authService.changePassword.mockResolvedValue({ detail: "Password updated." });

    const auth = setup();
    await waitFor(() => expect(auth.user).toEqual(CUSTOMER));

    await act(() =>
      auth.changePassword({ current_password: "old", new_password: "new" })
    );

    expect(auth.user).toBeNull();
    expect(getAccessToken()).toBeNull();
  });

  it("clears the user when the client reports an expired session", async () => {
    authService.refreshSession.mockResolvedValue({ access: "boot-token" });
    authService.fetchMe.mockResolvedValue(CUSTOMER);

    const auth = setup();
    await waitFor(() => expect(auth.user).toEqual(CUSTOMER));

    const registeredHandler = setSessionExpiredHandler.mock.calls[0][0];
    act(() => registeredHandler());

    expect(auth.user).toBeNull();
  });
});