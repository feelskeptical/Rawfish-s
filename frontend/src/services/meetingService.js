import apiClient from "../utils/apiClient";

export const meetingService = {
  // 회의 생성
  createMeeting: async (meetingData) => {
    const response = await apiClient.post("/meetings", meetingData);
    return response.data;
  },

  getMeetingInfo: async (code) => {
    // Check if MOCK_MODE is enabled
    const isMockMode = import.meta.env.VITE_MOCK_MODE === "true";

    if (isMockMode) {
      // Mock 구현
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          if (code && code.length > 0) {
            resolve({
              title: "MVP 기능 확정 회의",
              hostNickname: "홍길동",
              roomInfo: "프로젝트의 핵심 기능을 확정하기 위한 회의입니다.",
            });
          } else {
            reject(new Error("회의 코드가 유효하지 않습니다."));
          }
        }, 500);
      });
    }

    // Real API call - GET 요청으로 회의 정보만 조회
    const response = await apiClient.get(`/meetings/join`, {
      params: { code },
    });
    return response.data?.data;
    // Expected request: GET /api/v1/meetings/join?code={code}
    // Expected response:
    // {
    //   code: "200",
    //   message: "요청이 성공하였습니다.",
    //   data: {
    //     hostNickname: "호스트닉네임",
    //     roomInfo: "미팅 설명",
    //     title: "미팅 제목"
    //   }
    // }
  },

  joinMeeting: async (code, nickname) => {
    // Check if MOCK_MODE is enabled
    const isMockMode = import.meta.env.VITE_MOCK_MODE === "true";

    if (isMockMode) {
      // Mock 구현
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          if (code && nickname) {
            resolve({
              meetingId: 1,
              token: "mock_token_" + Date.now(),
              userId: 10,
            });
          } else {
            reject(new Error("회의 참가에 실패했습니다."));
          }
        }, 500);
      });
    }

    // Real API call - POST 요청으로 실제 입장
    const response = await apiClient.post(`/meetings/join?code=${code}`, {
      nickname,
    });
    return response.data?.data;
    // Expected request: POST /api/v1/meetings/join?code={code}
    // Request body: { nickname: "닉네임" }
    // Expected response:
    // {
    //   code: "200",
    //   message: "요청이 성공하였습니다.",
    //   data: {
    //     meetingId: 1,
    //     token: "eyJhbGciOiJIUzI1NiJ9...",
    //     userId: 10
    //   }
    // }
  },

  // 회의 요약 조회
  getMeetingSummary: async (roomId) => {
    const response = await apiClient.get(`/meetings/${roomId}/summary`);
    return response.data?.data ?? response.data;
  },

  // OpenVidu Session Management
  createOpenViduSession: async (meetingCode) => {
    const response = await apiClient.post(`/meetings/${meetingCode}/session`);
    return response.data;
  },

  getOpenViduToken: async (meetingCode, nickname, sessionId) => {
    const response = await apiClient.post(`/meetings/${meetingCode}/token`, {
      nickname,
      sessionId,
    });
    return response.data;
  },

  leaveSession: async (meetingCode) => {
    const response = await apiClient.delete(`/meetings/${meetingCode}/session`);
    return response.data;
  },
};
