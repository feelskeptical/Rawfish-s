/* eslint-disable react-hooks/set-state-in-effect */
// useMeetingSocket.js
import { useCallback, useEffect, useRef, useState } from "react";
import { MeetingWsClient } from "../services/meetingWsClient";
import MeetingWsService from "../services/meetingWsService";
import { authService } from "../services/authService";
import { getAccessToken, isTokenExpired } from "../utils/authUtils";

// ✅ Mock 모드 확인
const isMockMode = import.meta.env.VITE_MOCK_MODE === "true";

// ✅ Mock 안건 데이터
const initialMockAgendas = [
  { id: 1, title: "프로젝트 진행 상황 공유", duration: "10분", status: "completed" },
  { id: 2, title: "이번 주 목표 설정", duration: "15분", status: "current" },
  { id: 3, title: "이슈 및 블로커 논의", duration: "20분", status: "pending" },
  { id: 4, title: "다음 스프린트 계획", duration: "15분", status: "pending" },
];

export const useMeetingSocket = ({
  wsBaseUrl,
  meetingId,
  enabled = true, // ✅ 추가
}) => {
  const [isConnected, setIsConnected] = useState(isMockMode ? true : false);
  const [error, setError] = useState(null);
  const [queueUsers, setQueueUsers] = useState([]);
  const [agendas, setAgendas] = useState(isMockMode ? initialMockAgendas : []);
  const [authToken, setAuthToken] = useState(null);
  const [authReady, setAuthReady] = useState(isMockMode ? true : false);

  // ✅ 렌더마다 새로 만들지 말고 ref로 유지 (중복 연결/폭주 방지 핵심)
  const clientRef = useRef(null);
  const serviceRef = useRef(null);
  const refreshInFlightRef = useRef(null);

  // ⚠️ WebSocket 비활성화 시 early return
  if (!enabled) {
    return {
      isConnected: false,
      error: null,
      queueUsers: [],
      agendas: [],
      enqueue: () => {},
      getQueue: () => {},
      agendaSync: () => {},
      agendaAdd: () => {},
      agendaUpdate: () => {},
      agendaRemove: () => {},
      agendaCheck: () => {},
      agendaReorder: () => {},
    };
  }

  // ✅ client 생성(또는 wsBaseUrl 변경 시 교체)
  const handleAuthError = useCallback(
    async (authError) => {
      if (isMockMode) return; // Mock 모드에서는 무시

      setIsConnected(false);
      setAuthReady(false);

      if (authError?.code === "AUTH_005") {
        if (!refreshInFlightRef.current) {
          refreshInFlightRef.current = authService
            .reissue()
            .then(({ accessToken }) => {
              setAuthToken(accessToken);
              setAuthReady(true);
              clientRef.current?.setAuthToken?.(accessToken);
            })
            .catch((e) => {
              setAuthToken(null);
              setAuthReady(false);
              setError(e);
            })
            .finally(() => {
              refreshInFlightRef.current = null;
            });
        }
        return;
      }

      setAuthToken(null);
      setAuthReady(false);
      setError(new Error(authError?.message || "Authentication failed"));
    },
    [setError],
  );

  useEffect(() => {
    if (isMockMode) return; // Mock 모드에서는 토큰 처리 불필요

    if (!enabled) {
      setAuthReady(false);
      setAuthToken(null);
      return;
    }

    let cancelled = false;

    const resolveToken = async () => {
      const token = getAccessToken();
      if (!token) {
        if (!cancelled) {
          setAuthReady(false);
          setAuthToken(null);
        }
        return;
      }

      if (!isTokenExpired(token)) {
        if (!cancelled) {
          setAuthReady(true);
          setAuthToken(token);
        }
        return;
      }

      if (refreshInFlightRef.current) return;

      refreshInFlightRef.current = authService
        .reissue()
        .then(({ accessToken }) => {
          if (cancelled) return;
          setAuthToken(accessToken);
          setAuthReady(true);
          clientRef.current?.setAuthToken?.(accessToken);
        })
        .catch((e) => {
          if (cancelled) return;
          setAuthToken(null);
          setAuthReady(false);
          setError(e);
        })
        .finally(() => {
          refreshInFlightRef.current = null;
        });
    };

    void resolveToken();
    return () => {
      cancelled = true;
    };
  }, [enabled, setError]);

  // client setup (recreate on wsBaseUrl/token change)
  useEffect(() => {
    if (isMockMode) return; // Mock 모드에서는 클라이언트 불필요

    if (!clientRef.current) {
      clientRef.current = new MeetingWsClient({
        wsBaseUrl,
        authToken,
        onError: (e) => setError(e),
        onAuthError: handleAuthError,
      });
      return;
    }

    if (clientRef.current.wsBaseUrl !== wsBaseUrl) {
      const prevClient = clientRef.current;

      clientRef.current = new MeetingWsClient({
        wsBaseUrl,
        authToken,
        onError: (e) => setError(e),
        onAuthError: handleAuthError,
      });

      void prevClient.disconnect();
      return;
    }

    if (authToken) {
      clientRef.current.setAuthToken?.(authToken);
    }
  }, [wsBaseUrl, authToken, handleAuthError, setError]);

  // ✅ service 생성(회의 id 바뀌면 교체)
  useEffect(() => {
    if (isMockMode) return; // Mock 모드에서는 서비스 불필요
    if (!clientRef.current) return;

    serviceRef.current?.unsubscribe?.();
    serviceRef.current = new MeetingWsService({
      client: clientRef.current,
      meetingId,
      onQueue: setQueueUsers,
      onAgendas: setAgendas,
    });
  }, [meetingId]);

  useEffect(() => {
    if (isMockMode) return; // Mock 모드에서는 연결 불필요

    const client = clientRef.current;
    const service = serviceRef.current;
    if (!client || !service) return;

    // ✅ enabled=false면 연결 시도 자체를 안 함 + 이미 붙어있으면 끊음
    if (!enabled || !authReady) {
      setIsConnected(false);
      void client.disconnect();
      return;
    }

    client.connect({
      onConnected: () => {
        setIsConnected(true);
        try {
          service.subscribe(); // topic 구독
        } catch (e) {
          setError(e);
        }
      },
      onDisconnected: () => setIsConnected(false),
    });

    // Cleanup
    return () => {
      setIsConnected(false);
      service?.unsubscribe?.();
      void client.disconnect(); // MeetingWsClient.disconnect()가 async여도 안전
    };
  }, [enabled, meetingId, authReady]);

  // ✅ 아래 함수들은 항상 존재해야 함 (연결 전/disabled 상태에서도 UI가 안 죽게)
  const enqueue = useCallback(() => {
    if (isMockMode) return;
    serviceRef.current?.enqueue?.();
  }, []);

  const getQueue = useCallback(() => {
    if (isMockMode) return;
    serviceRef.current?.getQueue?.();
  }, []);

  const agendaSync = useCallback(() => {
    if (isMockMode) return;
    serviceRef.current?.agendaSync?.();
  }, []);

  const agendaAdd = useCallback((payload) => {
    if (isMockMode) {
      // Mock 모드: 로컬 상태에 직접 추가
      const newAgenda = {
        id: Date.now(),
        title: payload.title || "새 안건",
        duration: `${payload.estimatedMinutes || 5}분`,
        status: "pending",
      };
      setAgendas((prev) => [...prev, newAgenda]);
      return;
    }
    serviceRef.current?.agendaAdd?.(payload);
  }, []);

  const agendaUpdate = useCallback((payload) => {
    if (isMockMode) {
      // Mock 모드: 로컬 상태에서 수정
      setAgendas((prev) =>
        prev.map((agenda) =>
          agenda.id === payload.agendaId
            ? { ...agenda, title: payload.title || agenda.title }
            : agenda
        )
      );
      return;
    }
    serviceRef.current?.agendaUpdate?.(payload);
  }, []);

  const agendaRemove = useCallback((payload) => {
    if (isMockMode) {
      // Mock 모드: 로컬 상태에서 삭제
      setAgendas((prev) => prev.filter((agenda) => agenda.id !== payload.agendaId));
      return;
    }
    serviceRef.current?.agendaRemove?.(payload);
  }, []);

  const agendaCheck = useCallback((payload) => {
    if (isMockMode) {
      // Mock 모드: 로컬 상태에서 완료 상태 토글
      setAgendas((prev) =>
        prev.map((agenda) =>
          agenda.id === payload.agendaId
            ? {
                ...agenda,
                status: payload.isChecked ? "completed" : "pending",
              }
            : agenda
        ),
      );
      return;
    }
    serviceRef.current?.agendaCheck?.(payload);
  }, []);

  // ✅ 순서 변경 (드래그 앤 드롭용)
  const agendaReorder = useCallback((reorderedAgendas) => {
    if (isMockMode) {
      setAgendas(reorderedAgendas);
      return;
    }
    // 실제 모드에서는 서버에 순서 변경 요청 (구현 필요시 추가)
    // serviceRef.current?.agendaReorder?.(reorderedAgendas);
  }, []);

  return {
    isConnected,
    error,
    queueUsers,
    agendas,
    enqueue,
    getQueue,
    agendaSync,
    agendaAdd,
    agendaUpdate,
    agendaRemove,
    agendaCheck,
    agendaReorder, // ✅ 새로 추가
  };
};
