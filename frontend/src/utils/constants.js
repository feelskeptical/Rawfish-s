export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "https://28b2a24d-b1dd-43d8-aeba-2977747f5447.mock.pstmn.io";
//   "http://localhost:8080/api";
export const TOKEN_KEY = "accessToken";
export const REFRESH_TOKEN_KEY = "refeshToken"; // (명세상 HttpOnly cookie라 보통 JS로 안 씀)
export const IS_MOCK_MODE = import.meta.env.VITE_MOCK_MODE === "false";
