import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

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

  // Logout function
  const logout = useCallback((redirectTo = '/login') => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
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
