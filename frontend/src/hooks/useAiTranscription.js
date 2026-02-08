/**
 * AI 음성 전사 Hook
 *
 * AI WebSocket 클라이언트와 오디오 프로세서의 생명주기를 관리합니다.
 * - Livekit 오디오 트랙과 동기화
 * - 서버 설정에 따라 PCM 또는 WebM 모드 자동 선택
 * - 연결 상태 및 에러 관리
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import AiTranscriptionClient from '../services/aiTranscriptionClient';
import AudioProcessor from '../services/audioProcessor';
import PcmAudioProcessor from '../services/pcmAudioProcessor';

/**
 * @param {Object} config
 * @param {string} config.aiServerUrl - AI 서버 URL (예: wss://ai.flipped.cloud/asr)
 * @param {string} config.speakerId - 화자 ID (user ID)
 * @param {string} config.meetingId - 회의 ID
 * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
 * @param {boolean} config.enabled - 활성화 여부 (기본: true)
 * @param {number} config.timeOffset - 서버-클라이언트 시간 차이 (ms)
 * @param {number} config.meetingStartTime - 회의 시작 시각 (timestamp ms)
 * @returns {{isConnected: boolean, error: Error|null}}
 */
// AI 서버가 마지막 버퍼를 처리하고 Redis에 저장할 시간 (debounce 1초 + 여유)
const DISCONNECT_GRACE_PERIOD_MS = 1500;

