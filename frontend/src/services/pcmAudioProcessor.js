/**
 * PCM 오디오 프로세서
 *
 * Livekit AudioTrack에서 PCM 데이터를 추출하여 AI 서버로 전송합니다.
 * - ScriptProcessorNode 사용 (AudioWorklet 대안)
 * - 16kHz, mono, 16-bit signed integer (s16le) 형식
 * - FFmpeg 없이 직접 Whisper로 전달
 * - VAD(Voice Activity Detection) 지원: 볼륨 레벨 모니터링
 */

class PcmAudioProcessor {
  /**
   * @param {Object} config
   * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
   * @param {Function} config.onAudioData - PCM 데이터 콜백 (ArrayBuffer)
   * @param {Function} config.onError - 에러 콜백
   * @param {number} config.bufferSize - 버퍼 크기 (기본: 4096)
   * @param {number} config.targetSampleRate - 목표 샘플레이트 (기본: 16000)
   * @param {number} config.vadThreshold - VAD 볼륨 임계값 (0-100, 기본: 30)
   * @param {number} config.vadHoldTime - 음성 종료 후 유지 시간 (ms, 기본: 300)
   */
  constructor({
    audioTrack,
    onAudioData,
    onError,
    bufferSize = 4096,
    targetSampleRate = 16000,
    vadThreshold = 30,
    vadHoldTime = 300
  }) {
    this.audioTrack = audioTrack;
    this.onAudioData = onAudioData;
    this.onError = onError;
    this.bufferSize = bufferSize;
    this.targetSampleRate = targetSampleRate;
    this.vadThreshold = vadThreshold;
    this.vadHoldTime = vadHoldTime;

    this.audioContext = null;
    this.source = null;
    this.processor = null;
    this.stream = null;
    this.isRunning = false;

    // VAD용 AnalyserNode
    this.analyser = null;
    this.dataArray = null;
    this.currentVolume = 0;

    // VAD 상태 관리
    this.lastVoiceTime = 0;
    this.isSpeaking = false;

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

      // 4. VAD용 AnalyserNode 설정
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);
      this.source.connect(this.analyser);

      console.log('[PcmAudioProcessor] VAD initialized (threshold:', this.vadThreshold, ', holdTime:', this.vadHoldTime, 'ms)');

      // 5. ScriptProcessorNode 생성 (deprecated이지만 호환성 좋음)
      // 참고: AudioWorklet이 더 좋지만 복잡함
      this.processor = this.audioContext.createScriptProcessor(this.bufferSize, 1, 1);

      let chunkCount = 0;

      this.processor.onaudioprocess = (event) => {
        if (!this.isRunning) return;

        try {
          const inputData = event.inputBuffer.getChannelData(0);

          // VAD용 볼륨 레벨 업데이트
          this._updateVolumeLevel();

          // VAD 체크: 음성이 감지되지 않으면 전송하지 않음
          const shouldSend = this._checkVAD();
          if (!shouldSend) {
            return; // 음성 없으면 스킵
          }

          // 리샘플링 (예: 48kHz -> 16kHz)
          const resampled = this.resample(inputData, inputSampleRate, this.targetSampleRate);

          // Float32 -> Int16 (s16le)
          const pcmData = this.floatTo16BitPCM(resampled);

          // ArrayBuffer로 변환
          const arrayBuffer = pcmData.buffer.slice(0);

          chunkCount++;
          if (chunkCount % 10 === 1) {
            // 10개마다 로그 (너무 많으면 성능 저하)
            console.log(`[PcmAudioProcessor] Sending PCM chunk #${chunkCount}:`, arrayBuffer.byteLength, 'bytes (vol:', this.currentVolume, ')');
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

    // AudioContext 정리 (AnalyserNode도 함께 정리됨)
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close();
      } catch (error) {
        console.error('[PcmAudioProcessor] Error closing AudioContext:', error);
      }
    }
    this.audioContext = null;
    this.analyser = null;
    this.dataArray = null;
    this.currentVolume = 0;

    // VAD 상태 초기화
    this.lastVoiceTime = 0;
    this.isSpeaking = false;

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

  /**
   * 내부: 볼륨 레벨 업데이트 (onaudioprocess에서 호출)
   * @private
   */
  _updateVolumeLevel() {
    if (!this.analyser || !this.dataArray) return;

    this.analyser.getByteFrequencyData(this.dataArray);
    const sum = this.dataArray.reduce((acc, val) => acc + val, 0);
    const average = sum / this.dataArray.length;
    this.currentVolume = Math.min(100, Math.round(average));
  }

  /**
   * 내부: VAD 체크 - 음성이 감지되었는지 확인
   * @private
   * @returns {boolean} 데이터를 전송해야 하면 true
   */
  _checkVAD() {
    const volume = this.currentVolume;
    const now = Date.now();

    if (volume >= this.vadThreshold) {
      this.lastVoiceTime = now;
      if (!this.isSpeaking) {
        this.isSpeaking = true;
        console.log('[PcmAudioProcessor] VAD: Speech started (volume:', volume, ')');
      }
      return true;
    }

    // holdTime 동안은 음성으로 간주 (말 끝나자마자 바로 안 끊김)
    if (now - this.lastVoiceTime < this.vadHoldTime) {
      return true;
    }

    if (this.isSpeaking) {
      this.isSpeaking = false;
      console.log('[PcmAudioProcessor] VAD: Speech ended');
    }
    return false;
  }

  /**
   * 현재 볼륨 레벨 반환 (0-100)
   * @returns {number}
   */
  getVolumeLevel() {
    return this.currentVolume;
  }

  /**
   * VAD 임계값 동적 변경 (개발/테스트용)
   * @param {number} threshold - 새 임계값 (0-100)
   */
  setVadThreshold(threshold) {
    const newThreshold = Math.max(0, Math.min(100, threshold));
    console.log('[PcmAudioProcessor] VAD threshold changed:', this.vadThreshold, '->', newThreshold);
    this.vadThreshold = newThreshold;
  }

  /**
   * 현재 VAD 임계값 반환
   * @returns {number}
   */
  getVadThreshold() {
    return this.vadThreshold;
  }

  /**
   * VAD holdTime 동적 변경 (개발/테스트용)
   * @param {number} holdTime - 새 holdTime (ms)
   */
  setVadHoldTime(holdTime) {
    const newHoldTime = Math.max(0, holdTime);
    console.log('[PcmAudioProcessor] VAD holdTime changed:', this.vadHoldTime, '->', newHoldTime);
    this.vadHoldTime = newHoldTime;
  }

  /**
   * 현재 VAD holdTime 반환
   * @returns {number}
   */
  getVadHoldTime() {
    return this.vadHoldTime;
  }
}

export default PcmAudioProcessor;
