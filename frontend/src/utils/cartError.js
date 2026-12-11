import { firstFieldError, getApiErrorMessage, getFieldErrors } from "./apiError";

export function getCartErrorMessage(
  error,
  fallback = "Unable to update your cart. Please try again."
) {
  const status = error?.response?.status;
  if (status === 409) {
    return getApiErrorMessage(error, "The requested quantity is no longer available.");
  }
  if (status === 401) {
    return "Your session has expired. Please sign in again.";
  }
  const fields = getFieldErrors(error);
  return (
    firstFieldError(fields, "quantity") ||
    firstFieldError(fields, "book_id") ||
    getApiErrorMessage(error, fallback)
  );
}
