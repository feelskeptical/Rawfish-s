import apiClient from "../utils/apiClient";

export const meetingService = {
  // 회의 생성
  createMeeting: async (meetingData) => {
    const response = await apiClient.post("/meetings", meetingData);
    return response.data;
  },

  // 회의 참여
  joinMeeting: async (code, nickname) => {
    const response = await apiClient.get(`/meetings/join`, {
      params: { code },
      headers: nickname ? { "X-User-Nickname": nickname } : {},
    });
    return response.data?.data ?? response.data;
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
