/**
 * 오디오 프로세서
 *
 * Livekit AudioTrack에서 오디오 데이터를 추출하여 AI 서버로 전송합니다.
 * - MediaRecorder 사용 (audio/webm;codecs=opus)
 * - 250ms 간격으로 청크 전송
 * - AI 팀 가이드 스펙 준수
 */

class AudioProcessor {
  /**
   * @param {Object} config
   * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
   * @param {Function} config.onAudioData - 오디오 데이터 콜백 (Blob)
   * @param {Function} config.onError - 에러 콜백
   * @param {number} config.timeslice - 전송 간격 (기본: 250ms)
   */
  constructor({
    audioTrack,
    onAudioData,
    onError,
    timeslice = 250
  }) {
    this.audioTrack = audioTrack;
    this.onAudioData = onAudioData;
    this.onError = onError;
    this.timeslice = timeslice;

    this.mediaRecorder = null;
    this.stream = null;
    this.isRunning = false;
  }

  /**
   * 오디오 녹음 및 전송 시작
   */
  async start() {
    if (this.isRunning) {
      console.warn('[AudioProcessor] Already running');
      return;
    }

    try {
      // 1. MediaStream 생성
      const mediaStreamTrack = this.audioTrack.mediaStreamTrack;
      if (!mediaStreamTrack) {
        throw new Error('No MediaStreamTrack available');
      }

      this.stream = new MediaStream([mediaStreamTrack]);

      // 2. MIME 타입 결정 (브라우저 호환성)
      let mimeType = 'audio/webm;codecs=opus';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'audio/webm';
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          mimeType = 'audio/ogg;codecs=opus';
          if (!MediaRecorder.isTypeSupported(mimeType)) {
            throw new Error('No supported audio MIME type found');
          }
        }
      }

      console.log('[AudioProcessor] Using MIME type:', mimeType);

      // 3. MediaRecorder 생성
      this.mediaRecorder = new MediaRecorder(this.stream, { mimeType });

      // 4. 데이터 이벤트 핸들러
      this.mediaRecorder.ondataavailable = async (event) => {
        console.log('[AudioProcessor] ondataavailable:', {
          size: event.data.size,
          type: event.data.type,
          isRunning: this.isRunning
        });

        if (event.data.size > 0 && this.isRunning) {
          try {
            // Blob을 ArrayBuffer로 변환하여 전송
            const arrayBuffer = await event.data.arrayBuffer();
            console.log('[AudioProcessor] Sending audio chunk:', arrayBuffer.byteLength, 'bytes');
            this.onAudioData(arrayBuffer);
          } catch (error) {
            console.error('[AudioProcessor] Data processing error:', error);
            this.onError?.(error);
          }
        }
      };

      // 5. 에러 핸들러
      this.mediaRecorder.onerror = (event) => {
        console.error('[AudioProcessor] MediaRecorder error:', event.error);
        this.onError?.(event.error);
      };

      // 6. 녹음 시작 (timeslice ms 간격으로 ondataavailable 발생)
      this.mediaRecorder.start(this.timeslice);
      this.isRunning = true;

      console.log('[AudioProcessor] Started with timeslice:', this.timeslice, 'ms');

    } catch (error) {
      console.error('[AudioProcessor] Start error:', error);
      this.onError?.(error);
      this.stop();
    }
  }

  /**
   * 오디오 녹음 중지 및 정리
   */
  stop() {
    if (!this.isRunning && !this.mediaRecorder) {
      return;
    }

    console.log('[AudioProcessor] Stopping...');
    this.isRunning = false;

    // MediaRecorder 정리
    if (this.mediaRecorder) {
      try {
        if (this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
      } catch (error) {
        console.error('[AudioProcessor] Error stopping MediaRecorder:', error);
      }
      this.mediaRecorder = null;
    }

    // Stream은 정리하지 않음 (LiveKit에서 관리)
    this.stream = null;

    console.log('[AudioProcessor] Stopped');
  }

  /**
   * 실행 상태 반환
   * @returns {boolean}
   */
  getIsRunning() {
    return this.isRunning;
  }
}

export default AudioProcessor;
