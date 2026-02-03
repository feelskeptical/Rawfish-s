/**
 * PCM 오디오 프로세서
 *
 * Livekit AudioTrack에서 PCM 데이터를 추출하여 AI 서버로 전송합니다.
 * - ScriptProcessorNode 사용 (AudioWorklet 대안)
 * - 16kHz, mono, 16-bit signed integer (s16le) 형식
 * - FFmpeg 없이 직접 Whisper로 전달
 */

class PcmAudioProcessor {
  /**
   * @param {Object} config
   * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
   * @param {Function} config.onAudioData - PCM 데이터 콜백 (ArrayBuffer)
   * @param {Function} config.onError - 에러 콜백
   * @param {number} config.bufferSize - 버퍼 크기 (기본: 4096)
   * @param {number} config.targetSampleRate - 목표 샘플레이트 (기본: 16000)
   */
  constructor({
    audioTrack,
    onAudioData,
    onError,
    bufferSize = 4096,
    targetSampleRate = 16000
  }) {
    this.audioTrack = audioTrack;
    this.onAudioData = onAudioData;
    this.onError = onError;
    this.bufferSize = bufferSize;
    this.targetSampleRate = targetSampleRate;

    this.audioContext = null;
    this.source = null;
    this.processor = null;
    this.stream = null;
    this.isRunning = false;

    // 리샘플링용 버퍼
    this.resampleBuffer = [];
  }

  /**
   * Float32 -> Int16 변환
   * @param {Float32Array} float32Array
   * @returns {Int16Array}
   */
  floatTo16BitPCM(float32Array) {
    const int16Array = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return int16Array;
  }

  /**
   * 간단한 리샘플링 (선형 보간)
   * @param {Float32Array} inputBuffer
   * @param {number} inputSampleRate
   * @param {number} outputSampleRate
   * @returns {Float32Array}
   */
  resample(inputBuffer, inputSampleRate, outputSampleRate) {
    if (inputSampleRate === outputSampleRate) {
      return inputBuffer;
    }

    const ratio = inputSampleRate / outputSampleRate;
    const outputLength = Math.floor(inputBuffer.length / ratio);
    const output = new Float32Array(outputLength);

    for (let i = 0; i < outputLength; i++) {
      const srcIndex = i * ratio;
      const srcIndexFloor = Math.floor(srcIndex);
      const srcIndexCeil = Math.min(srcIndexFloor + 1, inputBuffer.length - 1);
      const t = srcIndex - srcIndexFloor;
      output[i] = inputBuffer[srcIndexFloor] * (1 - t) + inputBuffer[srcIndexCeil] * t;
    }

    return output;
  }

  /**
   * PCM 녹음 및 전송 시작
   */
  async start() {
    if (this.isRunning) {
      console.warn('[PcmAudioProcessor] Already running');
      return;
    }

    try {
      // 1. MediaStream 생성
      const mediaStreamTrack = this.audioTrack.mediaStreamTrack;
      if (!mediaStreamTrack) {
        throw new Error('No MediaStreamTrack available');
      }

      this.stream = new MediaStream([mediaStreamTrack]);

      // 2. AudioContext 생성
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const inputSampleRate = this.audioContext.sampleRate;

      console.log('[PcmAudioProcessor] Input sample rate:', inputSampleRate);
      console.log('[PcmAudioProcessor] Target sample rate:', this.targetSampleRate);

      // 3. MediaStreamSource 생성
      this.source = this.audioContext.createMediaStreamSource(this.stream);

      // 4. ScriptProcessorNode 생성 (deprecated이지만 호환성 좋음)
      // 참고: AudioWorklet이 더 좋지만 복잡함
      this.processor = this.audioContext.createScriptProcessor(this.bufferSize, 1, 1);

      let chunkCount = 0;

      this.processor.onaudioprocess = (event) => {
        if (!this.isRunning) return;

        try {
          const inputData = event.inputBuffer.getChannelData(0);

          // 리샘플링 (예: 48kHz -> 16kHz)
          const resampled = this.resample(inputData, inputSampleRate, this.targetSampleRate);

          // Float32 -> Int16 (s16le)
          const pcmData = this.floatTo16BitPCM(resampled);

          // ArrayBuffer로 변환
          const arrayBuffer = pcmData.buffer.slice(0);

          chunkCount++;
          if (chunkCount % 10 === 1) {
            // 10개마다 로그 (너무 많으면 성능 저하)
            console.log(`[PcmAudioProcessor] Sending PCM chunk #${chunkCount}:`, arrayBuffer.byteLength, 'bytes');
          }

          this.onAudioData(arrayBuffer);
        } catch (error) {
          console.error('[PcmAudioProcessor] Processing error:', error);
          this.onError?.(error);
        }
      };

      // 5. 노드 연결
      this.source.connect(this.processor);
      this.processor.connect(this.audioContext.destination); // 출력 필요 (무음이어도)

      this.isRunning = true;
      console.log('[PcmAudioProcessor] Started (PCM mode, 16kHz mono s16le)');

    } catch (error) {
      console.error('[PcmAudioProcessor] Start error:', error);
      this.onError?.(error);
      this.stop();
    }
  }

  /**
   * 녹음 중지 및 정리
   */
  stop() {
    if (!this.isRunning && !this.audioContext) {
      return;
    }

    console.log('[PcmAudioProcessor] Stopping...');
    this.isRunning = false;

    // ScriptProcessor 연결 해제
    if (this.processor) {
      try {
        this.processor.disconnect();
      } catch (error) {
        console.error('[PcmAudioProcessor] Error disconnecting processor:', error);
      }
      this.processor = null;
    }

    // Source 연결 해제
    if (this.source) {
      try {
        this.source.disconnect();
      } catch (error) {
        console.error('[PcmAudioProcessor] Error disconnecting source:', error);
      }
      this.source = null;
    }

    // AudioContext 정리
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close();
      } catch (error) {
        console.error('[PcmAudioProcessor] Error closing AudioContext:', error);
      }
    }
    this.audioContext = null;

    this.stream = null;
    console.log('[PcmAudioProcessor] Stopped');
  }

  /**
   * 실행 상태 반환
   * @returns {boolean}
   */
  getIsRunning() {
    return this.isRunning;
  }
}

export default PcmAudioProcessor;
