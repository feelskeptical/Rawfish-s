import apiClient from "../utils/apiClient";
import { setTokens, clearTokens } from "../utils/authUtils";

/**
 * 서버 응답 공통 스펙:
 * { code: "200", message: "...", data: {} }
 */
const getAuthHeaderToken = (headers) => {
  const auth = headers?.authorization || headers?.Authorization;
  if (!auth) return null;
  return auth.startsWith("Bearer ") ? auth.replace("Bearer ", "") : auth;
};

export const authService = {
  // 회원가입
  async signup(payload) {
    const res = await apiClient.post("/auth/sign-up", payload);
    return res.data;
  },

  // 로그인
  async login({ username, password }) {
    const res = await apiClient.post("/auth/sign-in", {
      username,
      password,
    });

    // accessToken: 응답 헤더 Authorization
    const accessToken = getAuthHeaderToken(res.headers);
    if (!accessToken) {
      throw new Error("로그인 응답 헤더에 accessToken이 없습니다.");
    }

    // refreshToken: Set-Cookie로 내려옴 (HttpOnly)
    setTokens(accessToken);

    // user 정보가 없으므로 최소 정보만 구성
    return {
      accessToken,
      user: { username },
    };
  },

  // 토큰 재발급
  async reissue() {
    const res = await apiClient.post("/auth/reissue", null);
    const accessToken = getAuthHeaderToken(res.headers);
    if (!accessToken) {
      throw new Error("재발급 응답 헤더에 accessToken이 없습니다.");
    }
    setTokens(accessToken);
    return { accessToken };
  },

  // 로그아웃
  async logout() {
    await apiClient.post("/auth/sign-out", null);
    clearTokens();
    return { code: "200", message: "요청이 성공했습니다.", data: {} };
  },

  // 아이디 중복 확인
  async checkDuplicate(username) {
    const res = await apiClient.get("/users/check-duplicate", {
      params: { username },
    });
    const isDuplicate = !!res.data?.data?.isDuplicate;
    return { isDuplicate, available: !isDuplicate };
  },
};
