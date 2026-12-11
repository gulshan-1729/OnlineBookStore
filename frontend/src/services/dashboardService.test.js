import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "../api/client";
import { fetchDashboard } from "./dashboardService";

vi.mock("../api/client", () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("dashboardService", () => {
  it("fetches the admin dashboard from the existing API client", async () => {
    const payload = {
      start_date: "2026-12-05",
      end_date: "2026-12-11",
      stats: { total_books: 30 },
    };
    apiClient.get.mockResolvedValue({ data: payload });

    const result = await fetchDashboard();

    expect(apiClient.get).toHaveBeenCalledWith("/admin/dashboard/");
    expect(result).toEqual(payload);
  });
});
