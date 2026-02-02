/**
 * AI 음성 전사 WebSocket 클라이언트
 *
 * Livekit에서 추출한 오디오 데이터를 AI 서버로 실시간 전송합니다.
 * - Native WebSocket 사용 (STOMP 없음)
 * - 바이너리 오디오 데이터 전송 (ArrayBuffer)
 * - 자동 재연결 기능
 * - 회의 정보를 URL 쿼리 파라미터로 전달
 */

class AiTranscriptionClient {
  /**
   * @param {Object} config
   * @param {string} config.baseUrl - AI 서버 기본 URL (예: ws://host:port/asr)
   * @param {string} config.meetingId - 회의 ID
   * @param {string} config.userId - 사용자 ID
   * @param {Function} config.onConnected - 연결 성공 콜백
   * @param {Function} config.onDisconnected - 연결 해제 콜백
   * @param {Function} config.onError - 에러 콜백
   * @param {Function} config.onMessage - 메시지 수신 콜백
   * @param {number} config.reconnectDelay - 재연결 대기 시간 (ms)
   */
  constructor({
    baseUrl,
    meetingId,
    userId,
    onConnected,
    onDisconnected,
    onError,
    onMessage,
    reconnectDelay = 3000,
  }) {
    this.baseUrl = baseUrl;
    this.meetingId = meetingId;
    this.userId = userId;
    this.onConnected = onConnected;
    this.onDisconnected = onDisconnected;
    this.onError = onError;
    this.onMessage = onMessage;
    this.reconnectDelay = reconnectDelay;

    this.websocket = null;
    this.isConnected = false;
    this.shouldReconnect = true;
    this.reconnectTimer = null;

    // 쿼리 파라미터 포함한 WebSocket URL 생성
    this.wsUrl = `${this.baseUrl}?meetingId=${this.meetingId}&userId=${this.userId}`;
  }

  /**
   * WebSocket 연결 시작
   */
  connect() {
    if (this.websocket) {
      console.warn("[AI STT] Already connected or connecting");
      return;
    }

    try {
      console.log(`[AI WS] Connecting to ${this.wsUrl}`);

      this.websocket = new WebSocket(this.wsUrl);
      this.websocket.binaryType = "arraybuffer";

      this.websocket.onopen = () => {
        this.isConnected = true;
        console.log(`[AI WS] Connected to ${this.wsUrl}`);
        this.onConnected?.();
      };

      this.websocket.onmessage = (event) => {
        // AI 서버로부터 오는 메시지 처리
        // STT 결과는 Redis로 직접 전송되므로 프론트는 로깅만 수행
        try {
          if (typeof event.data === "string") {
            const data = JSON.parse(event.data);
            console.log("[AI STT] Received:", data.type || "message", data);
            this.onMessage?.(data);
          } else {
            console.log(
              "[AI STT] Received binary:",
              event.data.byteLength,
              "bytes",
            );
          }
        } catch (e) {
          console.warn("[AI STT] Non-JSON message:", event.data);
        }
      };

      this.websocket.onerror = (error) => {
        console.error("[AI STT] WebSocket error:", error);
        this.onError?.(new Error("WebSocket connection error"));
      };

      this.websocket.onclose = (event) => {
        this.isConnected = false;
        console.log(
          `[AI STT] Closed (code: ${event.code}, reason: ${event.reason || "none"})`,
        );
        this.websocket = null;
        this.onDisconnected?.();

        // 비정상 종료 시 재연결 (code 1000은 정상 종료)
        if (event.code !== 1000 && this.shouldReconnect) {
          console.log(`[AI WS] Reconnecting in ${this.reconnectDelay}ms...`);
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, this.reconnectDelay);
        }
      };
    } catch (error) {
      console.error("[AI STT] Connect error:", error);
      this.onError?.(error);
    }
  }

  /**
   * 바이너리 오디오 데이터 전송
   * @param {ArrayBuffer} arrayBuffer - Int16 PCM 데이터
   */
  sendAudioData(arrayBuffer) {
    if (!this.isConnected || !this.websocket) {
      console.warn('[AI WS] Not connected, skipping audio data');
      return;
    }

    if (this.websocket.readyState !== WebSocket.OPEN) {
      console.warn('[AI WS] WebSocket not in OPEN state:', this.websocket.readyState);
      return;
    }

    try {
      // Calculate relativeTime (seconds since meeting start)
      let relativeTime = 0;
      if (this.meetingStartTime) {
        const clientNow = Date.now();
        const serverNow = clientNow + this.timeOffset;
        relativeTime = Math.floor((serverNow - this.meetingStartTime) / 1000);
      }

      // Convert ArrayBuffer (WebM/Opus) to base64 without PCM reinterpretation
      const uint8Array = new Uint8Array(arrayBuffer);
      const binaryString = uint8Array.reduce(
        (acc, byte) => acc + String.fromCharCode(byte),
        "",
      );
      const base64Audio = btoa(binaryString);

      // Send as JSON
      const payload = {
        relativeTime,
        audio: base64Audio,
      };

      this.websocket.send(JSON.stringify(payload));
    } catch (error) {
      console.error("[AI STT] Send error:", error);
      this.onError?.(error);
    }
  }
  //
  /**
   * 연결 해제 및 정리
   */
  disconnect() {
    console.log("[AI STT] Disconnecting...");
    this.shouldReconnect = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.websocket) {
      try {
        this.websocket.close(1000, "Client disconnect");
      } catch (error) {
        console.error("[AI STT] Disconnect error:", error);
      }
      this.websocket = null;
    }

    this.isConnected = false;
    console.log("[AI STT] Disconnected");
  }

  /**
   * 현재 연결 상태 반환
   * @returns {boolean}
   */
  getIsConnected() {
    return this.isConnected;
  }
}

export default AiTranscriptionClient;
