import apiClient from '../utils/apiClient';

export const authService = {
  login: async (loginData) => {
    // Mock 구현 (백엔드 완성 시 주석 해제)
    console.log('Login attempt:', loginData); // 디버깅용
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        // 테스트용 계정: admin/admin 또는 test/test
        if (
          (loginData.username === 'admin' && loginData.password === 'admin') ||
          (loginData.username === 'test' && loginData.password === 'test')
        ) {
          const response = {
            accessToken: 'mock_access_token_' + Date.now(),
            refreshToken: 'mock_refresh_token_' + Date.now(),
            user: {
              id: loginData.username === 'admin' ? 1 : 2,
              username: loginData.username,
              name: loginData.username === 'admin' ? '관리자' : '테스트 사용자'
            },
          };
          console.log('Login success:', response); // 디버깅용
          resolve(response);
        } else {
          console.log('Login failed'); // 디버깅용
          reject(new Error('아이디 또는 비밀번호가 올바르지 않습니다.'));
        }
      }, 500);
    });
    // const response = await apiClient.post('/auth/login', loginData);
    // return response.data;
  },

  signup: async (signupData) => {
    // Mock 구현
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ success: true, message: '회원가입이 완료되었습니다.' });
      }, 500);
    });
    // const response = await apiClient.post('/auth/signup', signupData);
    // return response.data;
  },

  checkUsername: async (username) => {
    // Mock 구현
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({ available: username !== 'admin' });
      }, 300);
    });
    // const response = await apiClient.get(`/auth/check-username/${username}`);
    // return response.data;
  },
};
