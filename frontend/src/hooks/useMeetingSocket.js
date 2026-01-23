/* eslint-disable no-unused-vars */
// src/hooks/useMeetingSocket.js
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";

/**
 * @typedef {{ name: string; order: number; enqueuedAt: string }} QueueUser
 * @typedef {{ eventType: string; payload: any }} MeetingEvent
 */

export function useMeetingSocket({
  joinCode,
  nickname,
  // 예: "http://localhost:8080" or "https://api.my.com"
  serverBaseUrl,
  // 백엔드가 SockJS를 쓰면 true로
  useSockJS = true,
  // 디버그 로그 보고 싶으면 true
  debug = false,
}) {
  const clientRef = useRef(/** @type {Client|null} */ (null));
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);

  const [queueUsers, setQueueUsers] = useState(/** @type {QueueUser[]} */ ([]));

  const topicUrl = useMemo(() => {
    if (!joinCode) return null;
    // 명세: /topic/meetings?joinCode=
    return `/topic/meetings?joinCode=${encodeURIComponent(joinCode)}`;
  }, [joinCode]);

  const connectUrl = useMemo(() => {
    // 명세: /ws-connect
    if (!serverBaseUrl) return null;
    return `${serverBaseUrl}/ws-connect`;
  }, [serverBaseUrl]);

  const log = useCallback(
    (...args) => {
      if (debug) console.log("[MeetingSocket]", ...args);
    },
    [debug],
  );

  const handleMessage = useCallback(
    /** @param {string} body */
    (body) => {
      let data;
      try {
        data = JSON.parse(body);
      } catch (e) {
        log("Invalid JSON message:", body);
        return;
      }

      /** @type {MeetingEvent} */
      const { eventType, payload } = data || {};
      if (!eventType) return;

      // ✅ 지금 명세는 응답이 항상 users 배열을 내려주는 형태
      // (ENQUEUE/GET_QUEUE/DEQUEUE 모두 동일)
      if (payload?.users && Array.isArray(payload.users)) {
        setQueueUsers(payload.users);
      }

      // 확장 포인트:
      // 타이머 / 아젠다 / 체크리스트 이벤트 들어오면 여기서 분기 처리하면 됨.
      // 예: if (eventType === "TIMER_START") { ... }
    },
    [log],
  );

  const disconnect = useCallback(() => {
    const client = clientRef.current;
    if (!client) return;

    try {
      client.deactivate(); // stompjs 표준 종료
    } catch (_) {
      // noop
    } finally {
      clientRef.current = null;
      setIsConnected(false);
    }
  }, []);

  const connect = useCallback(() => {
    if (!connectUrl || !topicUrl) return;
    if (clientRef.current?.active) return;

    setError(null);

    const client = new Client({
      // SockJS 쓰면 webSocketFactory로 생성해야 함
      ...(useSockJS
        ? {
            webSocketFactory: () => new SockJS(connectUrl),
          }
        : {
            brokerURL: connectUrl.startsWith("http")
              ? connectUrl.replace(/^http/, "ws")
              : connectUrl,
          }),

      reconnectDelay: 3000, // 자동 재연결
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,

      debug: (str) => {
        if (debug) console.log(str);
      },

      onConnect: () => {
        setIsConnected(true);
        log("connected");

        // ✅ 구독
        client.subscribe(topicUrl, (message) => {
          handleMessage(message.body);
        });

        // 연결되면 기본으로 큐 가져오고 싶으면:
        // sendEvent("GET_QUEUE", null);
      },

      onStompError: (frame) => {
        setError(frame?.headers?.message || "STOMP error");
        log("stomp error:", frame);
      },

      onWebSocketError: (evt) => {
        setError("WebSocket connection error");
        log("ws error:", evt);
      },

      onDisconnect: () => {
        setIsConnected(false);
        log("disconnected");
      },
    });

    clientRef.current = client;
    client.activate();
  }, [connectUrl, topicUrl, useSockJS, debug, handleMessage, log]);

  const sendEvent = useCallback(
    /**
     * @param {string} eventType
     * @param {any} payload
     */
    (eventType, payload) => {
      const client = clientRef.current;
      if (!client || !client.connected) {
        throw new Error("STOMP is not connected");
      }

      // 명세: SEND /app/meetings
      client.publish({
        destination: "/app/meetings",
        body: JSON.stringify({
          eventType,
          payload,
          // 서버가 nickname을 필요로 할 수도 있어서 같이 넣어두는 걸 추천
          // (명세엔 없지만 확장에 유리)
          sender: nickname,
        }),
      });
    },
    [nickname],
  );

  // 손들기/조회/손내리기 API를 래핑해두면 사용이 편함
  const enqueue = useCallback(() => sendEvent("ENQUEUE", null), [sendEvent]);
  const getQueue = useCallback(() => sendEvent("GET_QUEUE", null), [sendEvent]);
  const dequeue = useCallback(() => sendEvent("DEQUEUE", null), [sendEvent]);

  // mount/unmount 자동 연결 (joinCode 있을 때)
  useEffect(() => {
    if (!joinCode || !serverBaseUrl) return;

    connect();
    return () => disconnect();
  }, [joinCode, serverBaseUrl, connect, disconnect]);

  return {
    isConnected,
    error,
    queueUsers,

    connect,
    disconnect,

    sendEvent,
    enqueue,
    getQueue,
    dequeue,
  };
}
