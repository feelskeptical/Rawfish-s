/**
 * AI 음성 전사 Hook
 *
 * AI WebSocket 클라이언트와 오디오 프로세서의 생명주기를 관리합니다.
 * - Livekit 오디오 트랙과 동기화
 * - 연결 상태 및 에러 관리
 * - 자동 정리
 */

import { useState, useEffect, useRef } from 'react';
import AiTranscriptionClient from '../services/aiTranscriptionClient';
import AudioProcessor from '../services/audioProcessor';

/**
 * @param {Object} config
 * @param {string} config.aiServerUrl - AI 서버 기본 URL
 * @param {string} config.meetingId - 회의 ID
 * @param {string} config.userId - 사용자 ID
 * @param {LocalAudioTrack} config.audioTrack - Livekit LocalAudioTrack
 * @param {boolean} config.enabled - 활성화 여부 (기본: true)
 * @returns {{isConnected: boolean, error: Error|null}}
 */
export const useAiTranscription = ({
  aiServerUrl,
  meetingId,
  userId,
  audioTrack,
  enabled = true
}) => {
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);

  const clientRef = useRef(null);
  const processorRef = useRef(null);

  // 1. AI WebSocket 클라이언트 초기화
  useEffect(() => {
    if (!enabled || !aiServerUrl || !meetingId || !userId) {
      return;
    }

    console.log('[useAiTranscription] Initializing client:', { aiServerUrl, meetingId, userId });

    try {
      clientRef.current = new AiTranscriptionClient({
        baseUrl: aiServerUrl,
        meetingId,
        userId,
        onConnected: () => {
          console.log('[useAiTranscription] Client connected');
          setIsConnected(true);
          setError(null);
        },
        onDisconnected: () => {
          console.log('[useAiTranscription] Client disconnected');
          setIsConnected(false);
        },
        onError: (err) => {
          console.error('[useAiTranscription] Client error:', err);
          setError(err);
        }
      });
    } catch (err) {
      console.error('[useAiTranscription] Client initialization error:', err);
      setError(err);
    }

    return () => {
      console.log('[useAiTranscription] Cleaning up client');
      if (clientRef.current) {
        clientRef.current.disconnect();
        clientRef.current = null;
      }
    };
  }, [enabled, aiServerUrl, meetingId, userId]);

  // 2. 오디오 프로세서 초기화
  useEffect(() => {
    if (!enabled || !audioTrack || !clientRef.current) {
      return;
    }

    console.log('[useAiTranscription] Initializing audio processor');

    try {
      processorRef.current = new AudioProcessor({
        audioTrack,
        onAudioData: (arrayBuffer) => {
          // 오디오 데이터를 AI 서버로 전송
          if (clientRef.current) {
            clientRef.current.sendAudioData(arrayBuffer);
          }
        },
        onError: (err) => {
          console.error('[useAiTranscription] Processor error:', err);
          setError(err);
        },
        sampleRate: 16000,
        bufferSize: 4096
      });

      processorRef.current.start();
    } catch (err) {
      console.error('[useAiTranscription] Processor initialization error:', err);
      setError(err);
    }

    return () => {
      console.log('[useAiTranscription] Cleaning up audio processor');
      if (processorRef.current) {
        processorRef.current.stop();
        processorRef.current = null;
      }
    };
  }, [enabled, audioTrack]);

  // 3. WebSocket 연결
  useEffect(() => {
    if (!enabled || !clientRef.current || !processorRef.current) {
      return;
    }

    console.log('[useAiTranscription] Connecting to AI server');
    clientRef.current.connect();

    return () => {
      console.log('[useAiTranscription] Disconnecting from AI server');
      if (clientRef.current) {
        clientRef.current.disconnect();
      }
    };
  }, [enabled, clientRef.current, processorRef.current]);

  return {
    isConnected,
    error
  };
};

export default useAiTranscription;
