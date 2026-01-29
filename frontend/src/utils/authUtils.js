import { TOKEN_KEY } from "./constants";

export const setTokens = (accessToken) => {
  if (accessToken) sessionStorage.setItem(TOKEN_KEY, accessToken);
};

export const getAccessToken = () => sessionStorage.getItem(TOKEN_KEY);

export const clearTokens = () => {
  sessionStorage.removeItem(TOKEN_KEY);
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
