// meetingWsClient.js
import SockJS from "sockjs-client/dist/sockjs";
import { Client } from "@stomp/stompjs";

const normalizeSockJsUrl = (baseUrl, path) => {
  const trimmedBase = String(baseUrl || "").replace(/\/$/, "");
  // ws:// -> http:// , wss:// -> https://
  const httpBase = trimmedBase.replace(/^ws(s?):\/\//, "http$1://");

  if (httpBase.endsWith(path)) return httpBase;
  return `${httpBase}${path.startsWith("/") ? "" : "/"}${path}`;
};

class MeetingWsError extends Error {
  constructor(message, meta) {
    super(message);
    this.name = "MeetingWsError";
    this.meta = meta;
  }
}

export class MeetingWsClient {
  constructor({
    wsBaseUrl,
    onError,
    authToken,
    onAuthError,
    reconnectDelay = 3000,
    fatalCloseCodes = [1002],
  }) {
    this.wsBaseUrl = wsBaseUrl;
    this.onError = onError;
    this.authToken = authToken;
    this.onAuthError = onAuthError;
    this.reconnectDelay = reconnectDelay;
    this.fatalCloseCodes = new Set(fatalCloseCodes);

    this.client = null;
    this.isConnected = false;
    this.isActivating = false;
    this._authFailed = false;

    // topic -> subscription
    this.subscriptions = new Map();

    // 에러 스팸 방지용
    this._lastErrorAt = 0;
    this._lastErrorKey = "";
    this._ERROR_THROTTLE_MS = 1500;

    // Race condition 방지용
    this._disconnecting = false;
    this._disconnectPromise = null;
    this._connectAborted = false;
  }

  _emitError(err, meta) {
    const message = err instanceof Error ? err.message : String(err);
    const key = `${meta?.step || "unknown"}:${message}`;
    const now = Date.now();

    // 같은 에러가 너무 자주 나오면 로그/콜백 스팸 방지
    if (
      this._lastErrorKey === key &&
      now - this._lastErrorAt < this._ERROR_THROTTLE_MS
    ) {
      return;
    }

    this._lastErrorKey = key;
    this._lastErrorAt = now;

    const wrapped =
      err instanceof MeetingWsError ? err : new MeetingWsError(message, meta);

    console.error("[MeetingWsClient]", {
      message: wrapped.message,
      meta: wrapped.meta,
      raw: err,
    });
    this.onError?.(wrapped);
  }

  setAuthToken(token) {
    this.authToken = token;
    this._authFailed = false;
    if (this.client) {
      const nextHeaders = { ...(this.client.connectHeaders || {}) };
      if (token) {
        nextHeaders.Authorization = `Bearer ${token}`;
      } else {
        delete nextHeaders.Authorization;
      }
      this.client.connectHeaders = nextHeaders;
    }
  }

  async connect({ onConnected, onDisconnected }) {
    // ✅ 이전 disconnect가 진행 중이면 완료될 때까지 대기
    if (this._disconnecting && this._disconnectPromise) {
      try {
        await this._disconnectPromise;
      } catch {
        // ignore
      }
    }

    // ✅ 연결이 중단되었으면 종료
    if (this._connectAborted) {
      this._connectAborted = false;
      return;
    }

    // ✅ wsBaseUrl 자체가 없으면 연결 시도 금지
    if (!this.wsBaseUrl) {
      this._emitError(new Error("wsBaseUrl is empty"), {
        step: "connect:guard",
      });
      return;
    }
    if (this._authFailed) {
      this._emitError(new Error("auth previously failed"), {
        step: "connect:guard",
      });
      return;
    }
    if (!this.authToken) {
      this._emitError(new Error("auth token is empty"), {
        step: "connect:guard",
      });
      return;
    }

    // ✅ 중복 connect 방지
    if (this.isConnected) return;
    if (this.isActivating) return;
    if (this.client?.active) return;

    const sockjsUrl = normalizeSockJsUrl(this.wsBaseUrl, "/ws-connect");
    this.isActivating = true;

    // ✅ 이전 client가 남아있으면 정리(실패해도 다음 진행 가능)
    try {
      if (this.client) {
        // deactivate는 비동기지만, 여기선 "남아있는 reconnect 루프를 끊는다"가 목적
        await this.client.deactivate();
      }
    } catch (e) {
      this._emitError(e, { step: "connect:cleanupPrevious", sockjsUrl });
    } finally {
      this.client = null;
      this.subscriptions.clear();
      this.isConnected = false;
    }

    const client = new Client({
      // SockJS는 http/https URL만
      webSocketFactory: () => {
        try {
          return new SockJS(sockjsUrl);
        } catch (e) {
          this._emitError(e, { step: "connect:webSocketFactory", sockjsUrl });
          // stompjs가 기대하는 WebSocket-like를 못 만들면 connect 자체가 실패하므로 throw
          throw e;
        }
      },
      connectHeaders: {
        Authorization: `Bearer ${this.authToken}`,
      },

      reconnectDelay: this.reconnectDelay,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,

      onConnect: () => {
        this.isConnected = true;
        this.isActivating = false;
        onConnected?.();
      },

      // ✅ onDisconnect는 "정상 DISCONNECT" 케이스에 가깝고,
      // ✅ 실제 네트워크 끊김은 onWebSocketClose가 더 확실함
      onDisconnect: () => {
        this.isConnected = false;
        this.isActivating = false;
        onDisconnected?.();
      },

      onWebSocketClose: (evt) => {
        this.isConnected = false;
        this.isActivating = false;
        this.subscriptions.clear();
        onDisconnected?.();

        // evt.code / evt.reason가 있는 경우가 많음
        // 정상 close(1000)면 굳이 에러로 올릴 필요는 없음
        const code = evt?.code;
        if (code && code !== 1000) {
          this._emitError(
            new Error(
              `WebSocket closed (code=${code}, reason=${evt?.reason || ""})`,
            ),
            {
              step: "connect:onWebSocketClose",
              sockjsUrl,
              code,
              reason: evt?.reason,
            },
          );
        }

        // Protocol/policy errors -> stop auto-reconnect to avoid endless loops
        if (code && this.fatalCloseCodes.has(code)) {
          try {
            if (this.client) {
              this.client.reconnectDelay = 0;
              this.client.deactivate();
            }
          } catch (e) {
            this._emitError(e, {
              step: "connect:disableReconnect",
              sockjsUrl,
              code,
              reason: evt?.reason,
            });
          }
        }
      },

      onStompError: (frame) => {
        this.isConnected = false;
        this.isActivating = false;

        const msg = frame?.headers?.message || "STOMP error";
        const body = frame?.body;
        let authError = null;
        try {
          const parsed = body ? JSON.parse(body) : null;
          const code = parsed?.code;
          const message = parsed?.message || msg;
          if (code && String(code).startsWith("AUTH_")) {
            authError = { code, message };
          }
        } catch {
          // ignore parse errors
        }
        if (!authError && msg.includes("인증")) {
          authError = { code: "AUTH_UNKNOWN", message: msg };
        }

        if (authError) {
          this._authFailed = true;
          this.onAuthError?.(authError);
          try {
            this.client?.deactivate();
          } catch (e) {
            this._emitError(e, { step: "connect:onStompError:deactivate" });
          }
          return;
        }

        this._emitError(new Error(msg), {
          step: "connect:onStompError",
          sockjsUrl,
          headers: frame?.headers,
          body: frame?.body,
        });
      },

      onWebSocketError: (e) => {
        this.isConnected = false;
        this.isActivating = false;

        this._emitError(e instanceof Error ? e : new Error("WebSocket error"), {
          step: "connect:onWebSocketError",
          sockjsUrl,
        });
      },
    });

    this.client = client;

    try {
      this.client.activate();
    } catch (e) {
      // activate 자체에서 예외가 나면 상태를 확실히 원복
      this.isConnected = false;
      this.isActivating = false;
      this.client = null;
      this._emitError(e, { step: "connect:activate", sockjsUrl });
    }
  }

  async disconnect() {
    // ✅ 이미 disconnect 중이면 기존 Promise 반환
    if (this._disconnecting) {
      return this._disconnectPromise;
    }

    const client = this.client;
    if (!client) return Promise.resolve();

    this._disconnecting = true;
    // ✅ 진행 중인 connect가 있을 때만 abort 플래그 설정
    // (isActivating일 때만 abort, 그렇지 않으면 다음 connect 차단하지 않음)
    if (this.isActivating) {
      this._connectAborted = true;
    }

    this._disconnectPromise = (async () => {
      // ✅ 먼저 상태를 내려두고
      this.client = null;
      this.isConnected = false;
      this.isActivating = false;

      // ✅ 구독 정리 (unsubscribe 실패해도 계속 진행)
      try {
        for (const [, sub] of this.subscriptions.entries()) {
          try {
            sub?.unsubscribe?.();
          } catch (e) {
            this._emitError(e, { step: "disconnect:unsubscribe" });
          }
        }
      } finally {
        this.subscriptions.clear();
      }

      // ✅ deactivate는 반드시 await (재연결 루프 확실히 끊기)
      try {
        await client.deactivate();
      } catch (e) {
        this._emitError(e, { step: "disconnect:deactivate" });
      }

      this._disconnecting = false;
      this._disconnectPromise = null;
    })();

    return this._disconnectPromise;
  }

  subscribe(topic, callback) {
    // ✅ connected 여부는 stompjs의 client.connected가 더 정확
    if (!this.client || !this.client.connected) {
      this._emitError(new Error("STOMP not connected"), {
        step: "subscribe:guard",
        topic,
      });
      return null;
    }

    // ✅ 같은 topic 중복 구독 방지
    const existing = this.subscriptions.get(topic);
    if (existing) {
      try {
        existing.unsubscribe();
      } catch (e) {
        this._emitError(e, { step: "subscribe:existingUnsubscribe", topic });
      } finally {
        this.subscriptions.delete(topic);
      }
    }

    try {
      const sub = this.client.subscribe(topic, (msg) => {
        try {
          callback(JSON.parse(msg.body));
        } catch (e) {
          this._emitError(e, {
            step: "subscribe:parse",
            topic,
            body: msg.body,
          });
        }
      });

      this.subscriptions.set(topic, sub);
      return sub;
    } catch (e) {
      this._emitError(e, { step: "subscribe:subscribe", topic });
      return null;
    }
  }

  send(destination, bodyObj) {
    if (!this.client || !this.client.connected) {
      // 화면 죽지 않게 조용히 실패 + onError 알림만
      this._emitError(new Error("STOMP not connected"), {
        step: "send:guard",
        destination,
        eventType: bodyObj?.eventType,
      });
      return false;
    }

    try {
      this.client.publish({
        destination,
        body: JSON.stringify(bodyObj),
      });
      return true;
    } catch (e) {
      this._emitError(e, {
        step: "send:publish",
        destination,
        eventType: bodyObj?.eventType,
      });
      return false;
    }
  }
}
