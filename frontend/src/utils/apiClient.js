import axios from "axios";
import { API_BASE_URL } from "./constants";
import { getAccessToken, setTokens, clearTokens } from "./authUtils";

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

    // 로그인/회원가입 등 인증 전 요청은 토큰 재발급 로직 제외
    const isAuthRequest =
      originalRequest.url?.includes("/auth/sign-in") ||
      originalRequest.url?.includes("/auth/sign-up");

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
          // reissue는 바디 X, 쿠키(refreshToken) + Authorization(accessToken) 사용
          const reissueRes = await axios.post(
            `${API_BASE_URL}/auth/reissue`,
            null,
            { withCredentials: true },
          );

          // accessToken은 헤더 Authorization: Bearer xxx 로 온다고 했으니 헤더에서 꺼냄
          const authHeader =
            reissueRes.headers["authorization"] ||
            reissueRes.headers["Authorization"];
          const newAccessToken = authHeader?.startsWith("Bearer ")
            ? authHeader.replace("Bearer ", "")
            : authHeader;

          if (!newAccessToken)
            throw new Error("No access token in reissue response");

          setTokens(newAccessToken);
          isRefreshing = false;
          onRefreshed(newAccessToken);

          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return apiClient(originalRequest);
        } catch (refreshError) {
          isRefreshing = false;
          clearTokens();

          // 회의 관련 API는 fallback 처리되므로 리다이렉트하지 않음
          const isMeetingRequest =
            originalRequest.url?.includes("/meetings/") ||
            originalRequest.url?.includes("/meetings");

          if (isMeetingRequest) {
            return Promise.reject(refreshError);
          }

          window.location.href = "/login";
          return Promise.reject(refreshError);
        }
      }

      return new Promise((resolve) => {
        subscribeTokenRefresh((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          resolve(apiClient(originalRequest));
        });
      });
    }
    return Promise.reject(error);
  },
);

export default apiClient;
