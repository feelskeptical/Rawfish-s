/* eslint-disable react-hooks/set-state-in-effect */
// useMeetingSocket.js
import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { MeetingWsClient } from "../services/meetingWsClient";
import MeetingWsService, { MEETING_EVENT } from "../services/meetingWsService";
import { authService } from "../services/authService";
import { getAccessToken, isTokenExpired } from "../utils/authUtils";

const normalizeSttItem = (item) => {
  if (!item) return null;
  const nickname = item.nickname ?? item.speaker ?? item.name ?? "";
  const stt = item.stt ?? item.text ?? "";
  const spokenAt = item.spokenAt ?? item.timestamp ?? item.time ?? "";
  const hasContent =
    String(nickname || "").trim() ||
    String(stt || "").trim() ||
    String(spokenAt || "").trim();
  if (!hasContent) return null;
  return {
    nickname: String(nickname ?? ""),
    stt: String(stt ?? ""),
    spokenAt: String(spokenAt ?? ""),
  };
};

const buildSttKey = (item) =>
  `${item?.spokenAt ?? ""}|${item?.nickname ?? ""}|${item?.stt ?? ""}`;

const mergeSttItems = (prev, incoming) => {
  const merged = [];
  const seen = new Set();
  const addItem = (raw) => {
    const item = normalizeSttItem(raw);
    if (!item) return;
    const key = buildSttKey(item);
    if (seen.has(key)) return;
    seen.add(key);
    merged.push(item);
  };
  (incoming || []).forEach(addItem);
  (prev || []).forEach(addItem);
  return merged;
};

// appendSttItem은 sttKeySetRef 기반 O(1) 체크로 대체됨 (hook 내부)

const parseTimerTime = (value) => {
  if (!value) return null;
  if (typeof value === "number") return value;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
};

const normalizeNumber = (value, fallback = 0) => {
  const num = Number(value);
  if (Number.isFinite(num)) return num;
  return fallback;
};

const getRemainingSeconds = ({
  durationSeconds,
  serverStartAtMs,
  serverNowMs,
}) => {
  if (!durationSeconds || !serverStartAtMs || !serverNowMs) return 0;
  const durationMs = durationSeconds * 1000;
  const elapsedMs = Math.max(0, serverNowMs - serverStartAtMs);
  const remainingMs = durationMs - elapsedMs;
  return Math.max(0, Math.ceil(remainingMs / 1000));
};

const EMPTY_TIMER_STATE = {
  eventType: null,
  eventId: 0,
  active: false,
  durationSeconds: 0,
  remainingSeconds: 0,
  serverNow: null,
  serverStartAt: null,
};

const EMPTY_OFF_AGENDA_STATE = {
  eventId: 0,
  payload: null,
  receivedAt: null,
};

