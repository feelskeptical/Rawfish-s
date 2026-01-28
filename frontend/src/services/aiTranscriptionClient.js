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
   * @param {number} config.reconnectDelay - 재연결 대기 시간 (ms)
   */
  constructor({
    baseUrl,
    meetingId,
    userId,
    onConnected,
    onDisconnected,
    onError,
    reconnectDelay = 3000
  }) {
    this.baseUrl = baseUrl;
    this.meetingId = meetingId;
    this.userId = userId;
    this.onConnected = onConnected;
    this.onDisconnected = onDisconnected;
    this.onError = onError;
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
      console.warn('[AI WS] Already connected or connecting');
      return;
    }

    try {
      console.log(`[AI WS] Connecting to ${this.wsUrl}`);

      this.websocket = new WebSocket(this.wsUrl);
      this.websocket.binaryType = 'arraybuffer';

      this.websocket.onopen = () => {
        this.isConnected = true;
        console.log(`[AI WS] Connected to ${this.wsUrl}`);
        this.onConnected?.();
      };

      this.websocket.onmessage = (event) => {
        // AI 서버로부터 오는 메시지 처리
        // STT 결과는 Redis로 직접 전송되므로 프론트는 로깅만 수행
        try {
          if (typeof event.data === 'string') {
            const data = JSON.parse(event.data);
            console.log('[AI WS] Received:', data.type || 'message', data);
          } else {
            console.log('[AI WS] Received binary data:', event.data.byteLength, 'bytes');
          }
        } catch (e) {
          console.warn('[AI WS] Non-JSON message:', event.data);
        }
      };

      this.websocket.onerror = (error) => {
        console.error('[AI WS] Error:', error);
        this.onError?.(error);
      };

      this.websocket.onclose = (event) => {
        this.isConnected = false;
        console.log(`[AI WS] Closed (code: ${event.code}, reason: ${event.reason || 'none'})`);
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
      console.error('[AI WS] Connect error:', error);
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
      this.websocket.send(arrayBuffer);
    } catch (error) {
      console.error('[AI WS] Send error:', error);
      this.onError?.(error);
    }
  }

  /**
   * 연결 해제 및 정리
   */
  disconnect() {
    console.log('[AI WS] Disconnecting...');
    this.shouldReconnect = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.websocket) {
      try {
        this.websocket.close(1000, 'Client disconnect');
      } catch (error) {
        console.error('[AI WS] Disconnect error:', error);
      }
      this.websocket = null;
    }

    this.isConnected = false;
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
