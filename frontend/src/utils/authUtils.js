import axios from "axios";
import { TOKEN_KEY, API_BASE_URL } from "./constants";

export const setTokens = (accessToken) => {
  if (accessToken) localStorage.setItem(TOKEN_KEY, accessToken);
};

export const getAccessToken = () => {
  const localToken = localStorage.getItem(TOKEN_KEY);
  if (localToken) return localToken;
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const clearTokens = () => {
  // localStorage 정리
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem('user');

  // sessionStorage 정리 (게스트 토큰 등)
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // sessionStorage 접근 실패 무시
  }
};

export const isTokenExpired = (token) => {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    return payload.exp * 1000 < Date.now();
  } catch {
    return true;
  }
};

/**
 * 토큰 재발급 (순수 axios 사용 - 인터셉터 우회)
 * @returns {Promise<string>} 새로운 accessToken
 */
export const reissueToken = async () => {
  const res = await axios.post(`${API_BASE_URL}/auth/reissue`, null, {
    withCredentials: true,
  });

  const authHeader = res.headers["authorization"] || res.headers["Authorization"];
  const newAccessToken = authHeader?.startsWith("Bearer ")
    ? authHeader.replace("Bearer ", "")
    : authHeader;

  if (!newAccessToken) {
    throw new Error("재발급 응답 헤더에 accessToken이 없습니다.");
  }

  setTokens(newAccessToken);
  return newAccessToken;
};
