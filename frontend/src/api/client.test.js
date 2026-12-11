import axios from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiClient,
  getAccessToken,
  refreshAccessToken,
  setAccessToken,
  setSessionExpiredHandler,
} from "./client";
import { createAdminBook, updateAdminBook } from "../services/adminBookService";

function ok(config, data) {
  return { data, status: 200, statusText: "OK", headers: {}, config };
}

function unauthorized(config) {
  const response = {
    data: { detail: "Unauthorized" },
    status: 401,
    statusText: "Unauthorized",
    headers: {},
    config,
  };
  return Promise.reject(
    new axios.AxiosError(
      "Request failed with status code 401",
      axios.AxiosError.ERR_BAD_REQUEST,
      config,
      null,
      response
    )
  );
}

function authHeader(config) {
  return config.headers?.Authorization ?? config.headers?.get?.("Authorization");
}

function refreshCalls(adapter) {
  return adapter.mock.calls.filter(([config]) => config.url.includes("/auth/refresh"));
}

let adapter;

beforeEach(() => {
  document.cookie = "csrftoken=test-csrf; path=/";
  adapter = vi.fn();
  axios.defaults.adapter = adapter;
  apiClient.defaults.adapter = adapter;
});

afterEach(() => {
  setAccessToken(null);
  setSessionExpiredHandler(null);
  document.cookie = "csrftoken=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  delete axios.defaults.adapter;
  delete apiClient.defaults.adapter;
});

describe("apiClient auth interceptor", () => {
  it("refreshes once on 401 and retries with the new access token", async () => {
    adapter.mockImplementation(async (config) => {
      if (config.url.includes("/auth/refresh")) {
        return ok(config, { access: "fresh-token" });
      }
      if (authHeader(config) === "Bearer fresh-token") {
        return ok(config, { results: [] });
      }
      return unauthorized(config);
    });
    setAccessToken("stale-token");

    const response = await apiClient.get("/books/");

    expect(response.data.results).toEqual([]);
    expect(refreshCalls(adapter)).toHaveLength(1);
    expect(refreshCalls(adapter)[0][0].url).toMatch(/\/auth\/refresh\/$/);
    expect(getAccessToken()).toBe("fresh-token");
  });

  it("single-flights concurrent 401s into one refresh call", async () => {
    adapter.mockImplementation(async (config) => {
      if (config.url.includes("/auth/refresh")) {
        return ok(config, { access: "fresh-token" });
      }
      if (authHeader(config) === "Bearer fresh-token") {
        return ok(config, { results: [] });
      }
      return unauthorized(config);
    });
    setAccessToken("stale-token");

    const [a, b] = await Promise.all([apiClient.get("/books/"), apiClient.get("/genres/")]);

    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(refreshCalls(adapter)).toHaveLength(1);
  });

  it("clears the session and notifies when refresh fails", async () => {
    adapter.mockImplementation(async (config) => unauthorized(config));
    const onExpired = vi.fn();
    setSessionExpiredHandler(onExpired);
    setAccessToken("stale-token");

    await expect(apiClient.get("/books/")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(getAccessToken()).toBeNull();
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(refreshCalls(adapter)).toHaveLength(1);
  });

  it("does not attempt refresh for login failures", async () => {
    adapter.mockImplementation(async (config) => unauthorized(config));

    await expect(apiClient.post("/auth/login/", {})).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(refreshCalls(adapter)).toHaveLength(0);
  });

  it("skips the refresh request entirely without a CSRF cookie", async () => {
    document.cookie = "csrftoken=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    adapter.mockImplementation(async (config) => ok(config, { access: "fresh-token" }));

    await expect(refreshAccessToken()).rejects.toThrow("No refresh session.");
    expect(refreshCalls(adapter)).toHaveLength(0);
  });

  it("does not attempt refresh without a CSRF cookie", async () => {
    document.cookie = "csrftoken=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    adapter.mockImplementation(async (config) => unauthorized(config));
    setAccessToken("stale-token");

    await expect(apiClient.get("/books/")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(refreshCalls(adapter)).toHaveLength(0);
  });
});

function contentType(config) {
  return config.headers?.get?.("Content-Type") ?? config.headers?.["Content-Type"];
}

// The real xhr adapter clears Content-Type for FormData so the browser adds the
// multipart boundary; a custom test adapter bypasses that step. These tests
// therefore assert the client no longer forces JSON and leaves the body intact.

describe("apiClient multipart handling", () => {
  const BOOK = { title: "Dune", author: "Frank Herbert", price: "499.00", genre: 1 };

  it("sends FormData untouched with the File and no forced JSON content type", async () => {
    adapter.mockImplementation(async (config) => ok(config, { id: 7 }));
    setAccessToken("admin-token");
    const cover = new File(["jpeg-bytes"], "cover.jpg", { type: "image/jpeg" });
    const body = new FormData();
    body.append("title", "Dune");
    body.append("cover_image", cover);

    await apiClient.post("/admin/books/", body);

    const [config] = adapter.mock.calls[0];
    expect(config.data).toBeInstanceOf(FormData);
    expect(config.data.get("cover_image")).toBe(cover);
    expect(contentType(config) || "").not.toMatch(/application\/json/);
    expect(authHeader(config)).toBe("Bearer admin-token");
  });

  it("keeps application/json and serialized bodies for normal JSON requests", async () => {
    adapter.mockImplementation(async (config) => ok(config, { access: "token" }));

    await apiClient.post("/auth/login/", { email: "reader@example.test" });

    const [config] = adapter.mock.calls[0];
    expect(typeof config.data).toBe("string");
    expect(JSON.parse(config.data)).toEqual({ email: "reader@example.test" });
    expect(contentType(config)).toMatch(/application\/json/);
  });

  it("creates an admin book with a cover as multipart", async () => {
    adapter.mockImplementation(async (config) => ok(config, { id: 7 }));
    const cover = new File(["png-bytes"], "cover.png", { type: "image/png" });

    await createAdminBook({ ...BOOK, coverImage: cover });

    const [config] = adapter.mock.calls[0];
    expect(config.url).toBe("/admin/books/");
    expect(config.method).toBe("post");
    expect(config.data).toBeInstanceOf(FormData);
    expect(config.data.get("cover_image")).toBe(cover);
    expect(config.data.get("title")).toBe("Dune");
    expect(contentType(config) || "").not.toMatch(/application\/json/);
  });

  it("updates an admin book with a replacement cover as multipart", async () => {
    adapter.mockImplementation(async (config) => ok(config, { id: 7 }));
    const cover = new File(["webp-bytes"], "replacement.webp", { type: "image/webp" });

    await updateAdminBook(7, { ...BOOK, coverImage: cover });

    const [config] = adapter.mock.calls[0];
    expect(config.url).toBe("/admin/books/7/");
    expect(config.method).toBe("put");
    expect(config.data).toBeInstanceOf(FormData);
    expect(config.data.get("cover_image")).toBe(cover);
    expect(contentType(config) || "").not.toMatch(/application\/json/);
  });

  it("updates an admin book without a new cover and sends no cover part", async () => {
    adapter.mockImplementation(async (config) => ok(config, { id: 7 }));

    await updateAdminBook(7, { ...BOOK, coverImage: null });

    const [config] = adapter.mock.calls[0];
    expect(config.data).toBeInstanceOf(FormData);
    expect(config.data.has("cover_image")).toBe(false);
    expect(config.data.get("title")).toBe("Dune");
    expect(contentType(config) || "").not.toMatch(/application\/json/);
  });
});