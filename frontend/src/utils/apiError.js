export function getApiErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  return error?.response?.data?.detail || fallback;
}

export function getFieldErrors(error) {
  return error?.response?.data?.fields || {};
}

export function firstFieldError(fields, name) {
  const value = fields?.[name];
  return Array.isArray(value) ? value[0] : value;
}