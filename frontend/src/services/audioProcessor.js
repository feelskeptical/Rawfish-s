/**
 * 오디오 프로세서
 *
 * Livekit AudioTrack에서 오디오 데이터를 추출하여 AI 서버로 전송합니다.
 * - MediaRecorder 사용 (audio/webm;codecs=opus)
 * - 250ms 간격으로 청크 전송
 * - VAD(Voice Activity Detection) 적용: 음성 감지 시에만 전송
 * - AI 팀 가이드 스펙 준수
 */

class AudioProcessor {
  /**
   * @param {Object} config
   * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
   * @param {Function} config.onAudioData - 오디오 데이터 콜백 (Blob)
   * @param {Function} config.onError - 에러 콜백
   * @param {number} config.timeslice - 전송 간격 (기본: 250ms)
   * @param {number} config.vadThreshold - VAD 볼륨 임계값 (0-100, 기본: 5)
   * @param {number} config.vadHoldTime - 음성 종료 후 유지 시간 (ms, 기본: 300)
   */
  constructor({
    audioTrack,
    onAudioData,
    onError,
    timeslice = 250,
    vadThreshold = 30,
    vadHoldTime = 300
  }) {
    this.audioTrack = audioTrack;
    this.onAudioData = onAudioData;
    this.onError = onError;
    this.timeslice = timeslice;
    this.vadThreshold = vadThreshold;
    this.vadHoldTime = vadHoldTime;

    this.mediaRecorder = null;
    this.stream = null;
    this.isRunning = false;

    // VAD 관련
    this.audioContext = null;
    this.analyser = null;
    this.dataArray = null;
    this.lastVoiceTime = 0;
    this.isSpeaking = false;

    // WebM 헤더 전송 보장 (첫 N개 청크는 무조건 전송)
    this.chunkCount = 0;
    this.headerChunksToSend = 3; // 첫 3개 청크는 VAD 무시하고 전송
  }

  /**
   * 현재 볼륨 레벨 측정 (0-100)
   * @returns {number}
   */
  getVolumeLevel() {
    if (!this.analyser || !this.dataArray) return 0;

    this.analyser.getByteFrequencyData(this.dataArray);
    const sum = this.dataArray.reduce((acc, val) => acc + val, 0);
    const average = sum / this.dataArray.length;
    return Math.min(100, Math.round(average));
  }

  /**
   * VAD 체크: 음성이 감지되었는지 확인
   * @returns {boolean}
   */
  checkVAD() {
    const volume = this.getVolumeLevel();
    const now = Date.now();

    // 디버그: 현재 볼륨 레벨 출력 (튜닝 후 제거 가능)
    if (!this.isSpeaking && volume > 0) {
      console.log('[AudioProcessor] VAD: current volume:', volume);
    }

    if (volume >= this.vadThreshold) {
      this.lastVoiceTime = now;
      if (!this.isSpeaking) {
        this.isSpeaking = true;
        console.log('[AudioProcessor] VAD: Speech started (volume:', volume, ')');
      }
      return true;
    }

    // holdTime 동안은 음성으로 간주 (말 끝나자마자 바로 안 끊김)
    if (now - this.lastVoiceTime < this.vadHoldTime) {
      return true;
    }

    if (this.isSpeaking) {
      this.isSpeaking = false;
      console.log('[AudioProcessor] VAD: Speech ended');
    }
    return false;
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

      // 2. VAD용 AudioContext 및 AnalyserNode 설정
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);

      const source = this.audioContext.createMediaStreamSource(this.stream);
      source.connect(this.analyser);
      // analyser는 destination에 연결하지 않음 (소리 출력 X, 분석만)

      console.log('[AudioProcessor] VAD initialized (threshold:', this.vadThreshold, ', holdTime:', this.vadHoldTime, 'ms)');

      // 3. MIME 타입 결정 (브라우저 호환성)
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

      // 4. MediaRecorder 생성
      this.mediaRecorder = new MediaRecorder(this.stream, { mimeType });

      // 5. 데이터 이벤트 핸들러 (VAD 비활성화 - 백엔드 VAD 사용)
      // WebM은 연속 스트림이므로 모든 청크를 전송해야 함
      this.mediaRecorder.ondataavailable = async (event) => {
        if (event.data.size > 0 && this.isRunning) {
          this.chunkCount++;

          try {
            const arrayBuffer = await event.data.arrayBuffer();
            // VAD 상태 로그만 출력 (실제 필터링은 하지 않음)
            const volume = this.getVolumeLevel();
            const hasVoice = volume >= this.vadThreshold;
            console.log(`[AudioProcessor] Sending chunk #${this.chunkCount}:`, arrayBuffer.byteLength, `bytes (vol: ${volume}, voice: ${hasVoice})`);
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
      this.chunkCount = 0; // 청크 카운터 초기화
      this.mediaRecorder.start(this.timeslice);
      this.isRunning = true;

      console.log('[AudioProcessor] Started with timeslice:', this.timeslice, 'ms (first', this.headerChunksToSend, 'chunks will be sent regardless of VAD)');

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

    // AudioContext 정리 (VAD)
    if (this.audioContext && this.audioContext.state !== 'closed') {
      try {
        this.audioContext.close();
      } catch (error) {
        console.error('[AudioProcessor] Error closing AudioContext:', error);
      }
    }
    this.audioContext = null;
    this.analyser = null;
    this.dataArray = null;

    // Stream은 정리하지 않음 (LiveKit에서 관리)
    this.stream = null;

    // VAD 상태 초기화
    this.lastVoiceTime = 0;
    this.isSpeaking = false;
    this.chunkCount = 0;

    console.log('[AudioProcessor] Stopped');
  }

  /**
   * 실행 상태 반환
   * @returns {boolean}
   */
  getIsRunning() {
    return this.isRunning;
  }

  /**
   * VAD 임계값 동적 변경 (개발/테스트용)
   * @param {number} threshold - 새 임계값 (0-100)
   */
  setVadThreshold(threshold) {
    const newThreshold = Math.max(0, Math.min(100, threshold));
    console.log('[AudioProcessor] VAD threshold changed:', this.vadThreshold, '->', newThreshold);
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
    console.log('[AudioProcessor] VAD holdTime changed:', this.vadHoldTime, '->', newHoldTime);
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

export default AudioProcessor;
