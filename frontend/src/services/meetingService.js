import apiClient from "../utils/apiClient";

export const meetingService = {
  createMeeting: async (meetingData) => {
    // Check if MOCK_MODE is enabled
    const isMockMode = import.meta.env.VITE_MOCK_MODE === "true";

    if (isMockMode) {
      // Mock 구현
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            roomId: "room_" + Date.now(),
            ...meetingData,
          });
        }, 500);
      });
    }

    // Real API call
    const response = await apiClient.post("/meetings", meetingData);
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

  getMeetingSummary: async (roomId) => {
    // Mock 구현
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve({
          roomId,
          title: "MVP 기능 확정 회의",
          duration: "1시간 15분",
          summary:
            "주요 결정사항: AI 요약 기능 및 안건 관리 시스템 우선 개발 결정. 발언 대기열 기능은 다음 스프린트로 연기.",
          agendas: [
            {
              id: 1,
              title: "안건 1: AI 요약 기능 범위",
              duration: "25분",
              summary:
                "실시간 요약과 회의 종료 후 요약 기능 모두 구현하기로 결정",
            },
            {
              id: 2,
              title: "안건 2: 안건 관리 UI/UX",
              duration: "30분",
              summary:
                "드래그앤드롭 기능과 진행 상황 표시 기능 추가하기로 결정",
            },
          ],
          transcript: [
            {
              speaker: "김개발",
              time: "00:05",
              text: "안녕하세요. 회의를 시작하겠습니다.",
            },
            {
              speaker: "이디자인",
              time: "00:07",
              text: "먼저 AI 요약 기능에 대해 논의해볼까요?",
            },
            {
              speaker: "박기획",
              time: "00:10",
              text: "실시간 요약과 종료 후 요약, 둘 다 필요할 것 같습니다.",
            },
            {
              speaker: "김개발",
              time: "00:15",
              text: "기술적으로는 둘 다 구현 가능합니다.",
            },
            {
              speaker: "이디자인",
              time: "00:18",
              text: "UI 측면에서는 실시간 요약이 더 복잡할 것 같아요.",
            },
            {
              speaker: "박기획",
              time: "00:22",
              text: "그럼 우선순위를 정해볼까요?",
            },
            {
              speaker: "김개발",
              time: "00:25",
              text: "종료 후 요약을 먼저 구현하는 게 좋을 것 같습니다.",
            },
            {
              speaker: "이디자인",
              time: "00:28",
              text: "동의합니다. 실시간은 다음 스프린트에 하면 어떨까요?",
            },
            {
              speaker: "박기획",
              time: "00:32",
              text: "좋아요. 그럼 안건 관리 시스템도 논의해봅시다.",
            },
            {
              speaker: "김개발",
              time: "00:35",
              text: "안건 관리는 CRUD 기능이 기본이겠죠.",
            },
            {
              speaker: "이디자인",
              time: "00:38",
              text: "드래그앤드롭으로 순서 변경하면 좋을 것 같아요.",
            },
            {
              speaker: "박기획",
              time: "00:42",
              text: "진행 상황도 표시되면 좋겠네요.",
            },
            {
              speaker: "김개발",
              time: "00:45",
              text: "상태값으로 pending, current, completed 이렇게 하면 될 것 같습니다.",
            },
            {
              speaker: "이디자인",
              time: "00:48",
              text: "색상으로 구분하면 직관적일 거예요.",
            },
            {
              speaker: "박기획",
              time: "00:52",
              text: "타이머 기능도 필요할까요?",
            },
            {
              speaker: "김개발",
              time: "00:55",
              text: "안건별 타이머가 있으면 시간 관리에 도움이 될 것 같습니다.",
            },
            {
              speaker: "이디자인",
              time: "00:58",
              text: "워닝 알림도 추가하면 좋겠어요.",
            },
            {
              speaker: "박기획",
              time: "01:02",
              text: "발언 대기열 기능은 어떻게 생각하세요?",
            },
            {
              speaker: "김개발",
              time: "01:05",
              text: "순서대로 발언권을 관리하는 거죠?",
            },
            {
              speaker: "이디자인",
              time: "01:08",
              text: "손들기 버튼으로 요청하면 될 것 같아요.",
            },
            {
              speaker: "박기획",
              time: "01:12",
              text: "이건 다음 스프린트로 미룰까요?",
            },
            {
              speaker: "김개발",
              time: "01:15",
              text: "네, AI 요약이랑 안건 관리가 더 중요한 것 같습니다.",
            },
            { speaker: "이디자인", time: "01:18", text: "동의합니다." },
            {
              speaker: "박기획",
              time: "01:22",
              text: "그럼 화면 녹화 기능은요?",
            },
            {
              speaker: "김개발",
              time: "01:25",
              text: "이건 OpenVidu에서 지원하는 기능입니다.",
            },
            {
              speaker: "이디자인",
              time: "01:28",
              text: "녹화 시작/중지 버튼만 추가하면 되겠네요.",
            },
            {
              speaker: "박기획",
              time: "01:32",
              text: "저장 위치는 어디로 할까요?",
            },
            {
              speaker: "김개발",
              time: "01:35",
              text: "S3에 저장하고 링크를 제공하면 될 것 같습니다.",
            },
            {
              speaker: "이디자인",
              time: "01:38",
              text: "다운로드 버튼도 필요하겠네요.",
            },
            {
              speaker: "박기획",
              time: "01:42",
              text: "PDF 내보내기도 논의해봅시다.",
            },
            {
              speaker: "김개발",
              time: "01:45",
              text: "회의록을 PDF로 변환하는 건 어렵지 않아요.",
            },
            {
              speaker: "이디자인",
              time: "01:48",
              text: "마크다운 형식도 지원하면 좋을 것 같아요.",
            },
            { speaker: "박기획", time: "01:52", text: "둘 다 지원합시다." },
            { speaker: "김개발", time: "01:55", text: "네, 구현하겠습니다." },
            {
              speaker: "이디자인",
              time: "01:58",
              text: "히스토리 페이지 디자인도 필요해요.",
            },
            {
              speaker: "박기획",
              time: "02:02",
              text: "과거 회의 목록을 보여주는 페이지죠?",
            },
            {
              speaker: "김개발",
              time: "02:05",
              text: "마이페이지에서 접근하면 될 것 같습니다.",
            },
            {
              speaker: "이디자인",
              time: "02:08",
              text: "검색이랑 필터 기능도 넣을까요?",
            },
            {
              speaker: "박기획",
              time: "02:12",
              text: "기본 목록만 먼저 하고, 검색은 나중에 하죠.",
            },
            {
              speaker: "김개발",
              time: "02:15",
              text: "페이지네이션은 필요할 거예요.",
            },
            {
              speaker: "이디자인",
              time: "02:18",
              text: "무한 스크롤로 할까요?",
            },
            {
              speaker: "박기획",
              time: "02:22",
              text: "페이지네이션이 더 안정적일 것 같아요.",
            },
            { speaker: "김개발", time: "02:25", text: "동의합니다." },
            {
              speaker: "이디자인",
              time: "02:28",
              text: "반응형 디자인도 고려해야 해요.",
            },
            { speaker: "박기획", time: "02:32", text: "모바일 지원은 필수죠." },
            {
              speaker: "김개발",
              time: "02:35",
              text: "MUI 브레이크포인트를 활용하면 됩니다.",
            },
            {
              speaker: "이디자인",
              time: "02:38",
              text: "태블릿 크기도 테스트해야 해요.",
            },
            {
              speaker: "박기획",
              time: "02:42",
              text: "그럼 오늘 회의를 정리해볼까요?",
            },
            {
              speaker: "김개발",
              time: "02:45",
              text: "AI 요약과 안건 관리 우선 개발하기로 했습니다.",
            },
            {
              speaker: "이디자인",
              time: "02:48",
              text: "발언 대기열은 다음 스프린트로 연기했고요.",
            },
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
