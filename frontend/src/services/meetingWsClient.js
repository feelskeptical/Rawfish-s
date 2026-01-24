// src/services/meetingWsClient.js
import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";

/**
 * MeetingWsClient
 * - React와 무관한 순수 통신 레이어
 * - connect / disconnect / subscribe / publish 만 제공
 */
export class MeetingWsClient {
  /**
   * @param {object} opts
   * @param {string} opts.wsBaseUrl   ex) "http://localhost:8080"
   * @param {string} opts.connectPath ex) "/ws-connect"
   * @param {number} opts.reconnectDelay ms
   * @param {(info: { context: string, error: any }) => void} opts.onError
   */
  constructor({
    wsBaseUrl,
    connectPath = "/ws-connect",
    reconnectDelay = 3000,
    heartbeatIncoming = 10000,
    heartbeatOutgoing = 10000,
    debug = false,
    onError,
  }) {
    this.wsBaseUrl = wsBaseUrl;
    this.connectPath = connectPath;

    this.reconnectDelay = reconnectDelay;
    this.heartbeatIncoming = heartbeatIncoming;
    this.heartbeatOutgoing = heartbeatOutgoing;

    this.debug = debug;
    this.onError = onError;

    this.client = null;
    this.connected = false;
    this.subscriptions = new Map(); // key -> StompSubscription
  }

  get isConnected() {
    return this.connected;
  }

  _reportError(context, error) {
    if (this.debug) {
      // eslint-disable-next-line no-console
      console.error(`[MeetingWsClient] ${context}`, error);
    }
    try {
      this.onError?.({ context, error });
    } catch (callbackError) {
      if (this.debug) {
        // eslint-disable-next-line no-console
        console.error(
          "[MeetingWsClient] onError callback failed",
          callbackError,
        );
      }
    }
  }

  /**
   * connect
   * @param {object} handlers
   * @param {function} handlers.onConnect
   * @param {function} handlers.onDisconnect
   * @param {function} handlers.onStompError
   * @param {function} handlers.onWebSocketError
   * @param {function} handlers.onError
   */
  connect({
    onConnect,
    onDisconnect,
    onStompError,
    onWebSocketError,
    onError,
  } = {}) {
    if (this.client && this.connected) return;

    const url = `${this.wsBaseUrl}${this.connectPath}`;

    let client;
    try {
      client = new Client({
        webSocketFactory: () => new SockJS(url),
        reconnectDelay: this.reconnectDelay,
        heartbeatIncoming: this.heartbeatIncoming,
        heartbeatOutgoing: this.heartbeatOutgoing,
        debug: this.debug ? console.log : () => {},
      });
    } catch (e) {
      this._reportError("Failed to create STOMP client", e);
      onError?.(e);
      return;
    }

    client.onConnect = () => {
      this.connected = true;
      try {
        onConnect?.();
      } catch (e) {
        this._reportError("onConnect handler failed", e);
        onError?.(e);
      }
    };

    client.onWebSocketClose = () => {
      this.connected = false;
      try {
        onDisconnect?.();
      } catch (e) {
        this._reportError("onDisconnect handler failed", e);
        onError?.(e);
      }
    };

    client.onStompError = (frame) => {
      try {
        onStompError?.(frame);
      } catch (e) {
        this._reportError("onStompError handler failed", e);
        onError?.(e);
      }
    };

    client.onWebSocketError = (evt) => {
      try {
        onWebSocketError?.(evt);
      } catch (e) {
        this._reportError("onWebSocketError handler failed", e);
        onError?.(e);
      }
    };

    this.client = client;

    try {
      client.activate();
    } catch (e) {
      this._reportError("Failed to activate STOMP client", e);
      onError?.(e);
    }
  }

  disconnect() {
    if (!this.client) return;

    // 구독 정리
    for (const [key, sub] of this.subscriptions) {
      try {
        sub.unsubscribe();
      } catch (e) {
        this._reportError(`Unsubscribe failed (key=${key})`, e);
      }
    }
    this.subscriptions.clear();

    // deactivate()는 Promise 리턴 (await 안해도 안전하게 catch 처리)
    try {
      const p = this.client.deactivate();
      if (p && typeof p.catch === "function") {
        p.catch((e) => this._reportError("Deactivate failed", e));
      }
    } catch (e) {
      this._reportError("Deactivate threw synchronously", e);
    } finally {
      this.client = null;
      this.connected = false;
    }
  }

  /**
   * subscribe
   * @param {string} key 구독 식별자(중복 구독 방지용)
   * @param {string} destination ex) "/topic/meetings?joinCode=xxx"
   * @param {(messageBody: string) => void} onMessage
   */
  subscribe(key, destination, onMessage) {
    if (!this.client || !this.connected) {
      const err = new Error("STOMP가 연결되지 않았습니다.");
      this._reportError("subscribe called while disconnected", err);
      throw err;
    }

    // 같은 key면 기존 구독 해제 후 재구독
    const prev = this.subscriptions.get(key);
    if (prev) {
      try {
        prev.unsubscribe();
      } catch (e) {
        this._reportError(`Previous unsubscribe failed (key=${key})`, e);
      }
    }

    let sub;
    try {
      sub = this.client.subscribe(destination, (msg) => {
        try {
          onMessage?.(msg.body);
        } catch (e) {
          this._reportError(`onMessage handler failed (key=${key})`, e);
        }
      });
    } catch (e) {
      this._reportError(
        `Subscribe failed (key=${key}, destination=${destination})`,
        e,
      );
      throw e;
    }

    this.subscriptions.set(key, sub);
  }

  /**
   * publish
   * @param {string} destination ex) "/app/meeting/{meetingId}"
   * @param {object|string} body
   */
  publish(destination, body) {
    if (!this.client || !this.connected) {
      const err = new Error("STOMP가 연결되지 않았습니다.");
      this._reportError("publish called while disconnected", err);
      throw err;
    }

    let strBody;
    try {
      strBody = typeof body === "string" ? body : JSON.stringify(body);
    } catch (e) {
      this._reportError("Failed to serialize publish body", e);
      throw e;
    }

    try {
      this.client.publish({
        destination,
        body: strBody,
      });
    } catch (e) {
      this._reportError(
        `Publish failed (destination=${destination}, bodyLength=${strBody?.length ?? 0})`,
        e,
      );
      throw e;
    }
  }
}