export const useMeetingSocket = ({
  wsBaseUrl,
  meetingId,
  enabled = false,
  onMeetingEnd,
  authTokenOverride,
}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);
  const [queueUsers, setQueueUsers] = useState([]);
  const [agendas, setAgendas] = useState([]);
  const [sttItems, setSttItems] = useState([]);
  const [meetingInfo, setMeetingInfo] = useState(null);
  const [timerState, setTimerState] = useState(EMPTY_TIMER_STATE);
  const [offAgenda, setOffAgenda] = useState(EMPTY_OFF_AGENDA_STATE);
  const [authToken, setAuthToken] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  // 렌더마다 재생성 방지
  const clientRef = useRef(null);
  const serviceRef = useRef(null);
  const refreshInFlightRef = useRef(null);
  const sttSyncRequestedRef = useRef(false);
  const lastMeetingIdRef = useRef(meetingId);
  const timerOffsetRef = useRef(0);
  const timerEventIdRef = useRef(0);
  const offAgendaEventIdRef = useRef(0);

  // STT 성능 최적화: Set 기반 O(1) 중복 체크 + 배칭
  const sttKeySetRef = useRef(new Set());
  const sttBufferRef = useRef([]);
  const sttFlushTimerRef = useRef(null);

  const flushSttBuffer = useCallback(() => {
    sttFlushTimerRef.current = null;
    if (sttBufferRef.current.length === 0) return;
    const batch = sttBufferRef.current;
    sttBufferRef.current = [];
    setSttItems((prev) => [...prev, ...batch]);
  }, []);

  const applyTimerEvent = useCallback((timerMessage) => {
    const eventType = timerMessage?.eventType ?? null;
    const payload = timerMessage?.payload ?? null;
    const rawDuration = normalizeNumber(payload?.durationSeconds, 0);
    const durationSeconds = Math.max(0, rawDuration);
    const serverNowMs = parseTimerTime(payload?.serverNow);
    const serverStartAtMs = parseTimerTime(payload?.serverStartAt);

    setTimerState((prev) => {
      const effectiveDurationSeconds = durationSeconds || prev.durationSeconds;
      const nextServerNowMs = serverNowMs ?? prev.serverNow;
      const nextServerStartAtMs =
        serverStartAtMs ??
        prev.serverStartAt ??
        (eventType === MEETING_EVENT.TIMER_START
          ? nextServerNowMs ?? Date.now() + timerOffsetRef.current
          : null);
      const payloadActive = payload?.active;
      const active =
        typeof payloadActive === "boolean"
          ? payloadActive
          : eventType === MEETING_EVENT.TIMER_END || eventType === MEETING_EVENT.TIMER_STOP
            ? false
            : eventType === MEETING_EVENT.TIMER_START
              ? true
              : prev.active;

      if (nextServerNowMs !== null) {
        timerOffsetRef.current = nextServerNowMs - Date.now();
      }

      const effectiveServerNowMs =
        nextServerNowMs ?? Date.now() + timerOffsetRef.current;
      const remainingSeconds = active
        ? getRemainingSeconds({
            durationSeconds: effectiveDurationSeconds,
            serverStartAtMs: nextServerStartAtMs,
            serverNowMs: effectiveServerNowMs,
          })
        : 0;

      timerEventIdRef.current += 1;
      return {
        eventType: eventType,
        eventId: timerEventIdRef.current,
        active,
        durationSeconds: effectiveDurationSeconds,
        remainingSeconds,
        serverNow: nextServerNowMs,
        serverStartAt: nextServerStartAtMs,
      };
    });
  }, []);

  const handleAuthError = useCallback(
    async (authError) => {
      setIsConnected(false);
      setAuthReady(false);

      if (authError?.code === "AUTH_005") {
        // 이미 갱신 중이면 그 Promise를 기다림
        if (refreshInFlightRef.current) {
          console.log('[Auth] Token refresh already in progress, waiting...');
          try {
            await refreshInFlightRef.current;
            // 갱신 완료 후 authReady 변경으로 useEffect가 재연결 트리거
            console.log('[Auth] Token refreshed, reconnection will be triggered');
            return;
          } catch {
            // 갱신 실패 - 에러는 이미 처리됨
            return;
          }
        }

        // 새로운 갱신 시작
        console.log('[Auth] Starting token refresh...');
        refreshInFlightRef.current = (async () => {
          try {
            const { accessToken } = await authService.reissue();

            setAuthToken(accessToken);
            clientRef.current?.setAuthToken?.(accessToken);
            setAuthReady(true);

            console.log('[Auth] Token refresh successful');
            return accessToken;
          } catch (e) {
            console.error('[Auth] Token refresh failed:', e);
            setAuthToken(null);
            setAuthReady(false);
            setError(e);
            throw e;
          } finally {
            refreshInFlightRef.current = null;
          }
        })();

        try {
          await refreshInFlightRef.current;
        } catch {
          // 에러는 위에서 이미 처리됨
        }
        return;
      }

      // 다른 인증 에러는 즉시 실패
      setAuthToken(null);
      setAuthReady(false);
      setError(new Error(authError?.message || "Authentication failed"));
    },
    [setError]
  );

  useEffect(() => {
    if (!enabled) {
      setAuthReady(false);
      setAuthToken(null);
      setMeetingInfo(null);
      timerEventIdRef.current = 0;
      timerOffsetRef.current = 0;
      setTimerState(EMPTY_TIMER_STATE);
      offAgendaEventIdRef.current = 0;
      setOffAgenda(EMPTY_OFF_AGENDA_STATE);
      return;
    }

    let cancelled = false;

    const resolveToken = async () => {
      if (authTokenOverride) {
        if (!cancelled) {
          setAuthReady(true);
          setAuthToken(authTokenOverride);
        }
        return;
      }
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
  }, [enabled, setError, authTokenOverride]);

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

  // service setup (meetingId 변경 시 재생성)
  useEffect(() => {
    if (!clientRef.current) return;

    serviceRef.current?.unsubscribe?.();
    serviceRef.current = new MeetingWsService({
      client: clientRef.current,
      meetingId,
      onQueue: setQueueUsers,
      onAgendas: setAgendas,
      onSttLive: (item) => {
        const normalized = normalizeSttItem(item);
        if (!normalized) return;
        const key = buildSttKey(normalized);
        if (sttKeySetRef.current.has(key)) return;
        sttKeySetRef.current.add(key);
        sttBufferRef.current.push(normalized);
        if (!sttFlushTimerRef.current) {
          sttFlushTimerRef.current = setTimeout(flushSttBuffer, 150);
        }
      },
      onSttSync: (items) => {
        // sync 시 버퍼 즉시 플러시
        if (sttFlushTimerRef.current) {
          clearTimeout(sttFlushTimerRef.current);
          sttFlushTimerRef.current = null;
        }
        const buffered = sttBufferRef.current;
        sttBufferRef.current = [];
        setSttItems((prev) => {
          const merged = mergeSttItems([...prev, ...buffered], items);
          sttKeySetRef.current = new Set(merged.map(buildSttKey));
          return merged;
        });
      },
      onTimer: applyTimerEvent,
      onMeetingInfo: (info) => setMeetingInfo(info),
      onOffAgenda: (payload) => {
        offAgendaEventIdRef.current += 1;
        setOffAgenda({
          eventId: offAgendaEventIdRef.current,
          payload: payload ?? null,
          receivedAt: Date.now(),
        });
      },
      onErrorMessage: (err) => setError(err),
      onMeetingEnd,
    });
  }, [meetingId, onMeetingEnd, applyTimerEvent, flushSttBuffer]);

  useEffect(() => {
    if (lastMeetingIdRef.current === meetingId) return;
    lastMeetingIdRef.current = meetingId;
    sttSyncRequestedRef.current = false;
    sttKeySetRef.current.clear();
    sttBufferRef.current = [];
    if (sttFlushTimerRef.current) {
      clearTimeout(sttFlushTimerRef.current);
      sttFlushTimerRef.current = null;
    }
    setSttItems([]);
    setMeetingInfo(null);
    timerEventIdRef.current = 0;
    timerOffsetRef.current = 0;
    setTimerState(EMPTY_TIMER_STATE);
    offAgendaEventIdRef.current = 0;
    setOffAgenda(EMPTY_OFF_AGENDA_STATE);
  }, [meetingId]);

  useEffect(() => {
    const client = clientRef.current;
    const service = serviceRef.current;
    if (!client || !service) return;

    let isCancelled = false;
    let retryCount = 0;
    let retryTimeoutId = null;
    let connectedAt = 0; // 연결 성공 시각

    const MAX_RETRIES = 3;
    const RETRY_DELAY_MS = 1000; // 1초
    const MIN_STABLE_CONNECTION_MS = 3000; // 3초 이상 유지되어야 안정적 연결로 간주

    const attemptConnect = () => {
      if (isCancelled) return;

      client.connect({
        onConnected: () => {
          if (isCancelled) return;
          connectedAt = Date.now();
          setIsConnected(true);
          try {
            service.subscribe();
            if (!sttSyncRequestedRef.current) {
              const sent = service.sttSync?.();
              if (sent !== false) {
                sttSyncRequestedRef.current = true;
              }
            }
          } catch (e) {
            setError(e);
          }
        },
        onDisconnected: () => {
          if (isCancelled) return;
          setIsConnected(false);

          // ✅ 연결이 3초 이내에 끊긴 경우 = 연결 실패 (1002 에러 등)
          // 백엔드 세션 정리 대기 후 재시도
          const connectionDuration = connectedAt ? Date.now() - connectedAt : 0;
          const wasUnstableConnection = connectedAt === 0 || connectionDuration < MIN_STABLE_CONNECTION_MS;

          if (wasUnstableConnection && retryCount < MAX_RETRIES && enabled && authReady) {
            retryCount++;
            console.log(`[useMeetingSocket] Connection unstable (${connectionDuration}ms), retrying... (${retryCount}/${MAX_RETRIES})`);
            retryTimeoutId = setTimeout(attemptConnect, RETRY_DELAY_MS);
          } else if (retryCount >= MAX_RETRIES) {
            // 재시도 후에도 실패하면 리셋 (다음 시도를 위해)
            connectedAt = 0;
            retryCount = 0;
            console.log(`[useMeetingSocket] Max retries reached, giving up`);
          }
        },
      });
    };

    const initConnection = async () => {
      if (!enabled || !authReady) {
        setIsConnected(false);
        await client.disconnect();
        return;
      }

      // 이전 연결 정리 후 새 연결
      await client.disconnect();

      if (isCancelled) return;

      // 재시도 상태 리셋
      retryCount = 0;
      connectedAt = 0;

      attemptConnect();
    };

    // ✅ 페이지 새로고침/종료 시 명시적으로 연결 해제
    // 백엔드에서 이전 세션 정리 전에 새 연결이 들어오는 것을 방지
    const handleBeforeUnload = () => {
      service?.unsubscribe?.();
      // sync disconnect (deactivate는 내부적으로 sync 처리됨)
      if (client?.client?.connected) {
        try {
          client.client.deactivate();
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    initConnection();

    return () => {
      isCancelled = true;
      if (retryTimeoutId) {
        clearTimeout(retryTimeoutId);
      }
      setIsConnected(false);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      service?.unsubscribe?.();
      // cleanup에서는 fire-and-forget (컴포넌트 unmount 지연 방지)
      client.disconnect();
    };
  }, [enabled, meetingId, authReady]);

  useEffect(() => {
    if (!timerState.active || !timerState.durationSeconds) return;
    if (!timerState.serverStartAt) return;

    const tick = () => {
      const serverNowMs = Date.now() + timerOffsetRef.current;
      const remainingSeconds = getRemainingSeconds({
        durationSeconds: timerState.durationSeconds,
        serverStartAtMs: timerState.serverStartAt,
        serverNowMs,
      });
      setTimerState((prev) => {
        if (prev.remainingSeconds === remainingSeconds) return prev;
        // 0초 도달 시 active도 false로 전환 (자동 펼침 등 후속 처리용)
        if (remainingSeconds === 0) {
          return { ...prev, remainingSeconds: 0, active: false };
        }
        return { ...prev, remainingSeconds };
      });
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [timerState.active, timerState.durationSeconds, timerState.serverStartAt]);

  const enqueue = useCallback(() => {
    if (!enabled) return;
    serviceRef.current?.enqueue?.();
  }, [enabled]);

  const getQueue = useCallback(() => {
    if (!enabled) return;
    serviceRef.current?.getQueue?.();
  }, [enabled]);

  const dequeue = useCallback(() => {
    if (!enabled) return;
    serviceRef.current?.dequeue?.();
  }, [enabled]);

  const agendaSync = useCallback(() => {
    if (!enabled) return;
    serviceRef.current?.agendaSync?.();
  }, [enabled]);

  const agendaAdd = useCallback((payload) => {
    if (!enabled) return;
    serviceRef.current?.agendaAdd?.(payload);
  }, [enabled]);

  const agendaUpdate = useCallback((payload) => {
    if (!enabled) return;
    serviceRef.current?.agendaUpdate?.(payload);
  }, [enabled]);

  const agendaRemove = useCallback((payload) => {
    if (!enabled) return;
    serviceRef.current?.agendaRemove?.(payload);
  }, [enabled]);

  const agendaCheck = useCallback((payload) => {
    if (!enabled) return;
    serviceRef.current?.agendaCheck?.(payload);
  }, [enabled]);

  const agendaReorder = useCallback((reorderedAgendas) => {
    if (!enabled) return;
    // server reorder endpoint 필요 시 구현
    // serviceRef.current?.agendaReorder?.(reorderedAgendas);
  }, [enabled]);

  const sttSync = useCallback(() => {
    if (!enabled) return;
    return serviceRef.current?.sttSync?.();
  }, [enabled]);

  const meetingInfoSync = useCallback(() => {
    if (!enabled) return false;
    return serviceRef.current?.meetingInfoSync?.();
  }, [enabled]);

  const timerStart = useCallback(
    (durationSeconds) => {
      if (!enabled) return false;
      return serviceRef.current?.timerStart?.(durationSeconds);
    },
    [enabled],
  );

  const timerSync = useCallback(() => {
    if (!enabled) return false;
    return serviceRef.current?.timerSync?.();
  }, [enabled]);

  const timerStop = useCallback(() => {
    if (!enabled) return false;
    return serviceRef.current?.timerStop?.();
  }, [enabled]);

  const endMeeting = useCallback(() => {
    if (!enabled) return;
    return serviceRef.current?.endMeeting?.();
  }, [enabled]);

  const effectiveConnected = enabled ? isConnected : false;
  const effectiveError = enabled ? error : null;
  const effectiveQueueUsers = enabled ? queueUsers : [];
  const effectiveAgendas = enabled ? agendas : [];
  const effectiveSttItems = enabled ? sttItems : [];
  const effectiveMeetingInfo = enabled ? meetingInfo : null;
  const effectiveTimerState = enabled ? timerState : EMPTY_TIMER_STATE;
  const effectiveOffAgenda = enabled ? offAgenda : EMPTY_OFF_AGENDA_STATE;

  return {
    isConnected: effectiveConnected,
    error: effectiveError,
    queueUsers: effectiveQueueUsers,
    agendas: effectiveAgendas,
    sttItems: effectiveSttItems,
    meetingInfo: effectiveMeetingInfo,
    timer: effectiveTimerState,
    offAgenda: effectiveOffAgenda,
    enqueue,
    getQueue,
    dequeue,
    agendaSync,
    agendaAdd,
    agendaUpdate,
    agendaRemove,
    agendaCheck,
    agendaReorder,
    sttSync,
    meetingInfoSync,
    timerStart,
    timerSync,
    timerStop,
    endMeeting,
  };
};
