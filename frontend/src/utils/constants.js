export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8080/api";
export const TOKEN_KEY = "accessToken";
export const IS_MOCK_MODE = import.meta.env.VITE_MOCK_MODE === "true";
