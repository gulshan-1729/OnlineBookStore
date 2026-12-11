import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../api/client";
import {
  createGenre,
  deleteGenre,
  fetchGenres,
  updateGenre,
} from "./adminGenreService";

vi.mock("../api/client", () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("adminGenreService", () => {
  it("lists genres through the public endpoint", async () => {
    apiClient.get.mockResolvedValue({
      data: [{ id: 1, name: "Fiction", book_count: 2 }],
    });

    const result = await fetchGenres();

    expect(apiClient.get).toHaveBeenCalledWith("/genres/");
    expect(result).toEqual([{ id: 1, name: "Fiction", book_count: 2 }]);
  });

  it("creates a genre", async () => {
    apiClient.post.mockResolvedValue({ data: { id: 3, name: "Poetry" } });

    const result = await createGenre("Poetry");

    expect(apiClient.post).toHaveBeenCalledWith("/admin/genres/", { name: "Poetry" });
    expect(result).toEqual({ id: 3, name: "Poetry" });
  });

  it("updates a genre with a full name payload", async () => {
    apiClient.put.mockResolvedValue({ data: { id: 3, name: "Verse" } });

    await updateGenre(3, "Verse");

    expect(apiClient.put).toHaveBeenCalledWith("/admin/genres/3/", { name: "Verse" });
  });

  it("deletes a genre", async () => {
    apiClient.delete.mockResolvedValue({ data: null });

    await deleteGenre(3);

    expect(apiClient.delete).toHaveBeenCalledWith("/admin/genres/3/");
  });
});
