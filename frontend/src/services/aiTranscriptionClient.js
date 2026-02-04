/**
 * AI 음성 전사 WebSocket 클라이언트
 *
 * Livekit에서 추출한 오디오 데이터를 AI 서버로 실시간 전송합니다.
 * - Native WebSocket 사용 (STOMP 없음)
 * - 바이너리 오디오 데이터 전송 (ArrayBuffer - WebM/Opus)
 * - 자동 재연결 기능
 * - AI 팀 가이드 스펙: wss://ai.flipped.cloud/asr?speaker_id={USER_ID}
 */

class AiTranscriptionClient {
  /**
   * @param {Object} config
   * @param {string} config.baseUrl - AI 서버 기본 URL (예: wss://ai.flipped.cloud/asr)
   * @param {string} config.speakerId - 화자 ID (speaker_id 쿼리 파라미터)
   * @param {string} config.meetingId - 회의 ID
   * @param {number} config.timeOffset - 서버-클라이언트 시간 차이 (ms)
   * @param {number} config.meetingStartTime - 회의 시작 시각 (timestamp ms)
   * @param {Function} config.onConnected - 연결 성공 콜백
   * @param {Function} config.onDisconnected - 연결 해제 콜백
   * @param {Function} config.onError - 에러 콜백
   * @param {Function} config.onMessage - 메시지 수신 콜백 (선택)
   * @param {number} config.reconnectDelay - 재연결 대기 시간 (ms)
   */
  constructor({
    baseUrl,
    speakerId,
    meetingId,
    timeOffset = 0,
    meetingStartTime = null,
    onConnected,
    onDisconnected,
    onError,
    onMessage,
    reconnectDelay = 3000
  }) {
    this.baseUrl = baseUrl;
    this.speakerId = speakerId;
    this.meetingId = meetingId;
    this.timeOffset = timeOffset;
    this.meetingStartTime = meetingStartTime;
    this.onConnected = onConnected;
    this.onDisconnected = onDisconnected;
    this.onError = onError;
    this.onMessage = onMessage;
    this.reconnectDelay = reconnectDelay;

    this.websocket = null;
    this.isConnected = false;
    this.shouldReconnect = true;
    this.reconnectTimer = null;

    // AI 서버 형식: ?speaker_id={USER_ID}&meeting_id={MEETING_ID}
    this.wsUrl = `${this.baseUrl}?speaker_id=${this.speakerId}&meeting_id=${this.meetingId}`;
  }

  /**
   * WebSocket 연결 시작
   */
  connect() {
    if (this.websocket) {
      console.warn('[AI STT] Already connected or connecting');
      return;
    }

    try {
      console.log(`[AI STT] Connecting to ${this.wsUrl}`);

      this.websocket = new WebSocket(this.wsUrl);
      this.websocket.binaryType = 'arraybuffer';

      this.websocket.onopen = () => {
        this.isConnected = true;
        console.log('[AI STT] Connected');
        this.onConnected?.();
      };

      this.websocket.onmessage = (event) => {
        // AI 서버로부터 오는 메시지 처리
        try {
          if (typeof event.data === 'string') {
            const data = JSON.parse(event.data);
            console.log('[AI STT] Received:', data.type || 'message', data);
            this.onMessage?.(data);
          } else {
            console.log('[AI STT] Received binary:', event.data.byteLength, 'bytes');
          }
        } catch (e) {
          console.warn('[AI STT] Non-JSON message:', event.data);
        }
      };

      this.websocket.onerror = (error) => {
        console.error('[AI STT] WebSocket error:', error);
        this.onError?.(new Error('WebSocket connection error'));
      };

      this.websocket.onclose = (event) => {
        this.isConnected = false;
        console.log(`[AI STT] Closed (code: ${event.code}, reason: ${event.reason || 'none'})`);
        this.websocket = null;
        this.onDisconnected?.();

        // 비정상 종료 시 재연결 (code 1000은 정상 종료)
        if (event.code !== 1000 && this.shouldReconnect) {
          console.log(`[AI STT] Reconnecting in ${this.reconnectDelay}ms...`);
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
          }, this.reconnectDelay);
        }
      };
    } catch (error) {
      console.error('[AI STT] Connect error:', error);
      this.onError?.(error);
    }
  }

  /**
   * 바이너리 오디오 데이터 전송 (WebM/Opus)
   * + relativeTime 메타데이터 전송
   * @param {ArrayBuffer} arrayBuffer - WebM/Opus 오디오 데이터
   */
  sendAudioData(arrayBuffer) {
    if (!this.isConnected || !this.websocket) {
      return; // 연결 안됐으면 조용히 무시
    }

    if (this.websocket.readyState !== WebSocket.OPEN) {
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
      const binaryString = uint8Array.reduce((acc, byte) => acc + String.fromCharCode(byte), '');
      const base64Audio = btoa(binaryString);

      // Send as JSON
      const payload = {
        relativeTime,
        audio: base64Audio
      };

      this.websocket.send(JSON.stringify(payload));
    } catch (error) {
      console.error('[AI STT] Send error:', error);
      this.onError?.(error);
    }
  }

  /**
   * PCM 데이터 전송 (s16le, 16kHz, mono)
   * relativeTime 포함하여 JSON으로 전송
   * @param {ArrayBuffer} arrayBuffer - PCM 오디오 데이터
   */
  sendPcmData(arrayBuffer) {
    if (!this.isConnected || !this.websocket) {
      return;
    }

    if (this.websocket.readyState !== WebSocket.OPEN) {
      return;
    }

    try {
      // relativeTime 계산 (회의 시작 후 경과 초)
      let relativeTime = 0;
      if (this.meetingStartTime) {
        const clientNow = Date.now();
        const serverNow = clientNow + this.timeOffset;
        relativeTime = Math.floor((serverNow - this.meetingStartTime) / 1000);
      }

      // PCM 데이터를 base64로 인코딩
      const uint8Array = new Uint8Array(arrayBuffer);
      const binaryString = uint8Array.reduce((acc, byte) => acc + String.fromCharCode(byte), '');
      const base64Audio = btoa(binaryString);

      // JSON으로 전송 (isPcm 플래그로 PCM 모드 표시)
      const payload = {
        relativeTime,
        audio: base64Audio,
        isPcm: true
      };

      this.websocket.send(JSON.stringify(payload));
    } catch (error) {
      console.error('[AI STT] Send PCM error:', error);
      this.onError?.(error);
    }
  }

  /**
   * 연결 해제 및 정리
   */
  disconnect() {
    console.log('[AI STT] Disconnecting...');
    this.shouldReconnect = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.websocket) {
      try {
        this.websocket.close(1000, 'Client disconnect');
      } catch (error) {
        console.error('[AI STT] Disconnect error:', error);
      }
      this.websocket = null;
    }

    this.isConnected = false;
    console.log('[AI STT] Disconnected');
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
