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

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      // 동시 401 방지
      if (!isRefreshing) {
        isRefreshing = true;
        try {
          // reissue는 바디 X, 쿠키(refreshToken) + Authorization(accessToken) 사용
          const reissueRes = await axios.post(
            `${API_BASE_URL}/api/v1/auth/reissue`,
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
