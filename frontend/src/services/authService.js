import { apiClient, refreshAccessToken } from "../api/client";

export async function register(payload) {
  const { data } = await apiClient.post("/auth/register/", payload);
  return data;
}

export async function login(payload) {
  const { data } = await apiClient.post("/auth/login/", payload);
  return data;
}

export async function refreshSession() {
  return refreshAccessToken();
}

export async function logout() {
  await apiClient.post("/auth/logout/");
}

export async function fetchMe() {
  const { data } = await apiClient.get("/auth/me/");
  return data;
}

export async function updateProfile(payload) {
  const { data } = await apiClient.patch("/auth/profile/", payload);
  return data;
}

export async function changePassword(payload) {
  const { data } = await apiClient.post("/auth/change-password/", payload);
  return data;
}