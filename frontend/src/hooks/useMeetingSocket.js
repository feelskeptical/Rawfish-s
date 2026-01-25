// useMeetingSocket.js (핵심만 예시)
import { useCallback, useEffect, useMemo, useState } from "react";
import { MeetingWsClient } from "../services/meetingWsClient";
import MeetingWsService from "../services/meetingWsService";

export const useMeetingSocket = ({ wsBaseUrl, meetingId }) => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);
  const [queueUsers, setQueueUsers] = useState([]);
  const [agendas, setAgendas] = useState([]);

  const client = useMemo(
    () =>
      new MeetingWsClient({
        wsBaseUrl,
        onError: (e) => setError(e),
      }),
    [wsBaseUrl],
  );

  const service = useMemo(
    () =>
      new MeetingWsService({
        client,
        meetingId,
        onQueue: setQueueUsers,
        onAgendas: setAgendas,
      }),
    [client, meetingId],
  );

  useEffect(() => {
    client.connect({
      onConnected: () => {
        setIsConnected(true);
        service.subscribe(); // topic 구독
      },
      onDisconnected: () => setIsConnected(false),
    });

    return () => client.disconnect();
  }, [client, service]);

  // ✅ 아래 함수들은 항상 존재해야 함
  const enqueue = useCallback(() => service.enqueue(), [service]);
  const getQueue = useCallback(() => service.getQueue(), [service]);

  const agendaSync = useCallback(() => service.agendaSync(), [service]);
  const agendaAdd = useCallback(
    (payload) => service.agendaAdd(payload),
    [service],
  );
  const agendaUpdate = useCallback(
    (payload) => service.agendaUpdate(payload),
    [service],
  );
  const agendaRemove = useCallback(
    (payload) => service.agendaRemove(payload),
    [service],
  );
  const agendaCheck = useCallback(
    (payload) => service.agendaCheck(payload),
    [service],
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
