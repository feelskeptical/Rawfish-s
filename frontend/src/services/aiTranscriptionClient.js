/**
 * AI 음성 전사 WebSocket 클라이언트
 *
 * Livekit에서 추출한 오디오 데이터를 AI 서버로 실시간 전송합니다.
 * - Native WebSocket 사용 (STOMP 없음)
 * - 바이너리 오디오 데이터 전송 (ArrayBuffer - WebM/Opus)
 * - 자동 재연결 기능 (Exponential Backoff)
 * - 연결 및 활성 상태 타임아웃
 * - AI 팀 가이드 스펙: wss://ai.flipped.cloud/asr?speaker_id={USER_ID}
 */

import { ReconnectManager } from '../utils/reconnectManager';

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
   * @param {number} config.connectionTimeout - 연결 타임아웃 (ms, 기본 10초)
   * @param {number} config.activityTimeout - 활성 상태 타임아웃 (ms, 기본 60초)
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
    connectionTimeout = 10000,
    activityTimeout = 60000,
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

    // 타임아웃 설정
    this.connectionTimeout = connectionTimeout;
    this.activityTimeout = activityTimeout;

    this.websocket = null;
    this.isConnected = false;
    this.shouldReconnect = true;

    // 타이머
    this.connectionTimer = null;
    this.activityCheckTimer = null;
    this.lastActivityTime = null;

    // Exponential Backoff 재연결 매니저
    this.reconnectManager = new ReconnectManager({
      baseDelay: 1000,
      maxDelay: 30000,
      maxRetries: 10,
      onMaxRetriesReached: () => {
        this.onError?.(new Error('Max reconnection attempts reached'));
      },
    });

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

      // 연결 타임아웃 설정
      this.connectionTimer = setTimeout(() => {
        if (this.websocket && this.websocket.readyState === WebSocket.CONNECTING) {
          console.error('[AI STT] Connection timeout');
          this.websocket.close();
          this.websocket = null;
          this.onError?.(new Error('Connection timeout'));

          // 재연결 시도
          if (this.shouldReconnect) {
            this.reconnectManager.scheduleReconnect(() => this.connect());
          }
        }
      }, this.connectionTimeout);

      this.websocket = new WebSocket(this.wsUrl);
      this.websocket.binaryType = 'arraybuffer';

      this.websocket.onopen = () => {
        // 연결 타임아웃 취소
        this._clearConnectionTimer();

        this.isConnected = true;
        this.lastActivityTime = Date.now();
        this.reconnectManager.reset();  // 성공 시 재시도 카운트 리셋

        // 활성 상태 체크 시작
        this._startActivityCheck();

        console.log('[AI STT] Connected');
        this.onConnected?.();
      };

      this.websocket.onmessage = (event) => {
        // 활성 시간 갱신
        this.lastActivityTime = Date.now();

        // AI 서버로부터 오는 메시지 처리
        try {
          if (typeof event.data === 'string') {
            const data = JSON.parse(event.data);

            // ping 응답 처리
            if (data.type === 'ping') {
              this.websocket?.send(JSON.stringify({ type: 'pong', timestamp: data.timestamp }));
              return;
            }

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
        this._clearConnectionTimer();
        console.error('[AI STT] WebSocket error:', error);
        this.onError?.(new Error('WebSocket connection error'));
      };

      this.websocket.onclose = (event) => {
        this._clearConnectionTimer();
        this._stopActivityCheck();

        this.isConnected = false;
        console.log(`[AI STT] Closed (code: ${event.code}, reason: ${event.reason || 'none'})`);
        this.websocket = null;
        this.onDisconnected?.();

        // 비정상 종료 시 exponential backoff로 재연결
        if (event.code !== 1000 && this.shouldReconnect) {
          const scheduled = this.reconnectManager.scheduleReconnect(() => {
            this.connect();
          });

          if (!scheduled) {
            console.error('[AI STT] Max reconnection attempts reached');
          }
        }
      };
    } catch (error) {
      this._clearConnectionTimer();
      console.error('[AI STT] Connect error:', error);
      this.onError?.(error);
    }
  }

  /**
   * 연결 타임아웃 타이머 정리
   */
  _clearConnectionTimer() {
    if (this.connectionTimer) {
      clearTimeout(this.connectionTimer);
      this.connectionTimer = null;
    }
  }

  /**
   * 활성 상태 체크 시작
   */
  _startActivityCheck() {
    this._stopActivityCheck();

    this.activityCheckTimer = setInterval(() => {
      if (!this.isConnected || !this.lastActivityTime) return;

      const inactiveTime = Date.now() - this.lastActivityTime;

      if (inactiveTime > this.activityTimeout) {
        console.warn(`[AI STT] No activity for ${inactiveTime}ms, reconnecting...`);

        // 현재 연결 종료 (재연결은 onclose에서 처리)
        if (this.websocket) {
          this.websocket.close(1000, 'Activity timeout');
        }
      }
    }, 10000);  // 10초마다 체크
  }

  /**
   * 활성 상태 체크 중지
   */
  _stopActivityCheck() {
    if (this.activityCheckTimer) {
      clearInterval(this.activityCheckTimer);
      this.activityCheckTimer = null;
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

    // 모든 타이머 정리
    this._clearConnectionTimer();
    this._stopActivityCheck();
    this.reconnectManager.cancel();

    if (this.websocket) {
      try {
        this.websocket.close(1000, 'Client disconnect');
      } catch (error) {
        console.error('[AI STT] Disconnect error:', error);
      }
      this.websocket = null;
    }

    this.isConnected = false;
    this.lastActivityTime = null;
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
