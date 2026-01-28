/**
 * 오디오 프로세서
 *
 * Livekit AudioTrack에서 PCM 오디오 데이터를 추출하여 AI 서버로 전송합니다.
 * - AudioContext + ScriptProcessorNode 사용
 * - Float32 → Int16 변환
 * - 16kHz 샘플레이트
 * - 4096 버퍼 크기
 */

class AudioProcessor {
  /**
   * @param {Object} config
   * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
   * @param {Function} config.onAudioData - 오디오 데이터 콜백 (ArrayBuffer)
   * @param {Function} config.onError - 에러 콜백
   * @param {number} config.sampleRate - 샘플레이트 (기본: 16000 Hz)
   * @param {number} config.bufferSize - 버퍼 크기 (기본: 4096)
   */
  constructor({
    audioTrack,
    onAudioData,
    onError,
    sampleRate = 16000,
    bufferSize = 4096
  }) {
    this.audioTrack = audioTrack;
    this.onAudioData = onAudioData;
    this.onError = onError;
    this.sampleRate = sampleRate;
    this.bufferSize = bufferSize;

    this.audioContext = null;
    this.mediaStreamSource = null;
    this.scriptProcessorNode = null;
    this.isRunning = false;
  }

  /**
   * 오디오 처리 시작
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

      const stream = new MediaStream([mediaStreamTrack]);

      // 2. AudioContext 생성
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)({
        sampleRate: this.sampleRate
      });

      console.log('[AudioProcessor] AudioContext created:', {
        sampleRate: this.audioContext.sampleRate,
        state: this.audioContext.state
      });

      // 3. MediaStreamSource 생성
      this.mediaStreamSource = this.audioContext.createMediaStreamSource(stream);

      // 4. ScriptProcessorNode 생성
      // bufferSize는 256, 512, 1024, 2048, 4096, 8192, 16384 중 하나여야 함
      this.scriptProcessorNode = this.audioContext.createScriptProcessor(
        this.bufferSize,
        1, // mono input
        1  // mono output (passthrough)
      );

      // 5. 오디오 처리 콜백
      this.scriptProcessorNode.onaudioprocess = (event) => {
        if (!this.isRunning) {
          return;
        }

        try {
          // Float32Array 가져오기 (-1.0 ~ 1.0 범위)
          const audioData = event.inputBuffer.getChannelData(0);

          // Float32 → Int16 변환
          const int16Data = new Int16Array(audioData.length);
          for (let i = 0; i < audioData.length; i++) {
            // -1.0 ~ 1.0 범위를 -32768 ~ 32767로 변환
            const s = Math.max(-1, Math.min(1, audioData[i]));
            int16Data[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
          }

          // ArrayBuffer로 전송
          this.onAudioData(int16Data.buffer);
        } catch (error) {
          console.error('[AudioProcessor] Process error:', error);
          this.onError?.(error);
        }
      };

      // 6. 연결
      this.mediaStreamSource.connect(this.scriptProcessorNode);
      this.scriptProcessorNode.connect(this.audioContext.destination);

      this.isRunning = true;
      console.log('[AudioProcessor] Started');

    } catch (error) {
      console.error('[AudioProcessor] Start error:', error);
      this.onError?.(error);
      this.stop();
    }
  }

  /**
   * 오디오 처리 중지 및 정리
   */
  stop() {
    if (!this.isRunning) {
      return;
    }

    console.log('[AudioProcessor] Stopping...');
    this.isRunning = false;

    // ScriptProcessorNode 정리
    if (this.scriptProcessorNode) {
      try {
        this.scriptProcessorNode.onaudioprocess = null;
        this.scriptProcessorNode.disconnect();
      } catch (error) {
        console.error('[AudioProcessor] Error disconnecting scriptProcessorNode:', error);
      }
      this.scriptProcessorNode = null;
    }

    // MediaStreamSource 정리
    if (this.mediaStreamSource) {
      try {
        this.mediaStreamSource.disconnect();
      } catch (error) {
        console.error('[AudioProcessor] Error disconnecting mediaStreamSource:', error);
      }
      this.mediaStreamSource = null;
    }

    // AudioContext 정리
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close();
      } catch (error) {
        console.error('[AudioProcessor] Error closing audioContext:', error);
      }
      this.audioContext = null;
    }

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
