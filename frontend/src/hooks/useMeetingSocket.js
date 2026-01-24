// src/hooks/useMeetingSocket.js
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MeetingWsService, MEETING_EVENT } from "../services/meetingWsService";

export function useMeetingSocket({
  wsBaseUrl,
  joinCode,
  meetingId,
  appBase = "/app/meeting/",
  topicBase = "/topic/meetings?joinCode=",
  connectPath = "/ws-connect",
}) {
  const serviceRef = useRef(null);

  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);

  const [queueUsers, setQueueUsers] = useState([]);
  const [agendas, setAgendas] = useState([]);

  const canInit = Boolean(wsBaseUrl && joinCode && meetingId);

  const service = useMemo(() => {
    if (!canInit) return null;
    return new MeetingWsService({
      wsBaseUrl,
      joinCode,
      meetingId,
      connectPath,
      topicBase,
      appBase,
      debug: false,
    });
  }, [
    appBase,
    canInit,
    connectPath,
    joinCode,
    meetingId,
    topicBase,
    wsBaseUrl,
  ]);

  const isConnecting = Boolean(service) && !isConnected && !error;

  const handleEvent = useCallback((data) => {
    const { eventType, payload } = data || {};

    switch (eventType) {
      case MEETING_EVENT.ENQUEUE:
      case MEETING_EVENT.GET_QUEUE:
      case MEETING_EVENT.DEQUEUE: {
        setQueueUsers(payload?.users ?? []);
        break;
      }

      case MEETING_EVENT.AGENDA_SYNC: {
        setAgendas(payload?.agendas ?? []);
        break;
      }

      case MEETING_EVENT.AGENDA_ADD:
      case MEETING_EVENT.AGENDA_UPDATE:
      case MEETING_EVENT.AGENDA_REMOVE:
      case MEETING_EVENT.AGENDA_CHECK: {
        if (payload?.agendas) setAgendas(payload.agendas);
        break;
      }

      default:
        break;
    }
  }, []);

  useEffect(() => {
    if (!service) return;

    serviceRef.current = service;

    service.connect({
      onConnect: () => {
        setIsConnected(true);
        setError(null);

        try {
          service.subscribeMeetingChannel(handleEvent);
        } catch (e) {
          setError(e?.message ?? "구독 실패");
        }
      },
      onDisconnect: () => {
        setIsConnected(false);
      },
      onStompError: (frame) => {
        setError(frame?.headers?.message ?? "STOMP 오류");
      },
      onWebSocketError: () => {
        setError("WebSocket 오류");
      },
    });

    return () => {
      service.disconnect();
      serviceRef.current = null;
    };
  }, [handleEvent, service]);

  // actions
  const enqueue = useCallback(() => serviceRef.current?.enqueue(), []);
  const getQueue = useCallback(() => serviceRef.current?.getQueue(), []);
  const dequeue = useCallback(() => serviceRef.current?.dequeue(), []);

  const agendaSync = useCallback(() => serviceRef.current?.agendaSync(), []);
  const agendaAdd = useCallback((p) => serviceRef.current?.agendaAdd(p), []);
  const agendaUpdate = useCallback(
    (p) => serviceRef.current?.agendaUpdate(p),
    [],
  );
  const agendaRemove = useCallback(
    (p) => serviceRef.current?.agendaRemove(p),
    [],
  );
  const agendaCheck = useCallback(
    (p) => serviceRef.current?.agendaCheck(p),
    [],
  );

  return {
    isConnecting,
    isConnected,
    error,
    queueUsers,
    agendas,
    enqueue,
    getQueue,
    dequeue,
    agendaSync,
    agendaAdd,
    agendaUpdate,
    agendaRemove,
    agendaCheck,
  };
}
