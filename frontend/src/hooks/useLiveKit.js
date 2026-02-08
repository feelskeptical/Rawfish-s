import { useCallback, useEffect, useRef } from 'react';
import { useRecoilState } from 'recoil';
import { RoomEvent, Track } from 'livekit-client';
import livekitService from '../services/livekitService';
import { meetingService } from '../services/meetingService';
import {
  openViduSessionState,
  localStreamState,
  remoteStreamsState,
  participantsState,
  meetingSessionState,
  mediaDeviceState,
  chatMessagesState,
} from '../store/openViduState';

const LIVEKIT_SERVER_URL = import.meta.env.VITE_OPENVIDU_SERVER_URL || 'ws://localhost:7880';
const MOCK_MODE = false;
const DEBUG_MODE = import.meta.env.MODE === 'development' && false; // Set to true to enable debug logs

export const useLiveKit = () => {
  const [session, setSession] = useRecoilState(openViduSessionState);
  const [localStream, setLocalStream] = useRecoilState(localStreamState);
  const [remoteStreams, setRemoteStreams] = useRecoilState(remoteStreamsState);
  const [participants, setParticipants] = useRecoilState(participantsState);
  const [sessionState, setSessionState] = useRecoilState(meetingSessionState);
  const [mediaDevice, setMediaDevice] = useRecoilState(mediaDeviceState);
  const [chatMessages, setChatMessages] = useRecoilState(chatMessagesState);

  const audioMonitorsRef = useRef(new Map());
  const speakingThresholdRef = useRef(15); // VAD 임계값과 동기화 가능

  /**
   * Parse participant data from LiveKit participant
   * Returns plain object for Recoil state (no LiveKit objects)
   * Note: isMicrophoneEnabled/isCameraEnabled only checks if track is published,
   * we also need to check if track is muted
   */
  const parseParticipant = useCallback((participant, isLocal = false) => {
    const metadata = participant.metadata ? JSON.parse(participant.metadata) : {};

    // Check if audio track is published AND not muted (exclude screen share audio)
    let isMicOn = false;
    if (participant.audioTrackPublications) {
      participant.audioTrackPublications.forEach((pub) => {
        if (pub.track && !pub.isMuted && pub.source !== 'screen_share_audio') {
          isMicOn = true;
        }
      });
    }

    // Check if video track is published AND not muted (exclude screen share)
    let isCameraOn = false;
    if (participant.videoTrackPublications) {
      participant.videoTrackPublications.forEach((pub) => {
        if (pub.track && !pub.isMuted && pub.source !== 'screen_share') {
          isCameraOn = true;
        }
      });
    }

    return {
      id: participant.sid, // Use SID to lookup raw participant from livekitService
      streamId: participant.sid,
      name: participant.identity || metadata.displayName || 'Unknown',
      role: metadata.role || 'participant',
      isMicOn,
      isCameraOn,
      isLocal,
      // ⚠️ DO NOT store raw LiveKit participant here - use livekitService.getParticipantBySid(id)
    };
  }, []);

  /**
   * Start monitoring audio level for speaking detection
   */
  const startAudioMonitoring = useCallback((track, participantId) => {
    if (audioMonitorsRef.current.has(participantId)) {
      audioMonitorsRef.current.get(participantId)();
      audioMonitorsRef.current.delete(participantId);
    }

    let lastSpeakingState = false;
    let lastUpdateTime = 0;
    const THROTTLE_MS = 100; // 100ms마다만 상태 업데이트

    const stopMonitoring = livekitService.monitorAudioLevel(track, (volume) => {
      const isSpeaking = volume > speakingThresholdRef.current;
      const now = Date.now();

      // ✅ 상태가 변경되었고 AND 마지막 업데이트로부터 100ms 이상 지났을 때만 업데이트
      if (isSpeaking !== lastSpeakingState && now - lastUpdateTime > THROTTLE_MS) {
        lastSpeakingState = isSpeaking;
        lastUpdateTime = now;

        queueMicrotask(() => {
          setParticipants((prev) =>
            prev.map((p) => (p.id === participantId ? { ...p, isSpeaking } : p))
          );
        });
      }
    });

    audioMonitorsRef.current.set(participantId, stopMonitoring);
  }, [setParticipants]);

  /**
   * Stop monitoring audio level
   */
  const stopAudioMonitoring = useCallback((participantId) => {
    if (audioMonitorsRef.current.has(participantId)) {
      audioMonitorsRef.current.get(participantId)();
      audioMonitorsRef.current.delete(participantId);
    }
  }, []);

  /**
   * Handle participant connected event
   */
  // Pending participants waiting for tracks (to prevent "ghost" on quick refresh)
  const pendingParticipantsRef = useRef(new Map());

  const handleParticipantConnected = useCallback(
    (participant) => {
      console.log('👥 Participant connected:', {
        identity: participant.identity,
        sid: participant.sid,
        connectionQuality: participant.connectionQuality,
      });

      // Store raw participant in service
      livekitService.participants.set(participant.sid, participant);

      // Cancel any pending timeout for same identity (prevents ghost on quick refresh)
      const existingPending = pendingParticipantsRef.current.get(participant.identity);
      if (existingPending) {
        console.log('🧹 Cancelling previous pending participant:', existingPending.sid);
        clearTimeout(existingPending.timeoutId);
        livekitService.participants.delete(existingPending.sid);
        // Remove from UI if already added
        setParticipants((prev) => prev.filter((p) => p.id !== existingPending.sid));
      }

      // Check if participant already has tracks (camera/mic on)
      const hasVideoTrack = participant.videoTrackPublications?.size > 0;
      const hasAudioTrack = participant.audioTrackPublications?.size > 0;

      if (hasVideoTrack || hasAudioTrack) {
        // Already has tracks, add immediately
        console.log('👥 Participant has tracks, adding immediately');
        const newParticipant = parseParticipant(participant, false);
        setParticipants((prev) => {
          // Remove any ghost with same identity
          const filtered = prev.filter((p) => p.name !== participant.identity || p.isLocal);
          return [...filtered, newParticipant];
        });
        pendingParticipantsRef.current.delete(participant.identity);
      } else {
        // No tracks yet, wait for tracks or timeout
        console.log('⏳ Participant has no tracks, waiting...');
        const timeoutId = setTimeout(() => {
          console.log('⏰ Timeout reached, adding participant:', participant.identity);
          const newParticipant = parseParticipant(participant, false);
          setParticipants((prev) => {
            // Remove any ghost with same identity
            const filtered = prev.filter((p) => p.name !== participant.identity || p.isLocal);
            return [...filtered, newParticipant];
          });
          pendingParticipantsRef.current.delete(participant.identity);
        }, 1500); // Wait 1.5 seconds for tracks (fallback, usually tracks arrive faster)

        pendingParticipantsRef.current.set(participant.identity, {
          sid: participant.sid,
          timeoutId,
          participant,
        });
      }
    },
    [parseParticipant, setParticipants]
  );

  /**
   * Handle participant disconnected event
   */
  const handleParticipantDisconnected = useCallback(
    (participant) => {
      console.log('👋 Participant disconnected:', {
        identity: participant.identity,
        sid: participant.sid,
      });

      stopAudioMonitoring(participant.sid);

      // Remove from service participants map
      livekitService.participants.delete(participant.sid);

      // Clear pending if exists
      const pending = pendingParticipantsRef.current.get(participant.identity);
      if (pending && pending.sid === participant.sid) {
        clearTimeout(pending.timeoutId);
        pendingParticipantsRef.current.delete(participant.identity);
      }

      setParticipants((prev) => prev.filter((p) => p.id !== participant.sid));
    },
    [setParticipants, stopAudioMonitoring]
  );

  /**
   * Handle track subscribed event
   */
  const handleTrackSubscribed = useCallback(
    (track, publication, participant) => {
      // Check if track is muted
      const isMuted = publication.isMuted || track.isMuted;

      console.log('🔔 Track subscribed:', {
        kind: track.kind,
        participant: participant.identity,
        sid: participant.sid,
        trackSid: track.sid,
        isSubscribed: publication.isSubscribed,
        isMuted,
      });

      // Check if this participant is pending (waiting for tracks)
      const pending = pendingParticipantsRef.current.get(participant.identity);
      if (pending && pending.sid === participant.sid) {
        console.log('✅ Pending participant now has tracks, adding to UI:', participant.identity);
        clearTimeout(pending.timeoutId);
        pendingParticipantsRef.current.delete(participant.identity);

        const newParticipant = parseParticipant(participant, false);
        // screen_share_audio는 마이크로 간주하지 않음
        if (track.kind === Track.Kind.Audio && !isMuted && publication.source !== 'screen_share_audio') {
          newParticipant.isMicOn = true;
        }
        if (track.kind === Track.Kind.Video && publication.source !== 'screen_share' && !isMuted) {
          newParticipant.isCameraOn = true;
        }

        setParticipants((prev) => {
          // Remove any ghost with same identity
          const filtered = prev.filter((p) => p.name !== participant.identity || p.isLocal);
          return [...filtered, newParticipant];
        });

        // 마이크 트랙에 대해서만 발화 감지 시작 (screen_share_audio 제외)
        if (track.kind === Track.Kind.Audio && !isMuted && publication.source !== 'screen_share_audio') {
          startAudioMonitoring(track, participant.sid);
        }
        return;
      }

      // Update existing participant state (check muted status)
      setParticipants((prev) =>
        prev.map((p) => {
          if (p.id === participant.sid) {
            return {
              ...p,
              // screen_share_audio는 마이크 상태에 영향 안 줌
              isMicOn: (track.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') ? !isMuted : p.isMicOn,
              // screen_share는 카메라 상태에 영향 안 줌
              isCameraOn: track.kind === Track.Kind.Video && publication.source !== 'screen_share' ? !isMuted : p.isCameraOn,
            };
          }
          return p;
        })
      );

      // 마이크 트랙에 대해서만 발화 감지 시작 (screen_share_audio 제외)
      if (track.kind === Track.Kind.Audio && !isMuted && publication.source !== 'screen_share_audio') {
        startAudioMonitoring(track, participant.sid);
      }
    },
    [parseParticipant, setParticipants, startAudioMonitoring]
  );

  /**
   * Handle track unsubscribed event
   */
  const handleTrackUnsubscribed = useCallback(
    (track, publication, participant) => {
      if (DEBUG_MODE) console.log('Track unsubscribed:', track.kind, participant.identity);

      // 마이크 트랙 unsubscribe 시에만 발화 감지 중지 (screen_share_audio 제외)
      if (track.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') {
        stopAudioMonitoring(participant.sid);
      }

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.id === participant.sid) {
            return {
              ...p,
              // 화면 공유 오디오 트랙은 마이크로 간주하지 않음
              isMicOn: (track.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') ? false : p.isMicOn,
              // 화면 공유 트랙은 카메라로 간주하지 않음
              isCameraOn: track.kind === Track.Kind.Video && publication.source !== 'screen_share' ? false : p.isCameraOn,
            };
          }
          return p;
        })
      );
    },
    [setParticipants, stopAudioMonitoring]
  );

  /**
   * Handle local track published event
   */
  const handleLocalTrackPublished = useCallback(
    (publication) => {
      if (DEBUG_MODE) console.log('Local track published:', publication.kind);

      // 마이크 트랙에 대해서만 발화 감지 시작 (screen_share_audio 제외)
      if (publication.kind === Track.Kind.Audio && publication.track && publication.source !== 'screen_share_audio') {
        const localParticipant = livekitService.getLocalParticipant();
        if (localParticipant) {
          startAudioMonitoring(publication.track, localParticipant.sid);
        }
      }

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.isLocal) {
            return {
              ...p,
              // 화면 공유 오디오 트랙은 마이크로 간주하지 않음
              isMicOn: (publication.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') ? true : p.isMicOn,
              // 화면 공유 트랙은 카메라로 간주하지 않음
              isCameraOn: publication.kind === Track.Kind.Video && publication.source !== 'screen_share' ? true : p.isCameraOn,
            };
          }
          return p;
        })
      );
    },
    [setParticipants, startAudioMonitoring]
  );

  /**
   * Handle local track unpublished event
   */
  const handleLocalTrackUnpublished = useCallback(
    (publication) => {
      if (DEBUG_MODE) console.log('Local track unpublished:', publication.kind);

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.isLocal) {
            return {
              ...p,
              // 화면 공유 오디오 트랙은 마이크로 간주하지 않음
              isMicOn: (publication.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') ? false : p.isMicOn,
              // 화면 공유 트랙은 카메라로 간주하지 않음
              isCameraOn: publication.kind === Track.Kind.Video && publication.source !== 'screen_share' ? false : p.isCameraOn,
            };
          }
          return p;
        })
      );
    },
    [setParticipants]
  );

  /**
   * Handle track muted event (remote or local)
   */
  const handleTrackMuted = useCallback(
    (publication, participant) => {
      console.log('🔇 Track muted:', {
        kind: publication.kind,
        participant: participant.identity,
        sid: participant.sid,
        source: publication.source,
      });

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.id === participant.sid) {
            return {
              ...p,
              // 화면 공유 오디오 트랙은 마이크로 간주하지 않음
              isMicOn: (publication.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') ? false : p.isMicOn,
              isCameraOn: publication.kind === Track.Kind.Video && publication.source !== 'screen_share' ? false : p.isCameraOn,
            };
          }
          return p;
        })
      );

      // 마이크 mute 시에만 발화 감지 중지 (screen_share_audio mute는 무시)
      if (publication.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') {
        stopAudioMonitoring(participant.sid);
      }
    },
    [setParticipants, stopAudioMonitoring]
  );

  /**
   * Handle track unmuted event (remote or local)
   */
  const handleTrackUnmuted = useCallback(
    (publication, participant) => {
      console.log('🔊 Track unmuted:', {
        kind: publication.kind,
        participant: participant.identity,
        sid: participant.sid,
        source: publication.source,
      });

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.id === participant.sid) {
            return {
              ...p,
              // 화면 공유 오디오 트랙은 마이크로 간주하지 않음
              isMicOn: (publication.kind === Track.Kind.Audio && publication.source !== 'screen_share_audio') ? true : p.isMicOn,
              isCameraOn: publication.kind === Track.Kind.Video && publication.source !== 'screen_share' ? true : p.isCameraOn,
            };
          }
          return p;
        })
      );

      // 마이크 unmute 시에만 발화 감지 시작 (screen_share_audio 제외)
      if (publication.kind === Track.Kind.Audio && publication.track && publication.source !== 'screen_share_audio') {
        startAudioMonitoring(publication.track, participant.sid);
      }
    },
    [setParticipants, startAudioMonitoring]
  );

  /**
   * Handle data received event (for chat messages via Data Channel)
   */
  const handleDataReceived = useCallback(
    (payload, participant) => {
      try {
        const text = new TextDecoder().decode(payload);
        const data = JSON.parse(text);
        if (data.type === 'chat') {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `${data.timestamp}-${participant?.identity || 'unknown'}`,
              sender: data.sender,
              message: data.message,
              timestamp: data.timestamp,
              isLocal: false,
            },
          ]);
        }
      } catch (e) {
        // Ignore non-chat data
      }
    },
    [setChatMessages]
  );

  /**
   * Send chat message via Data Channel
   */
  const sendChatMessage = useCallback(
    async (text) => {
      const localParticipant = livekitService.getLocalParticipant();
      const senderName = localParticipant?.identity || 'Unknown';
      const timestamp = Date.now();

      // Add to local state immediately
      setChatMessages((prev) => [
        ...prev,
        {
          id: `${timestamp}-local`,
          sender: senderName,
          message: text,
          timestamp,
          isLocal: true,
        },
      ]);

      // Send via Data Channel
      await livekitService.sendChatMessage(text, senderName);
    },
    [setChatMessages]
  );

  /**
   * Handle disconnected event
   */
  const handleDisconnected = useCallback(() => {
    if (DEBUG_MODE) console.log('Disconnected from room');

    // Clear all audio monitors
    audioMonitorsRef.current.forEach((stopFn) => stopFn());
    audioMonitorsRef.current.clear();

    setParticipants([]);
    setChatMessages([]);
    setSessionState({
      isConnected: false,
      meetingCode: null,
      nickname: null,
    });
  }, [setParticipants, setChatMessages, setSessionState]);

  /**
   * Connect to LiveKit room
   */
  const connectToLiveKitRoom = useCallback(
    async (token, videoEnabled, audioEnabled, videoDeviceId = null, audioDeviceId = null) => {
      try {
        console.log('🔌 [useLiveKit] connectToLiveKitRoom called:', {
          videoEnabled,
          audioEnabled,
          videoDeviceId,
          audioDeviceId,
          tokenPresent: !!token,
        });

        // Update media device state with initial values
        setMediaDevice((prev) => ({
          ...prev,
          audioEnabled,
          videoEnabled,
          videoDeviceId: videoDeviceId || prev.videoDeviceId,
          audioDeviceId: audioDeviceId || prev.audioDeviceId,
        }));
        console.log('🔌 [useLiveKit] mediaDevice state updated:', { audioEnabled, videoEnabled, videoDeviceId, audioDeviceId });

        // Connect to room
        const room = await livekitService.connectToRoom(LIVEKIT_SERVER_URL, token);

        // Register event handlers
        livekitService.registerEventHandlers({
          participantConnected: handleParticipantConnected,
          participantDisconnected: handleParticipantDisconnected,
          trackSubscribed: handleTrackSubscribed,
          trackUnsubscribed: handleTrackUnsubscribed,
          localTrackPublished: handleLocalTrackPublished,
          localTrackUnpublished: handleLocalTrackUnpublished,
          trackMuted: handleTrackMuted,
          trackUnmuted: handleTrackUnmuted,
          disconnected: handleDisconnected,
          dataReceived: handleDataReceived,
        });

        // Create and publish local tracks - use passed deviceId directly (not from state)
        const { actualVideoDeviceId, actualAudioDeviceId } = await livekitService.createAndPublishLocalTracks(
          audioEnabled,
          videoEnabled,
          audioDeviceId || mediaDevice.audioDeviceId,
          videoDeviceId || mediaDevice.videoDeviceId
        );

        // 실제 사용된 장치 ID로 state 업데이트
        if (actualVideoDeviceId || actualAudioDeviceId) {
          setMediaDevice((prev) => ({
            ...prev,
            videoDeviceId: actualVideoDeviceId || prev.videoDeviceId,
            audioDeviceId: actualAudioDeviceId || prev.audioDeviceId,
          }));
        }

        // Add local participant with correct initial state
        const localParticipant = parseParticipant(room.localParticipant, true);
        // Override with actual enabled states (parseParticipant might return false before tracks are published)
        localParticipant.isMicOn = audioEnabled;
        localParticipant.isCameraOn = videoEnabled;
        setParticipants([localParticipant]);

        // Add existing remote participants and process their existing tracks
        room.remoteParticipants.forEach((participant) => {
          if (DEBUG_MODE) {
            console.log(`Processing existing participant: ${participant.identity}`);
            console.log('📊 Participant object:', {
              sid: participant.sid,
              identity: participant.identity,
              isMicrophoneEnabled: participant.isMicrophoneEnabled,
              isCameraEnabled: participant.isCameraEnabled,
              videoTrackPublications: participant.videoTrackPublications,
              audioTrackPublications: participant.audioTrackPublications,
              trackPublications: participant.trackPublications,
            });
          }

          // Store participant in service
          livekitService.participants.set(participant.sid, participant);

          const remoteParticipant = parseParticipant(participant, false);

          // Process existing video tracks (화면 공유 트랙 제외, muted 상태 확인)
          if (participant.videoTrackPublications) {
            participant.videoTrackPublications.forEach((publication) => {
              if (publication.isSubscribed && publication.track && publication.source !== 'screen_share' && !publication.isMuted) {
                remoteParticipant.isCameraOn = true;
              }
            });
          }

          // Process existing audio tracks (screen_share_audio 제외, muted 상태 확인)
          if (participant.audioTrackPublications) {
            participant.audioTrackPublications.forEach((publication) => {
              if (publication.isSubscribed && publication.track && !publication.isMuted && publication.source !== 'screen_share_audio') {
                remoteParticipant.isMicOn = true;
                // Start audio monitoring for speaking detection
                startAudioMonitoring(publication.track, participant.sid);
              }
            });
          }

          setParticipants((prev) => [...prev, remoteParticipant]);
        });

        console.log('✅ Connected to meeting room');
      } catch (error) {
        console.error('❌ Error connecting to LiveKit room:', error);
        throw error;
      }
    },
    [
      handleParticipantConnected,
      handleParticipantDisconnected,
      handleTrackSubscribed,
      handleTrackUnsubscribed,
      handleLocalTrackPublished,
      handleLocalTrackUnpublished,
      handleTrackMuted,
      handleTrackUnmuted,
      handleDisconnected,
      handleDataReceived,
      parseParticipant,
      setParticipants,
      mediaDevice.audioDeviceId,
      mediaDevice.videoDeviceId,
      setMediaDevice,
      startAudioMonitoring,
    ]
  );

  /**
   * Mock join session (for testing without backend)
   */
  const joinSessionMock = useCallback(
    async (meetingCode, nickname, videoEnabled, audioEnabled) => {
      console.log('🎭 MOCK MODE: Simulating session join...');

      // Simulate connection delay
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Create mock local participant
      const mockLocalParticipant = {
        id: 'local-' + Date.now(),
        streamId: 'stream-local',
        name: nickname,
        role: 'host',
        isMicOn: audioEnabled,
        isCameraOn: videoEnabled,
        isLocal: true,
        isSpeaking: false,
      };

      setParticipants([mockLocalParticipant]);

      setSessionState({
        isConnected: true,
        meetingCode,
        nickname,
      });

      // Simulate another participant joining after 2 seconds
      setTimeout(() => {
        const mockRemoteParticipant = {
          id: 'remote-' + Date.now(),
          streamId: 'stream-remote',
          name: 'Test Participant',
          role: 'participant',
          isMicOn: true,
          isCameraOn: true,
          isLocal: false,
          isSpeaking: false,
        };

        setParticipants((prev) => [...prev, mockRemoteParticipant]);
      }, 2000);

      console.log('✅ MOCK: Session joined successfully');
    },
    [setParticipants, setSessionState]
  );

  /**
   * Join session (create or join meeting)
   */
  const joinSession = useCallback(
    async (meetingCode, nickname, videoEnabled, audioEnabled, existingToken, videoDeviceId = null, audioDeviceId = null) => {
      try {
        console.log('🚀 [useLiveKit] joinSession called:', {
          meetingCode,
          nickname,
          videoEnabled,
          audioEnabled,
          hasExistingToken: !!existingToken,
          videoDeviceId,
          audioDeviceId,
        });

        // Set initial device IDs before connecting
        if (videoDeviceId || audioDeviceId) {
          setMediaDevice((prev) => ({
            ...prev,
            videoDeviceId: videoDeviceId || prev.videoDeviceId,
            audioDeviceId: audioDeviceId || prev.audioDeviceId,
          }));
        }

        if (MOCK_MODE) {
          return await joinSessionMock(meetingCode, nickname, videoEnabled, audioEnabled);
        }

        let token = existingToken;
        let joinCode = meetingCode;

        // If no token provided, this is external participant joining
        if (!token) {
          console.log('🔗 Joining as external participant...');
          const meetingData = await meetingService.joinMeeting(meetingCode, nickname);
          // meetingData response: { meetingId, token, userId }
          token = meetingData.token;
          // joinCode remains the same as meetingCode
        }

        // Connect to LiveKit session with device IDs
        await connectToLiveKitRoom(token, videoEnabled, audioEnabled, videoDeviceId, audioDeviceId);

        // Update session state
        setSessionState({
          isConnected: true,
          meetingCode: joinCode,
          nickname,
        });
      } catch (error) {
        console.error('❌ Error joining session:', error);
        throw error;
      }
    },
    [connectToLiveKitRoom, joinSessionMock, setSessionState, setMediaDevice]
  );

  /**
   * Leave session
   */
  const leaveSession = useCallback(
    async (meetingCode) => {
      try {
        console.log('Leaving session...');

        if (MOCK_MODE) {
          setParticipants([]);
          setSessionState({
            isConnected: false,
            meetingCode: null,
            nickname: null,
          });
          return;
        }

        // Clear all audio monitors
        audioMonitorsRef.current.forEach((stopFn) => stopFn());
        audioMonitorsRef.current.clear();

        // Disconnect from LiveKit room
        await livekitService.disconnect();

        setParticipants([]);
        setChatMessages([]);
        setSessionState({
          isConnected: false,
          meetingCode: null,
          nickname: null,
        });

        console.log('Left session successfully');
      } catch (error) {
        console.error('Error leaving session:', error);
      }
    },
    [setParticipants, setChatMessages, setSessionState]
  );

  /**
   * Toggle microphone
   */
  const toggleMicrophone = useCallback(
    async (enabled) => {
      try {
        if (MOCK_MODE) {
          setParticipants((prev) =>
            prev.map((p) => (p.isLocal ? { ...p, isMicOn: enabled } : p))
          );
          setMediaDevice((prev) => ({ ...prev, audioEnabled: enabled }));
          return;
        }

        await livekitService.toggleMicrophone(enabled, mediaDevice.audioDeviceId);

        setParticipants((prev) =>
          prev.map((p) => (p.isLocal ? { ...p, isMicOn: enabled } : p))
        );

        setMediaDevice((prev) => ({ ...prev, audioEnabled: enabled }));
      } catch (error) {
        console.error('❌ Error toggling microphone:', error);
        throw error;
      }
    },
    [mediaDevice.audioDeviceId, setMediaDevice, setParticipants]
  );

  /**
   * Toggle camera
   */
  const toggleCamera = useCallback(
    async (enabled) => {
      try {
        if (MOCK_MODE) {
          setParticipants((prev) =>
            prev.map((p) => (p.isLocal ? { ...p, isCameraOn: enabled } : p))
          );
          setMediaDevice((prev) => ({ ...prev, videoEnabled: enabled }));
          return;
        }

        await livekitService.toggleCamera(enabled, mediaDevice.videoDeviceId);

        setParticipants((prev) =>
          prev.map((p) => (p.isLocal ? { ...p, isCameraOn: enabled } : p))
        );

        setMediaDevice((prev) => ({ ...prev, videoEnabled: enabled }));
      } catch (error) {
        console.error('❌ Error toggling camera:', error);
        throw error;
      }
    },
    [mediaDevice.videoDeviceId, setMediaDevice, setParticipants]
  );

  /**
   * Get available devices
   */
  const getDevices = useCallback(async () => {
    try {
      const devices = await livekitService.getDevices();
      return devices;
    } catch (error) {
      console.error('Error getting devices:', error);
      return { videoDevices: [], audioDevices: [] };
    }
  }, []);

  /**
   * Switch video device
   */
  const switchVideoDevice = useCallback(
    async (deviceId) => {
      try {
        if (MOCK_MODE) {
          setMediaDevice((prev) => ({ ...prev, videoDeviceId: deviceId }));
          return;
        }

        await livekitService.switchVideoDevice(deviceId);
        setMediaDevice((prev) => ({ ...prev, videoDeviceId: deviceId }));
      } catch (error) {
        console.error('Error switching video device:', error);
        throw error;
      }
    },
    [setMediaDevice]
  );

  /**
   * Switch audio device
   */
  const switchAudioDevice = useCallback(
    async (deviceId) => {
      try {
        if (MOCK_MODE) {
          setMediaDevice((prev) => ({ ...prev, audioDeviceId: deviceId }));
          return;
        }

        await livekitService.switchAudioDevice(deviceId);
        setMediaDevice((prev) => ({ ...prev, audioDeviceId: deviceId }));
      } catch (error) {
        console.error('Error switching audio device:', error);
        throw error;
      }
    },
    [setMediaDevice]
  );

  /**
   * Toggle screen sharing
   */
  const toggleScreenShare = useCallback(
    async (enabled) => {
      try {
        if (MOCK_MODE) {
          return true;
        }

        const success = await livekitService.toggleScreenShare(enabled);

        // 화면 공유 토글 후 마이크/카메라 상태 재동기화
        // (ensureCameraAndMicPublished에서 트랙이 복구될 수 있으므로)
        if (success !== false) {
          const audioTrack = livekitService.getLocalAudioTrack();
          const videoTrack = livekitService.getLocalVideoTrack();
          const isMicOn = !!audioTrack && audioTrack.mediaStreamTrack?.readyState === 'live';
          const isCameraOn = !!videoTrack && videoTrack.mediaStreamTrack?.readyState === 'live';

          setMediaDevice((prev) => ({
            ...prev,
            audioEnabled: isMicOn,
            videoEnabled: isCameraOn,
          }));
          setParticipants((prev) =>
            prev.map((p) => (p.isLocal ? { ...p, isMicOn, isCameraOn } : p))
          );
        }

        return success;
      } catch (error) {
        console.error('❌ Error toggling screen share:', error);
        throw error;
      }
    },
    [setMediaDevice, setParticipants]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioMonitorsRef.current.forEach((stopFn) => stopFn());
      audioMonitorsRef.current.clear();
    };
  }, []);

  /**
   * 음성 감지 임계값 설정 (VAD와 동기화용)
   * @param {number} threshold - 새 임계값 (0-100)
   */
  const setSpeakingThreshold = useCallback((threshold) => {
    speakingThresholdRef.current = Math.max(0, Math.min(100, threshold));
    console.log('[useLiveKit] Speaking threshold updated:', speakingThresholdRef.current);
  }, []);

  return {
    participants,
    sessionState,
    mediaDevice,
    chatMessages,
    joinSession,
    leaveSession,
    toggleMicrophone,
    toggleCamera,
    toggleScreenShare,
    getDevices,
    switchVideoDevice,
    switchAudioDevice,
    setSpeakingThreshold,
    sendChatMessage,
  };
};
