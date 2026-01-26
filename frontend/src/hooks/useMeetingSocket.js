/* eslint-disable react-hooks/set-state-in-effect */
// useMeetingSocket.js
import { useCallback, useEffect, useRef, useState } from "react";
import { MeetingWsClient } from "../services/meetingWsClient";
import MeetingWsService from "../services/meetingWsService";
import { authService } from "../services/authService";
import { getAccessToken, isTokenExpired } from "../utils/authUtils";

export const useMeetingSocket = ({
  wsBaseUrl,
  meetingId,
  enabled = true, // ✅ 추가
}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);
  const [queueUsers, setQueueUsers] = useState([]);
  const [agendas, setAgendas] = useState([]);
  const [authToken, setAuthToken] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  // ✅ 렌더마다 새로 만들지 말고 ref로 유지 (중복 연결/폭주 방지 핵심)
  const clientRef = useRef(null);
  const serviceRef = useRef(null);
  const refreshInFlightRef = useRef(null);

  // ✅ client 생성(또는 wsBaseUrl 변경 시 교체)
  const handleAuthError = useCallback(
    async (authError) => {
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
  const enqueue = useCallback(() => serviceRef.current?.enqueue?.(), []);
  const getQueue = useCallback(() => serviceRef.current?.getQueue?.(), []);

  const agendaSync = useCallback(() => serviceRef.current?.agendaSync?.(), []);
  const agendaAdd = useCallback(
    (payload) => serviceRef.current?.agendaAdd?.(payload),
    [],
  );
  const agendaUpdate = useCallback(
    (payload) => serviceRef.current?.agendaUpdate?.(payload),
    [],
  );
  const agendaRemove = useCallback(
    (payload) => serviceRef.current?.agendaRemove?.(payload),
    [],
  );
  const agendaCheck = useCallback(
    (payload) => serviceRef.current?.agendaCheck?.(payload),
    [],
  );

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
  };
};
