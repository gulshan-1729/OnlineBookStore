import { afterEach, describe, expect, it, vi } from "vitest";

import { COVER_MAX_BYTES, validateCoverFile } from "./coverValidation";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("validateCoverFile", () => {
  it("accepts an empty selection", async () => {
    await expect(validateCoverFile(null)).resolves.toBe("");
  });

  it("rejects unsupported extensions", async () => {
    const file = new File(["gif"], "cover.gif", { type: "image/gif" });

    await expect(validateCoverFile(file)).resolves.toMatch(/unsupported image type/i);
  });

  it("rejects files larger than 1 MB", async () => {
    const file = new File([new Uint8Array(COVER_MAX_BYTES + 1)], "large.png", {
      type: "image/png",
    });

    await expect(validateCoverFile(file)).resolves.toMatch(/too large/i);
  });

  it("accepts a JPEG, PNG or WebP within the limits", async () => {
    const file = new File(["image"], "cover.webp", { type: "image/webp" });

    await expect(validateCoverFile(file)).resolves.toBe("");
  });

  it("rejects images wider or taller than 6000 pixels", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({
        width: 6001,
        height: 100,
        close: vi.fn(),
      })
    );
    const file = new File(["image"], "wide.png", { type: "image/png" });

    await expect(validateCoverFile(file)).resolves.toMatch(/dimensions are too large/i);
  });

  it("accepts images at the dimension limit", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({
        width: 6000,
        height: 6000,
        close: vi.fn(),
      })
    );
    const file = new File(["image"], "edge.png", { type: "image/png" });

    await expect(validateCoverFile(file)).resolves.toBe("");
  });

  it("rejects files the browser cannot decode", async () => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockRejectedValue(new Error("bad image"))
    );
    const file = new File(["image"], "broken.png", { type: "image/png" });

    await expect(validateCoverFile(file)).resolves.toMatch(/valid image/i);
  });
});
