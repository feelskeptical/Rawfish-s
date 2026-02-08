import axios from "axios";
import { API_BASE_URL } from "./constants";
import { getAccessToken, clearTokens, reissueToken } from "./authUtils";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

// Request 인터셉터
apiClient.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error),
);

// Response 인터셉터 (401 처리 + refresh token)
let isRefreshing = false;
let refreshSubscribers = [];

const subscribeTokenRefresh = (callback) => refreshSubscribers.push(callback);
const onRefreshed = (token) => {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // 로그인/회원가입/중복체크 등 인증 전 요청은 토큰 재발급 로직 제외
    const isAuthRequest =
      originalRequest.url?.includes("/auth/sign-in") ||
      originalRequest.url?.includes("/auth/sign-up") ||
      originalRequest.url?.includes("/users/check-duplicate");

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      !isAuthRequest
    ) {
      originalRequest._retry = true;

      // 동시 401 방지
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          const newAccessToken = await reissueToken();
          isRefreshing = false;
          onRefreshed(newAccessToken);

          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return apiClient(originalRequest);
        } catch (refreshError) {
          isRefreshing = false;
          // 대기 중인 요청들에 실패 전파 후 배열 정리
          refreshSubscribers.forEach((cb) => cb(null));
          refreshSubscribers = [];

          clearTokens();

          // 회의 생성(POST /meetings)만 로그인으로 리다이렉트
          // 나머지 meetings API는 회의 중 토큰 만료 시 튕기지 않도록 예외 처리
          const isMeetingCreateRequest =
            originalRequest.method?.toLowerCase() === "post" &&
            originalRequest.url?.match(/^\/meetings\/?$/);

          const isMeetingRelatedRequest =
            originalRequest.url?.includes("/meetings");

          if (isMeetingRelatedRequest && !isMeetingCreateRequest) {
            return Promise.reject(refreshError);
          }

          // 세션 만료 메시지와 함께 로그인 페이지로 리다이렉트
          window.location.href = "/login?expired=true";
          return Promise.reject(refreshError);
        }
      }

      return new Promise((resolve, reject) => {
        subscribeTokenRefresh((token) => {
          if (!token) {
            return reject(error);
          }
          originalRequest.headers.Authorization = `Bearer ${token}`;
          resolve(apiClient(originalRequest));
        });
      });
    }
    return Promise.reject(error);
  },
);

export default apiClient;
