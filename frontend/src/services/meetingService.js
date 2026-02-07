import apiClient from "../utils/apiClient";
import { setTokens } from "../utils/authUtils";

export const meetingService = {
  createMeeting: async (meetingData) => {
    // Check if MOCK_MODE is enabled
    const isMockMode = import.meta.env.VITE_MOCK_MODE === "true";

    if (isMockMode) {
      // Mock 구현
      return new Promise((resolve) => {
        setTimeout(() => {
          const data = {
            roomId: "room_" + Date.now(),
            ...meetingData,
            participantType: "HOST",
          };
          try {
            sessionStorage.setItem("participantType", data.participantType);
          } catch (error) {
            console.warn("Failed to save participantType to sessionStorage:", error);
          }
          resolve(data);
        }, 500);
      });
    }

    // Real API call
    const response = await apiClient.post("/meetings", meetingData);
    try {
      const authHeader =
        response.headers?.authorization || response.headers?.Authorization;
      const headerToken = authHeader?.startsWith("Bearer ")
        ? authHeader.replace("Bearer ", "")
        : authHeader;
      const bodyAccessToken = response.data?.data?.accessToken;
      const accessToken = headerToken || bodyAccessToken;
      if (accessToken) {
        setTokens(accessToken);
        sessionStorage.setItem("accessToken", accessToken);
      }
      const participantType = response.data?.data?.participantType;
      if (participantType) {
        sessionStorage.setItem("participantType", participantType);
      }
      const meetingToken = response.data?.data?.token;
      if (meetingToken) {
        sessionStorage.setItem("meetingToken", meetingToken);
      }
      const meetingId = response.data?.data?.meetingId;
      if (meetingId) {
        sessionStorage.setItem("meetingId", String(meetingId));
      }
    } catch (error) {
      console.warn("Failed to save participantType to sessionStorage:", error);
    }
    return response.data;
    // Expected request: { title, nickname }
    // Expected response:
    // {
    //   code: 200,
    //   data: {
    //     joinCode: 'ABC123',
    //     roomUrl: 'http://localhost:7880/meeting/ABC123',
    //     token: 'eyJ0eXAi...',
    //     title: '미팅 이름',
    //     nickname: '홍스드 이름'
    //   },
    //   message: '요청이 성공하였습니다.'
    // }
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
    try {
      const participantType = response.data?.data?.participantType;
      if (participantType) {
        sessionStorage.setItem("participantType", participantType);
      }
    } catch (error) {
      console.warn("Failed to save participantType to sessionStorage:", error);
    }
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

    // Debug logging
    console.log("🔍 [joinMeeting] code:", code, "| nickname:", nickname);

    if (isMockMode) {
      // Mock 구현
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          if (code && nickname) {
            const data = {
              meetingId: 1,
              token: "mock_token_" + Date.now(),
              userId: 10,
              participantType: "PARTICIPANT",
            };
            try {
              sessionStorage.setItem("participantType", data.participantType);
            } catch (error) {
              console.warn("Failed to save participantType to sessionStorage:", error);
            }
            resolve(data);
          } else {
            reject(new Error("회의 참가에 실패했습니다."));
          }
        }, 500);
      });
    }

    // Real API call - POST 요청으로 실제 입장
    const payload = { nickname };
    console.log("🔍 [joinMeeting] Sending payload:", JSON.stringify(payload));

    const response = await apiClient.post(`/meetings/join?code=${code}`, payload);
    console.log("✅ [joinMeeting] Response:", response.data);
    try {
      const authHeader =
        response.headers?.authorization || response.headers?.Authorization;
      const headerToken = authHeader?.startsWith("Bearer ")
        ? authHeader.replace("Bearer ", "")
        : authHeader;
      const bodyAccessToken = response.data?.data?.accessToken;
      const accessToken = headerToken || bodyAccessToken;
      if (accessToken) {
        setTokens(accessToken);
        sessionStorage.setItem("accessToken", accessToken);
      }
      const participantType = response.data?.data?.participantType;
      if (participantType) {
        sessionStorage.setItem("participantType", participantType);
      }
      const meetingToken = response.data?.data?.token;
      if (meetingToken) {
        sessionStorage.setItem("meetingToken", meetingToken);
      }
      const meetingId = response.data?.data?.meetingId;
      if (meetingId) {
        sessionStorage.setItem("meetingId", String(meetingId));
      }
    } catch (error) {
      console.warn("Failed to save participantType to sessionStorage:", error);
    }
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

  getMeetingSummary: async (roomId) => {
    try {
      // 실제 API 호출 (명세: GET /api/v1/meetings/historys/{meetingId}/report)
      const response = await apiClient.get(`/meetings/historys/${roomId}/report`);
      const data = response.data?.data || response.data;

      // participantCount가 0이면 아직 데이터가 생성되지 않은 상태
      if (!data.participantCount) {
        throw new Error('회의 요약이 아직 생성되지 않았습니다.');
      }

      // API 응답 필드를 컴포넌트가 기대하는 형식으로 변환
      return {
        ...data,
        roomId: roomId,
        title: data.meetingTitle || '알 수 없는 회의',
        duration: data.meetingDurationMinutes
          ? `${Math.floor(data.meetingDurationMinutes / 60)}시간 ${data.meetingDurationMinutes % 60}분`.replace('0시간 ', '').replace(' 0분', '')
          : '0분',
        participants: data.participantCount || 0,
        // API actionItems에 summary(안건별 요약) 필드 추가
        agendas: (data.actionItems || []).map(item => ({
          ...item,
          summary: item.agendaSummary || '',
        })),
        // API scripts 필드를 프론트엔드 transcript 형식으로 변환
        transcript: (data.scripts || []).map(script => ({
          speaker: script.nickname || '알 수 없음',
          text: script.stt || '',
          time: script.spokenAt || '',
        })),
        // keyDecisions 문자열을 배열로 파싱 (줄바꿈 또는 쉼표 구분)
        keyDecisions: data.keyDecisions
          ? data.keyDecisions.split(/\s*\d+\)\s*/).flatMap(s => s.split(/\n/)).map(s => s.trim()).filter(Boolean)
          : [],
      };
    } catch (error) {
      console.warn('회의 리포트 API 호출 실패:', error.message);
      throw error;
    }
  },

  createAgendas: async (meetingId, agendas) => {
    const isMockMode = import.meta.env.VITE_MOCK_MODE === "true";

    if (isMockMode) {
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            agendas: (agendas || []).map((agenda, index) => ({
              id: index + 1,
              title: agenda.title,
              isChecked: false,
              sortOrder: agenda.sortOrder ?? index + 1,
              estimatedMinutes: agenda.estimatedMinutes ?? 0,
            })),
          });
        }, 300);
      });
    }

    const response = await apiClient.post(
      `/meetings/${meetingId}/agendas`,
      agendas,
    );
    return response.data?.data ?? response.data;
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

  // 회의 히스토리 목록 조회
  getMeetingHistory: async () => {
    try {
      const response = await apiClient.get('/meetings/historys');
      const data = response.data?.data || [];

      // API 응답 필드를 컴포넌트가 기대하는 형식으로 변환
      return data.map(meeting => ({
        id: meeting.meetingId,
        title: meeting.title,
        date: meeting.date,
        duration: meeting.durationMinutes
          ? `${Math.floor(meeting.durationMinutes / 60)}시간 ${meeting.durationMinutes % 60}분`.replace('0시간 ', '').replace(' 0분', '')
          : '0분',
        participants: meeting.participantCount || 0,
        participantType: meeting.participantType,
      }));
    } catch (error) {
      console.warn('회의 히스토리 API 실패, 목업 데이터 사용:', error.message);
      // Fallback to mock data
      return [
        { id: 'room_1', title: 'MVP 기능 확정 회의', date: '2024-01-19', duration: '1시간 15분', participants: 5 },
        { id: 'room_2', title: 'UI/UX 디자인 검토', date: '2024-01-18', duration: '45분', participants: 3 },
        { id: 'room_3', title: '스프린트 계획 회의', date: '2024-01-17', duration: '2시간', participants: 7 },
        { id: 'room_4', title: '백엔드 API 설계 논의', date: '2024-01-16', duration: '1시간 30분', participants: 4 },
        { id: 'room_5', title: '프론트엔드 코드 리뷰', date: '2024-01-15', duration: '50분', participants: 3 },
        { id: 'room_6', title: '데이터베이스 스키마 검토', date: '2024-01-14', duration: '1시간', participants: 5 },
        { id: 'room_7', title: '보안 취약점 분석', date: '2024-01-13', duration: '1시간 45분', participants: 6 },
        { id: 'room_8', title: '배포 파이프라인 구축', date: '2024-01-12', duration: '2시간 30분', participants: 4 },
        { id: 'room_9', title: '사용자 피드백 분석', date: '2024-01-11', duration: '55분', participants: 8 },
        { id: 'room_10', title: '성능 최적화 논의', date: '2024-01-10', duration: '1시간 20분', participants: 5 },
      ];
    }
  },
};
