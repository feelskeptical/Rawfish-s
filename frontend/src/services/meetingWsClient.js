// src/services/MeetingWsClient.js
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";

class MeetingWsClient {
  constructor({ wsBaseUrl, meetingId, onMessage, onConnected, onError }) {
    this.wsBaseUrl = wsBaseUrl;
    this.meetingId = meetingId;
    this.onMessage = onMessage;
    this.onConnected = onConnected;
    this.onError = onError;

    this.client = null;
    this.subscription = null;
  }

  handleError(error, context) {
    const err =
      error instanceof Error
        ? error
        : new Error(String(error ?? "Unknown error"));

    // context를 붙여서 디버깅 용이하게
    err.name = "MeetingWsError";
    err.context = context;

    console.error("[MeetingWsClient]", context, err);

    this.onError?.(err);
  }

  connect() {
    try {
      if (this.client?.active) return;

      const socketUrl = `${this.wsBaseUrl}/ws-connect`;

      this.client = new Client({
        webSocketFactory: () => new SockJS(socketUrl),
        reconnectDelay: 3000,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,

        onConnect: () => {
          try {
            const topic = `/topic/meetings/${this.meetingId}`;

            this.subscription = this.client.subscribe(topic, (message) => {
              try {
                // message.body 가 비어있는 케이스 방어
                if (!message?.body) return;

                const data = JSON.parse(message.body);
                this.onMessage?.(data);
              } catch (e) {
                this.handleError(e, {
                  step: "onMessage:JSON.parse",
                  rawBody: message?.body,
                });
              }
            });

            this.onConnected?.();
          } catch (e) {
            this.handleError(e, { step: "onConnect:subscribe" });
          }
        },

        onStompError: (frame) => {
          this.handleError(frame?.body || "STOMP error", {
            step: "onStompError",
            frame,
          });
        },

        onWebSocketError: (e) => {
          this.handleError(e, { step: "onWebSocketError" });
        },

        onDisconnect: () => {
          // 필요하면 상태 처리
        },
      });

      this.client.activate();
    } catch (e) {
      this.handleError(e, { step: "connect:activate" });
    }
  }

  disconnect() {
    try {
      try {
        this.subscription?.unsubscribe();
      } catch (e) {
        this.handleError(e, { step: "disconnect:unsubscribe" });
      }

      this.subscription = null;

      if (this.client?.active) {
        // deactivate 는 Promise지만 여기서는 fire-and-forget 형태로 둠
        this.client.deactivate();
      }

      this.client = null;
    } catch (e) {
      this.handleError(e, { step: "disconnect:deactivate" });
    }
  }

  sendEvent(eventType, payload = null) {
    try {
      if (!this.client?.connected) {
        this.handleError("STOMP not connected", {
          step: "sendEvent:guard",
          eventType,
        });
        return;
      }

      const destination = `/app/meetings/${this.meetingId}`;
      const body = JSON.stringify({ eventType, payload });

      this.client.publish({ destination, body });
    } catch (e) {
      this.handleError(e, { step: "sendEvent:publish", eventType, payload });
    }
  }
}

export default MeetingWsClient;
