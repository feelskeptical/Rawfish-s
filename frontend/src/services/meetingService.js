import apiClient from '../utils/apiClient';

export const meetingService = {
  createMeeting: async (meetingData) => {
    // Mock 구현
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          roomId: 'room_' + Date.now(),
          ...meetingData,
        });
      }, 500);
    });
    // const response = await apiClient.post('/meetings', meetingData);
    // return response.data;
  },

  joinMeeting: async (roomId) => {
    // Mock 구현
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (roomId && roomId.length > 0) {
          resolve({
            roomId,
            title: 'MVP 기능 확정 회의',
            participantCount: 5,
          });
        } else {
          reject(new Error('회의 ID가 유효하지 않습니다.'));
        }
      }, 500);
    });
    // const response = await apiClient.get(`/meetings/${roomId}/join`);
    // return response.data;
  },

  getMeetingSummary: async (roomId) => {
    // Mock 구현
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          roomId,
          title: 'MVP 기능 확정 회의',
          duration: '1시간 15분',
          summary: '주요 결정사항: AI 요약 기능 및 안건 관리 시스템 우선 개발 결정. 발언 대기열 기능은 다음 스프린트로 연기.',
          agendas: [
            {
              id: 1,
              title: '안건 1: AI 요약 기능 범위',
              duration: '25분',
              summary: '실시간 요약과 회의 종료 후 요약 기능 모두 구현하기로 결정',
            },
            {
              id: 2,
              title: '안건 2: 안건 관리 UI/UX',
              duration: '30분',
              summary: '드래그앤드롭 기능과 진행 상황 표시 기능 추가하기로 결정',
            },
          ],
          transcript: [
            { speaker: '김개발', time: '00:05', text: '안녕하세요. 회의를 시작하겠습니다.' },
            { speaker: '이디자인', time: '00:07', text: '먼저 AI 요약 기능에 대해 논의해볼까요?' },
            { speaker: '박기획', time: '00:10', text: '실시간 요약과 종료 후 요약, 둘 다 필요할 것 같습니다.' },
          ],
        });
      }, 500);
    });
    // const response = await apiClient.get(`/meetings/${roomId}/summary`);
    // return response.data;
  },

  // OpenVidu Session Management
  createOpenViduSession: async (meetingCode) => {
    const response = await apiClient.post(`/meetings/${meetingCode}/session`);
    return response.data;
    // Expected response:
    // {
    //   sessionId: 'ses_abc123',
    //   meetingCode: 'ABC123',
    //   createdAt: '2026-01-21T10:30:00Z'
    // }
  },

  getOpenViduToken: async (meetingCode, nickname, sessionId) => {
    const response = await apiClient.post(`/meetings/${meetingCode}/token`, {
      nickname,
      sessionId,
    });
    return response.data;
    // Expected response:
    // {
    //   token: 'wss://openvidu-server:4443?...',
    //   sessionId: 'ses_abc123',
    //   connectionData: {
    //     displayName: 'nickname',
    //     userId: 'user_123',
    //     role: 'participant',
    //     isGuest: false
    //   }
    // }
  },

  leaveSession: async (meetingCode) => {
    const response = await apiClient.delete(`/meetings/${meetingCode}/session`);
    return response.data;
  },
};
