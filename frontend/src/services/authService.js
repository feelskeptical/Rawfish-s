import apiClient from "../utils/apiClient";
import { IS_MOCK_MODE } from "../utils/constants";
import { setTokens, clearTokens } from "../utils/authUtils";

/**
 * 서버 응답 공통 포맷:
 * { code: "200", message: "...", data: {} }
 */
const getAuthHeaderToken = (headers) => {
  const auth = headers?.authorization || headers?.Authorization;
  if (!auth) return null;
  return auth.startsWith("Bearer ") ? auth.replace("Bearer ", "") : auth;
};

const mockDbKey = "mock_users_v1";
const loadMockUsers = () => JSON.parse(localStorage.getItem(mockDbKey) || "[]");
const saveMockUsers = (users) =>
  localStorage.setItem(mockDbKey, JSON.stringify(users));

export const authService = {
  // 회원가입
  async signup(payload) {
    if (IS_MOCK_MODE) {
      const users = loadMockUsers();
      const isDuplicate = users.some((u) => u.username === payload.username);
      if (isDuplicate) throw new Error("이미 사용 중인 아이디입니다.");
      users.push({
        username: payload.username,
        password: payload.password,
        name: payload.name,
      });
      saveMockUsers(users);
      return { code: "200", message: "요청이 성공하였습니다.", data: {} };
    }

    const res = await apiClient.post("/api/v1/auth/sign-up", payload);
    return res.data;
  },

  // 로그인
  async login({ username, password }) {
    // ✅ 프론트 개발용 임시 로그인 (요구사항)
    // - try/catch로 서버 호출 실패해도 admin/admin이면 통과
    try {
      if (IS_MOCK_MODE) {
        // mock login
        if (username === "admin" && password === "admin") {
          const accessToken = "dev-access-token-admin";
          setTokens(accessToken);
          return {
            accessToken,
            user: { id: 0, username: "admin", name: "관리자" },
          };
        }

        const users = loadMockUsers();
        const found = users.find(
          (u) => u.username === username && u.password === password,
        );
        if (!found)
          throw new Error("아이디 또는 비밀번호가 올바르지 않습니다.");

        const accessToken = `dev-access-token-${username}`;
        setTokens(accessToken);
        return {
          accessToken,
          user: { id: 1, username: found.username, name: found.name },
        };
      }

      const res = await apiClient.post("/api/v1/auth/sign-in", {
        username,
        password,
      });

      // ✅ accessToken: 응답 헤더 Authorization
      const accessToken = getAuthHeaderToken(res.headers);
      if (!accessToken)
        throw new Error("로그인 응답 헤더에 accessToken이 없습니다.");

      // refreshToken: Set-Cookie로 내려오며 HttpOnly라 JS로 못 읽음(정상)
      setTokens(accessToken);

      // 명세에 user가 없으니 프론트에서는 최소 정보만 구성(필요시 백엔드에 user info API 추가)
      return {
        accessToken,
        user: { username }, // 임시
      };
    } catch (err) {
      // ✅ 서버가 없어도 admin/admin은 통과
      if (username === "admin" && password === "admin") {
        const accessToken = "dev-access-token-admin";
        setTokens(accessToken);
        return {
          accessToken,
          user: { id: 0, username: "admin", name: "관리자" },
        };
      }
      throw err;
    }
  },

  // 토큰 재발급 (대부분 apiClient 인터셉터에서 자동 처리됨)
  async reissue() {
    const res = await apiClient.post("/api/v1/auth/reissue", null);
    const accessToken = getAuthHeaderToken(res.headers);
    if (!accessToken)
      throw new Error("재발급 응답 헤더에 accessToken이 없습니다.");
    setTokens(accessToken);
    return { accessToken };
  },

  // 로그아웃
  async logout() {
    if (IS_MOCK_MODE) {
      clearTokens();
      return { code: "200", message: "요청이 성공하였습니다.", data: {} };
    }

    await apiClient.post("/api/v1/auth/sign-out", null);
    clearTokens();
    return { code: "200", message: "요청이 성공하였습니다.", data: {} };
  },

  // 아이디 중복 확인
  async checkDuplicate(username) {
    if (IS_MOCK_MODE) {
      const users = loadMockUsers();
      const isDuplicate =
        users.some((u) => u.username === username) || username === "admin";
      return { isDuplicate, available: !isDuplicate };
    }

    const res = await apiClient.get("/api/v1/users/check-duplicate", {
      params: { username },
    });
    const isDuplicate = !!res.data?.data?.isDuplicate;
    return { isDuplicate, available: !isDuplicate };
  },
};
