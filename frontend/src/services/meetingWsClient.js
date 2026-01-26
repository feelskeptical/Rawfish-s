// meetingWsClient.js
import SockJS from "sockjs-client/dist/sockjs";
import { Client } from "@stomp/stompjs";

const normalizeSockJsUrl = (baseUrl, path) => {
  const trimmedBase = String(baseUrl || "").replace(/\/$/, "");
  // ws:// -> http:// , wss:// -> https://
  const httpBase = trimmedBase.replace(/^ws(s?):\/\//, "http$1://");

  // baseUrl에 이미 path가 붙어있을 수도 있으니 중복 방지
  if (httpBase.endsWith(path)) return httpBase;
  return `${httpBase}${path.startsWith("/") ? "" : "/"}${path}`;
};

export class MeetingWsClient {
  constructor({ wsBaseUrl, onError }) {
    this.wsBaseUrl = wsBaseUrl;
    this.onError = onError;
    this.client = null;
    this.isConnected = false;
  }

  connect({ onConnected, onDisconnected }) {
    const sockjsUrl = normalizeSockJsUrl(this.wsBaseUrl, "/ws-connect");

    this.client = new Client({
      // ✅ SockJS를 쓸 때는 brokerURL 쓰지 말고 webSocketFactory만 사용
      webSocketFactory: () => new SockJS(sockjsUrl),

      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,

      onConnect: () => {
        this.isConnected = true;
        onConnected?.();
      },

      onDisconnect: () => {
        this.isConnected = false;
        onDisconnected?.();
      },

      onStompError: (frame) => {
        this.isConnected = false;
        this.handleError(new Error(frame?.headers?.message || "STOMP error"));
      },

      onWebSocketError: (e) => {
        this.isConnected = false;
        this.handleError(e instanceof Error ? e : new Error("WebSocket error"));
      },
    });

    this.client.activate();
  }

  disconnect() {
    if (!this.client) return;
    this.client.deactivate();
    this.isConnected = false;
  }

  subscribe(topic, callback) {
    if (!this.client || !this.isConnected) return null;
    return this.client.subscribe(topic, (msg) => {
      try {
        callback(JSON.parse(msg.body));
      } catch (e) {
        this.handleError(e);
      }
    });
  }

  send(destination, bodyObj) {
    // ✅ 여기서 throw 하지 말고 “조용히 실패” 처리해야 화면이 안 죽어요
    if (!this.client || !this.isConnected) {
      this.handleError(new Error("STOMP not connected"));
      return false;
    }

    try {
      this.client.publish({
        destination,
        body: JSON.stringify(bodyObj),
      });
      return true;
    } catch (e) {
      this.handleError(e);
      return false;
    }
  }

  handleError(err) {
    console.error("[MeetingWsClient]", err);
    this.onError?.(err);
  }
}
