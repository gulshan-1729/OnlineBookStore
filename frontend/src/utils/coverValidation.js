export const COVER_MAX_BYTES = 1024 * 1024;
export const COVER_MAX_DIMENSION = 6000;
export const COVER_EXTENSIONS = ["jpg", "jpeg", "png", "webp"];

export async function validateCoverFile(file) {
  if (!file) {
    return "";
  }

  const name = typeof file.name === "string" ? file.name : "";
  const extension = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  if (!COVER_EXTENSIONS.includes(extension)) {
    return "Unsupported image type. Use JPEG, PNG or WebP.";
  }
  if (file.size > COVER_MAX_BYTES) {
    return "Image file is too large (maximum 1 MB).";
  }

  if (typeof globalThis.createImageBitmap === "function") {
    let bitmap;
    try {
      bitmap = await globalThis.createImageBitmap(file);
    } catch {
      return "Upload a valid image file.";
    }
    const width = bitmap?.width ?? 0;
    const height = bitmap?.height ?? 0;
    bitmap?.close?.();
    if (width > COVER_MAX_DIMENSION || height > COVER_MAX_DIMENSION) {
      return "Image dimensions are too large (maximum 6000 x 6000 pixels).";
    }
  }

  return "";
}
