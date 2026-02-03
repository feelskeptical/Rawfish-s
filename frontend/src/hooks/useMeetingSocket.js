/* eslint-disable react-hooks/set-state-in-effect */
// useMeetingSocket.js
import { useCallback, useEffect, useRef, useState } from "react";
import { MeetingWsClient } from "../services/meetingWsClient";
import MeetingWsService from "../services/meetingWsService";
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

const appendSttItem = (prev, incoming) => {
  const item = normalizeSttItem(incoming);
  if (!item) return prev;
  const key = buildSttKey(item);
  for (const existing of prev) {
    if (buildSttKey(existing) === key) return prev;
  }
  return [...prev, item];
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
  const [authToken, setAuthToken] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  // 렌더마다 재생성 방지
  const clientRef = useRef(null);
  const serviceRef = useRef(null);
  const refreshInFlightRef = useRef(null);
  const sttSyncRequestedRef = useRef(false);
  const lastMeetingIdRef = useRef(meetingId);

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
    [setError]
  );

  useEffect(() => {
    if (!enabled) {
      setAuthReady(false);
      setAuthToken(null);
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
      onSttLive: (item) => setSttItems((prev) => appendSttItem(prev, item)),
      onSttSync: (items) => setSttItems((prev) => mergeSttItems(prev, items)),
      onErrorMessage: (err) => setError(err),
      onMeetingEnd,
    });
  }, [meetingId, onMeetingEnd]);

  useEffect(() => {
    if (lastMeetingIdRef.current === meetingId) return;
    lastMeetingIdRef.current = meetingId;
    sttSyncRequestedRef.current = false;
    setSttItems([]);
  }, [meetingId]);

  useEffect(() => {
    const client = clientRef.current;
    const service = serviceRef.current;
    if (!client || !service) return;

    if (!enabled || !authReady) {
      setIsConnected(false);
      void client.disconnect();
      return;
    }

    client.connect({
      onConnected: () => {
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
      onDisconnected: () => setIsConnected(false),
    });

    return () => {
      setIsConnected(false);
      service?.unsubscribe?.();
      void client.disconnect();
    };
  }, [enabled, meetingId, authReady]);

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

  const endMeeting = useCallback(() => {
    if (!enabled) return;
    return serviceRef.current?.endMeeting?.();
  }, [enabled]);

  const effectiveConnected = enabled ? isConnected : false;
  const effectiveError = enabled ? error : null;
  const effectiveQueueUsers = enabled ? queueUsers : [];
  const effectiveAgendas = enabled ? agendas : [];
  const effectiveSttItems = enabled ? sttItems : [];

  return {
    isConnected: effectiveConnected,
    error: effectiveError,
    queueUsers: effectiveQueueUsers,
    agendas: effectiveAgendas,
    sttItems: effectiveSttItems,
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
    endMeeting,
  };
};
