import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../api/client";
import {
  archiveAdminBook,
  createAdminBook,
  fetchAdminBook,
  fetchAdminBooks,
  updateAdminBook,
} from "./adminBookService";

vi.mock("../api/client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

const BOOK = {
  title: "Dune",
  author: "Frank Herbert",
  price: "499.00",
  genre: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("adminBookService", () => {
  it("lists books with backend pagination defaults", async () => {
    apiClient.get.mockResolvedValue({ data: { count: 0, results: [] } });

    const result = await fetchAdminBooks();

    expect(apiClient.get).toHaveBeenCalledWith("/admin/books/", {
      params: { page: 1, page_size: 12 },
    });
    expect(result).toEqual({ count: 0, results: [] });
  });

  it("sends search, genre and page parameters", async () => {
    apiClient.get.mockResolvedValue({ data: { count: 0, results: [] } });

    await fetchAdminBooks({ search: "  dune  ", genre: "2", page: 3, pageSize: 24 });

    expect(apiClient.get).toHaveBeenCalledWith("/admin/books/", {
      params: { page: 3, page_size: 24, search: "dune", genre: "2" },
    });
  });

  it("fetches a single book for editing", async () => {
    apiClient.get.mockResolvedValue({ data: { id: 4, title: "Dune" } });

    const result = await fetchAdminBook(4);

    expect(apiClient.get).toHaveBeenCalledWith("/admin/books/4/");
    expect(result).toEqual({ id: 4, title: "Dune" });
  });

  it("creates a book as multipart without a cover when none is selected", async () => {
    apiClient.post.mockResolvedValue({ data: { id: 5 } });

    await createAdminBook({ ...BOOK, coverImage: null });

    expect(apiClient.post).toHaveBeenCalledTimes(1);
    const [url, body] = apiClient.post.mock.calls[0];
    expect(url).toBe("/admin/books/");
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("title")).toBe("Dune");
    expect(body.get("author")).toBe("Frank Herbert");
    expect(body.get("price")).toBe("499.00");
    expect(body.get("genre")).toBe("1");
    expect(body.has("cover_image")).toBe(false);
  });

  it("updates a book with a full payload and the replacement cover", async () => {
    apiClient.put.mockResolvedValue({ data: { id: 5 } });
    const cover = new File(["image"], "dune.png", { type: "image/png" });

    await updateAdminBook(5, { ...BOOK, coverImage: cover });

    const [url, body] = apiClient.put.mock.calls[0];
    expect(url).toBe("/admin/books/5/");
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("title")).toBe("Dune");
    expect(body.get("genre")).toBe("1");
    expect(body.get("cover_image")).toBe(cover);
  });

  it("archives a book through the detail endpoint", async () => {
    apiClient.delete.mockResolvedValue({ data: { detail: "Book archived." } });

    const result = await archiveAdminBook(5);

    expect(apiClient.delete).toHaveBeenCalledWith("/admin/books/5/");
    expect(result).toEqual({ detail: "Book archived." });
  });
});
