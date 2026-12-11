import axios from "axios";

const baseURL = import.meta.env.VITE_API_BASE_URL || "/api/v1";

let accessToken = null;
let refreshRequest = null;
let sessionExpiredHandler = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export function setSessionExpiredHandler(handler) {
  sessionExpiredHandler = handler;
}

// Shared by the 401 interceptor and the AuthContext bootstrap so concurrent
// callers (e.g. React StrictMode's double effect) never race two refresh POSTs.
export function refreshAccessToken() {
  // The refresh endpoint requires the CSRF cookie; calling it without one can
  // only produce a 403, so skip the request entirely (e.g. first anonymous load).
  if (!readCookie("csrftoken")) {
    return Promise.reject(new Error("No refresh session."));
  }
  if (!refreshRequest) {
    refreshRequest = axios
      .post(`${baseURL}/auth/refresh/`, null, {
        withCredentials: true,
        headers: { "X-CSRFToken": readCookie("csrftoken") },
      })
      .then(
        ({ data }) => {
          setAccessToken(data.access);
          refreshRequest = null;
          return data;
        },
        (error) => {
          setAccessToken(null);
          refreshRequest = null;
          throw error;
        }
      );
  }
  return refreshRequest;
}

function readCookie(name) {
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.split("=")[1]) : null;
}

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

apiClient.interceptors.request.use((config) => {
  // Axios 1.x JSON-encodes FormData when a JSON content type is set, which
  // destroys uploaded File parts. Let the browser add the multipart boundary.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  const csrfToken = readCookie("csrftoken");
  if (csrfToken) {
    config.headers["X-CSRFToken"] = csrfToken;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;
    const url = config?.url || "";
    // Login/register failures must surface directly; refresh failures must not loop.
    const skipRefresh = ["/auth/login", "/auth/register", "/auth/refresh"].some((path) =>
      url.includes(path)
    );
    if (!response || response.status !== 401 || config?._retried || skipRefresh) {
      return Promise.reject(error);
    }
    if (!readCookie("csrftoken")) {
      return Promise.reject(error);
    }
    config._retried = true;
    try {
      await refreshAccessToken();
      return apiClient(config);
    } catch (refreshError) {
      sessionExpiredHandler?.();
      return Promise.reject(refreshError);
    }
  }
);