export const useAiTranscription = ({
  aiServerUrl,
  speakerId,
  meetingId,
  audioTrack,
  enabled = true,
  timeOffset = 0,
  meetingStartTime = null
}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);

  const clientRef = useRef(null);
  const processorRef = useRef(null);
  const audioTrackRef = useRef(audioTrack);
  const gracePeriodTimeoutRef = useRef(null);

  // audioTrack ref 업데이트
  useEffect(() => {
    audioTrackRef.current = audioTrack;
  }, [audioTrack]);

  // 에러 초기화
  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // WebSocket 클라이언트 초기화 및 연결
  useEffect(() => {
    // 기존 유예 기간 타이머 취소 (조건 재평가 시)
    if (gracePeriodTimeoutRef.current) {
      clearTimeout(gracePeriodTimeoutRef.current);
      gracePeriodTimeoutRef.current = null;
    }

    // 즉시 정리하는 헬퍼 함수
    const cleanupImmediately = () => {
      if (processorRef.current) {
        processorRef.current.stop();
        processorRef.current = null;
      }
      if (clientRef.current) {
        clientRef.current.disconnect();
        clientRef.current = null;
      }
      setIsConnected(false);
    };

    // 필수 조건 확인 (audioTrack 제외)
    if (!enabled || !aiServerUrl || !speakerId || !meetingId) {
      // 필수 조건 미충족 - 즉시 정리
      cleanupImmediately();
      return;
    }

    // audioTrack만 없는 경우 - 유예 기간 후 정리
    // (마이크가 꺼져도 AI 서버가 마지막 버퍼를 처리할 시간 확보)
    if (!audioTrack) {
      // 오디오 프로세서는 즉시 중지 (더 이상 오디오 전송 안 함)
      if (processorRef.current) {
        processorRef.current.stop();
        processorRef.current = null;
      }

      // WebSocket은 유예 기간 후 disconnect
      console.log(`[useAiTranscription] Audio track removed, starting grace period (${DISCONNECT_GRACE_PERIOD_MS}ms)...`);
      gracePeriodTimeoutRef.current = setTimeout(() => {
        console.log('[useAiTranscription] Grace period expired, disconnecting...');
        if (clientRef.current) {
          clientRef.current.disconnect();
          clientRef.current = null;
        }
        setIsConnected(false);
        gracePeriodTimeoutRef.current = null;
      }, DISCONNECT_GRACE_PERIOD_MS);

      return;
    }

    console.log('[useAiTranscription] Initializing...', {
      aiServerUrl,
      speakerId,
      meetingId,
      hasAudioTrack: !!audioTrack
    });

    // 오디오 프로세서 시작 함수 (서버 config 수신 후 호출됨)
    const startAudioProcessor = (usePcmMode = false) => {
      if (processorRef.current) {
        console.log('[useAiTranscription] AudioProcessor already running');
        return;
      }

      const currentAudioTrack = audioTrackRef.current;
      if (!currentAudioTrack) {
        console.warn('[useAiTranscription] No audio track available');
        return;
      }

      if (usePcmMode) {
        // PCM 모드 (FFmpeg 없이 직접 전송)
        console.log('[useAiTranscription] Starting PcmAudioProcessor (PCM mode)');

        processorRef.current = new PcmAudioProcessor({
          audioTrack: currentAudioTrack,
          onAudioData: (arrayBuffer) => {
            if (clientRef.current) {
              clientRef.current.sendPcmData(arrayBuffer);
            }
          },
          onError: (err) => {
            console.error('[useAiTranscription] PcmAudioProcessor error:', err);
            setError(err);
          }
        });
      } else {
        // WebM 모드 (기존 방식)
        console.log('[useAiTranscription] Starting AudioProcessor (WebM mode)');

        processorRef.current = new AudioProcessor({
          audioTrack: currentAudioTrack,
          onAudioData: (arrayBuffer) => {
            if (clientRef.current) {
              clientRef.current.sendAudioData(arrayBuffer);
            }
          },
          onError: (err) => {
            console.error('[useAiTranscription] AudioProcessor error:', err);
            setError(err);
          },
          timeslice: 250
        });
      }

      processorRef.current.start();
    };

    try {
      // WebSocket 클라이언트 생성
      clientRef.current = new AiTranscriptionClient({
        baseUrl: aiServerUrl,
        speakerId,
        meetingId,
        timeOffset,
        meetingStartTime,
        onConnected: () => {
          console.log('[useAiTranscription] WebSocket connected, waiting for config...');
          setIsConnected(true);
          setError(null);
          // config 메시지를 받은 후에 AudioProcessor 시작
        },
        onDisconnected: () => {
          console.log('[useAiTranscription] WebSocket disconnected');
          setIsConnected(false);

          // AudioProcessor 중지
          if (processorRef.current) {
            processorRef.current.stop();
            processorRef.current = null;
          }
        },
        onError: (err) => {
          console.error('[useAiTranscription] WebSocket error:', err);
          setError(err);
        },
        onMessage: (data) => {
          // config 메시지 처리 (서버가 연결 직후 전송)
          if (data.type === 'config') {
            const usePcmMode = data.useAudioWorklet === true;
            console.log('[useAiTranscription] Received config:', { usePcmMode });
            startAudioProcessor(usePcmMode);
            return;
          }

          // STT 결과 로깅 (lines 배열에 텍스트가 있음)
          if (data.lines && data.lines.length > 0) {
            console.log('[useAiTranscription] STT Result:', data.lines);
          }
        }
      });

      // WebSocket 연결 시작
      clientRef.current.connect();

      console.log('[useAiTranscription] WebSocket connecting...');

    } catch (err) {
      console.error('[useAiTranscription] Initialization error:', err);
      setError(err);
    }

    // Cleanup
    return () => {
      console.log('[useAiTranscription] Cleaning up...');

      // 유예 기간 타이머 취소
      if (gracePeriodTimeoutRef.current) {
        clearTimeout(gracePeriodTimeoutRef.current);
        gracePeriodTimeoutRef.current = null;
      }

      if (processorRef.current) {
        processorRef.current.stop();
        processorRef.current = null;
      }

      if (clientRef.current) {
        clientRef.current.disconnect();
        clientRef.current = null;
      }

      setIsConnected(false);
    };
  }, [enabled, aiServerUrl, speakerId, meetingId, audioTrack]);

  // 개발용: AudioProcessor 접근 (VAD 설정 변경 등)
  const getProcessor = useCallback(() => processorRef.current, []);

  return {
    isConnected,
    error,
    clearError,
    // 개발/테스트용 - 나중에 제거 가능
    getProcessor,
  };
};

export default useAiTranscription;
