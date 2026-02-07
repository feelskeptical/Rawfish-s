import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import { clearTokens } from '../utils/authUtils';

export const useAuth = () => {
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);

  // Check authentication status
  useEffect(() => {
    const checkAuth = () => {
      const token = localStorage.getItem('accessToken');
      const user = localStorage.getItem('user');

      if (token && user) {
        try {
          const parsedUser = JSON.parse(user);
          setIsAuthenticated(true);
          setUsername(parsedUser.username || parsedUser.name || '사용자');
        } catch (error) {
          console.error('Failed to parse user data:', error);
          setIsAuthenticated(false);
          setUsername('');
        }
      } else {
        setIsAuthenticated(false);
        setUsername('');
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  // Logout function — 서버 세션 무효화 + 모든 스토리지 정리
  const logout = useCallback(async (redirectTo = '/login') => {
    try {
      await authService.logout();
    } catch (e) {
      // 서버 로그아웃 실패해도 로컬 정리는 진행
      console.warn('서버 로그아웃 실패:', e);
    }

    // localStorage 정리
    clearTokens();
    localStorage.removeItem('guestNickname');
    localStorage.removeItem('mediaPreferences');

    // sessionStorage 전체 정리
    sessionStorage.clear();

    setIsAuthenticated(false);
    setUsername('');
    navigate(redirectTo);
  }, [navigate]);

  // Require authentication (redirect if not authenticated)
  const requireAuth = useCallback((redirectTo = '/login') => {
    if (!loading && !isAuthenticated) {
      navigate(redirectTo);
    }
  }, [isAuthenticated, loading, navigate]);

  return {
    isAuthenticated,
    username,
    loading,
    logout,
    requireAuth,
  };
};
