/**
 * PCM 오디오 프로세서
 *
 * Livekit AudioTrack에서 PCM 데이터를 추출하여 AI 서버로 전송합니다.
 * - ScriptProcessorNode 사용 (AudioWorklet 대안)
 * - 16kHz, mono, 16-bit signed integer (s16le) 형식
 * - FFmpeg 없이 직접 Whisper로 전달
 * - VAD(Voice Activity Detection) 지원: 볼륨 레벨 모니터링
 * - 자동 캘리브레이션: 마이크 감도에 따라 VAD 임계값 자동 조절
 */

class PcmAudioProcessor {
  /**
   * @param {Object} config
   * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
   * @param {Function} config.onAudioData - PCM 데이터 콜백 (ArrayBuffer)
   * @param {Function} config.onError - 에러 콜백
   * @param {number} config.bufferSize - 버퍼 크기 (기본: 4096)
   * @param {number} config.targetSampleRate - 목표 샘플레이트 (기본: 16000)
   * @param {number} config.vadThreshold - VAD 볼륨 임계값 (0-100, 기본: 30) - 자동 캘리브레이션 시 덮어씀
   * @param {number} config.vadHoldTime - 음성 종료 후 유지 시간 (ms, 기본: 300)
   * @param {boolean} config.autoCalibrate - 자동 캘리브레이션 활성화 (기본: true)
   * @param {number} config.calibrationDuration - 캘리브레이션 기간 (ms, 기본: 1500)
   * @param {number} config.calibrationMargin - 배경 소음에 더할 여유분 (기본: 20)
   */
  constructor({
    audioTrack,
    onAudioData,
    onError,
    bufferSize = 4096,
    targetSampleRate = 16000,
    vadThreshold = 30,
    vadHoldTime = 300,
    autoCalibrate = true,
    calibrationDuration = 1500,
    calibrationMargin = 20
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

    // 자동 캘리브레이션 설정
    this.autoCalibrate = autoCalibrate;
    this.calibrationDuration = calibrationDuration;
    this.calibrationMargin = calibrationMargin;
    this.isCalibrating = false;
    this.calibrationStartTime = 0;
    this.calibrationSamples = [];
    this.isCalibrated = false;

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

      // 5. 자동 캘리브레이션 시작 (활성화된 경우)
      if (this.autoCalibrate) {
        this.isCalibrating = true;
        this.calibrationStartTime = Date.now();
        this.calibrationSamples = [];
        this.isCalibrated = false;
        console.log('[PcmAudioProcessor] Auto-calibration started (duration:', this.calibrationDuration, 'ms)');
      }

      // 6. ScriptProcessorNode 생성 (deprecated이지만 호환성 좋음)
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

    // 캘리브레이션 상태 초기화
    this.isCalibrating = false;
    this.calibrationStartTime = 0;
    this.calibrationSamples = [];
    this.isCalibrated = false;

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

    // 캘리브레이션 중이면 샘플 수집
    if (this.isCalibrating) {
      this.calibrationSamples.push(this.currentVolume);
      this._checkCalibrationComplete();
    }
  }

  /**
   * 내부: 캘리브레이션 완료 체크 및 임계값 설정
   * @private
   */
  _checkCalibrationComplete() {
    const elapsed = Date.now() - this.calibrationStartTime;

    if (elapsed >= this.calibrationDuration) {
      this.isCalibrating = false;
      this.isCalibrated = true;

      if (this.calibrationSamples.length > 0) {
        // 배경 소음 평균 계산 (하위 70% 샘플만 사용 - 말소리 제외)
        const sorted = [...this.calibrationSamples].sort((a, b) => a - b);
        const cutoff = Math.floor(sorted.length * 0.7);
        const ambientSamples = sorted.slice(0, cutoff);

        const ambientAverage = ambientSamples.reduce((a, b) => a + b, 0) / ambientSamples.length;
        const newThreshold = Math.min(100, Math.max(5, Math.round(ambientAverage + this.calibrationMargin)));

        console.log('[PcmAudioProcessor] Auto-calibration complete:', {
          samples: this.calibrationSamples.length,
          ambientAverage: Math.round(ambientAverage),
          margin: this.calibrationMargin,
          oldThreshold: this.vadThreshold,
          newThreshold: newThreshold
        });

        this.vadThreshold = newThreshold;
      } else {
        console.log('[PcmAudioProcessor] Auto-calibration complete: no samples, keeping threshold:', this.vadThreshold);
      }

      this.calibrationSamples = []; // 메모리 정리
    }
  }

  /**
   * 내부: VAD 체크 - 음성이 감지되었는지 확인
   * @private
   * @returns {boolean} 데이터를 전송해야 하면 true
   */
  _checkVAD() {
    // 캘리브레이션 중에는 전송하지 않음
    if (this.isCalibrating) {
      return false;
    }

    const volume = this.currentVolume;
    const now = Date.now();

    if (volume >= this.vadThreshold) {
      this.lastVoiceTime = now;
      if (!this.isSpeaking) {
        this.isSpeaking = true;
        console.log('[PcmAudioProcessor] VAD: Speech started (volume:', volume, ', threshold:', this.vadThreshold, ')');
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

  /**
   * 캘리브레이션 진행 중인지 확인
   * @returns {boolean}
   */
  isCalibrationInProgress() {
    return this.isCalibrating;
  }

  /**
   * 캘리브레이션이 완료되었는지 확인
   * @returns {boolean}
   */
  hasCalibrated() {
    return this.isCalibrated;
  }

  /**
   * 수동으로 재캘리브레이션 시작
   */
  recalibrate() {
    if (!this.isRunning) {
      console.warn('[PcmAudioProcessor] Cannot recalibrate: not running');
      return;
    }

    console.log('[PcmAudioProcessor] Manual recalibration started');
    this.isCalibrating = true;
    this.calibrationStartTime = Date.now();
    this.calibrationSamples = [];
    this.isCalibrated = false;
  }
}

export default PcmAudioProcessor;
