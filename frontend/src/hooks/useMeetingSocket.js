// src/hooks/useMeetingSocket.js (핵심 부분만)
import { useCallback, useEffect, useMemo, useState } from "react";
import MeetingWsService, { MEETING_EVENT } from "../services/MeetingWsService";

export function useMeetingSocket({ wsBaseUrl, meetingId }) {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);

  const [queueUsers, setQueueUsers] = useState([]);
  const [agendas, setAgendas] = useState([]);

  const service = useMemo(() => {
    return new MeetingWsService({
      wsBaseUrl,
      meetingId,
      onConnected: () => setIsConnected(true),
      onError: (e) => setError(e),
      onMessage: (msg) => {
        // 1) payload 기반 라우팅(안전)
        if (msg?.payload?.users) {
          setQueueUsers(msg.payload.users);
          return;
        }
        if (msg?.payload?.agendas) {
          setAgendas(msg.payload.agendas);
          return;
        }

        // 2) 혹시 eventType 기반 처리도 필요하면 여기서 추가
      },
    });
  }, [wsBaseUrl, meetingId]);

  useEffect(() => {
    service.connect();
    return () => service.disconnect();
  }, [service]);

  // 초기 동기화
  useEffect(() => {
    if (!isConnected) return;
    service.syncQueue();
    service.syncAgenda();
  }, [isConnected, service]);

  const enqueue = useCallback(() => service.enqueue(), [service]);
  const dequeue = useCallback(() => service.dequeue(), [service]);
  const syncQueue = useCallback(() => service.syncQueue(), [service]);

  const syncAgenda = useCallback(() => service.syncAgenda(), [service]);
  const addAgenda = useCallback(
    (payload) => service.addAgenda(payload),
    [service],
  );
  const updateAgenda = useCallback(
    (payload) => service.updateAgenda(payload),
    [service],
  );
  const removeAgenda = useCallback(
    (payload) => service.removeAgenda(payload),
    [service],
  );
  const checkAgenda = useCallback(
    (payload) => service.checkAgenda(payload),
    [service],
  );

  const leaveMeeting = useCallback(() => service.leaveMeeting(), [service]);

  return {
    isConnected,
    error,
    queueUsers,
    agendas,
    enqueue,
    dequeue,
    syncQueue,
    syncAgenda,
    addAgenda,
    updateAgenda,
    removeAgenda,
    checkAgenda,
    leaveMeeting,
  };
}
