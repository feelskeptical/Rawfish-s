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

  const audioMonitorsRef = useRef(new Map());

  /**
   * Parse participant data from LiveKit participant
   * Returns plain object for Recoil state (no LiveKit objects)
   */
  const parseParticipant = useCallback((participant, isLocal = false) => {
    const metadata = participant.metadata ? JSON.parse(participant.metadata) : {};

    return {
      id: participant.sid, // Use SID to lookup raw participant from livekitService
      streamId: participant.sid,
      name: participant.identity || metadata.displayName || 'Unknown',
      role: metadata.role || 'participant',
      isMicOn: participant.isMicrophoneEnabled,
      isCameraOn: participant.isCameraEnabled,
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
      const isSpeaking = volume > 15;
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
  const handleParticipantConnected = useCallback(
    (participant) => {
      console.log('👥 Participant connected:', {
        identity: participant.identity,
        sid: participant.sid,
        videoTrackPublications: participant.videoTrackPublications,
        audioTrackPublications: participant.audioTrackPublications,
      });

      // Store raw participant in service
      livekitService.participants.set(participant.sid, participant);

      const newParticipant = parseParticipant(participant, false);
      setParticipants((prev) => [...prev, newParticipant]);
    },
    [parseParticipant, setParticipants]
  );

  /**
   * Handle participant disconnected event
   */
  const handleParticipantDisconnected = useCallback(
    (participant) => {
      if (DEBUG_MODE) console.log('Participant disconnected:', participant.identity);

      stopAudioMonitoring(participant.sid);

      // Remove from service participants map
      livekitService.participants.delete(participant.sid);

      setParticipants((prev) => prev.filter((p) => p.id !== participant.sid));
    },
    [setParticipants, stopAudioMonitoring]
  );

  /**
   * Handle track subscribed event
   */
  const handleTrackSubscribed = useCallback(
    (track, publication, participant) => {
      console.log('🔔 Track subscribed:', {
        kind: track.kind,
        participant: participant.identity,
        sid: participant.sid,
        trackSid: track.sid,
        isSubscribed: publication.isSubscribed,
      });

      // Update participant state
      setParticipants((prev) =>
        prev.map((p) => {
          if (p.id === participant.sid) {
            return {
              ...p,
              isMicOn: track.kind === Track.Kind.Audio ? true : p.isMicOn,
              // 화면 공유 트랙은 카메라로 간주하지 않음
              isCameraOn: track.kind === Track.Kind.Video && publication.source !== 'screen_share' ? true : p.isCameraOn,
            };
          }
          return p;
        })
      );

      // Start audio monitoring for audio tracks
      if (track.kind === Track.Kind.Audio) {
        startAudioMonitoring(track, participant.sid);
      }
    },
    [setParticipants, startAudioMonitoring]
  );

  /**
   * Handle track unsubscribed event
   */
  const handleTrackUnsubscribed = useCallback(
    (track, publication, participant) => {
      if (DEBUG_MODE) console.log('Track unsubscribed:', track.kind, participant.identity);

      if (track.kind === Track.Kind.Audio) {
        stopAudioMonitoring(participant.sid);
      }

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.id === participant.sid) {
            return {
              ...p,
              isMicOn: track.kind === Track.Kind.Audio ? false : p.isMicOn,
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

      // Start audio monitoring for local audio track
      if (publication.kind === Track.Kind.Audio && publication.track) {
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
              isMicOn: publication.kind === Track.Kind.Audio ? true : p.isMicOn,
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
              isMicOn: publication.kind === Track.Kind.Audio ? false : p.isMicOn,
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
   * Handle disconnected event
   */
  const handleDisconnected = useCallback(() => {
    if (DEBUG_MODE) console.log('Disconnected from room');

    // Clear all audio monitors
    audioMonitorsRef.current.forEach((stopFn) => stopFn());
    audioMonitorsRef.current.clear();

    setParticipants([]);
    setSessionState({
      isConnected: false,
      meetingCode: null,
      nickname: null,
    });
  }, [setParticipants, setSessionState]);

  /**
   * Connect to LiveKit room
   */
  const connectToLiveKitRoom = useCallback(
    async (token, videoEnabled, audioEnabled) => {
      try {
        // Update media device state with initial values
        setMediaDevice((prev) => ({
          ...prev,
          audioEnabled,
          videoEnabled,
        }));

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
          disconnected: handleDisconnected,
        });

        // Create and publish local tracks
        await livekitService.createAndPublishLocalTracks(
          audioEnabled,
          videoEnabled,
          mediaDevice.selectedAudioDevice,
          mediaDevice.selectedVideoDevice
        );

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

          // Process existing video tracks (화면 공유 트랙 제외)
          if (participant.videoTrackPublications) {
            participant.videoTrackPublications.forEach((publication) => {
              if (publication.isSubscribed && publication.track && publication.source !== 'screen_share') {
                remoteParticipant.isCameraOn = true;
              }
            });
          }

          // Process existing audio tracks
          if (participant.audioTrackPublications) {
            participant.audioTrackPublications.forEach((publication) => {
              if (publication.isSubscribed && publication.track) {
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
      handleDisconnected,
      parseParticipant,
      setParticipants,
      mediaDevice.selectedAudioDevice,
      mediaDevice.selectedVideoDevice,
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
    async (meetingCode, nickname, videoEnabled, audioEnabled, existingToken) => {
      try {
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

        // Connect to LiveKit session
        await connectToLiveKitRoom(token, videoEnabled, audioEnabled);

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
    [connectToLiveKitRoom, joinSessionMock, setSessionState]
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
    [setParticipants, setSessionState]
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

        await livekitService.toggleMicrophone(enabled, mediaDevice.selectedAudioDevice);

        setParticipants((prev) =>
          prev.map((p) => (p.isLocal ? { ...p, isMicOn: enabled } : p))
        );

        setMediaDevice((prev) => ({ ...prev, audioEnabled: enabled }));
      } catch (error) {
        console.error('❌ Error toggling microphone:', error);
        throw error;
      }
    },
    [mediaDevice.selectedAudioDevice, setMediaDevice, setParticipants]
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

        await livekitService.toggleCamera(enabled, mediaDevice.selectedVideoDevice);

        setParticipants((prev) =>
          prev.map((p) => (p.isLocal ? { ...p, isCameraOn: enabled } : p))
        );

        setMediaDevice((prev) => ({ ...prev, videoEnabled: enabled }));
      } catch (error) {
        console.error('❌ Error toggling camera:', error);
        throw error;
      }
    },
    [mediaDevice.selectedVideoDevice, setMediaDevice, setParticipants]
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
          setMediaDevice((prev) => ({ ...prev, selectedVideoDevice: deviceId }));
          return;
        }

        await livekitService.switchVideoDevice(deviceId);
        setMediaDevice((prev) => ({ ...prev, selectedVideoDevice: deviceId }));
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
          setMediaDevice((prev) => ({ ...prev, selectedAudioDevice: deviceId }));
          return;
        }

        await livekitService.switchAudioDevice(deviceId);
        setMediaDevice((prev) => ({ ...prev, selectedAudioDevice: deviceId }));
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
        return success;
      } catch (error) {
        console.error('❌ Error toggling screen share:', error);
        throw error;
      }
    },
    []
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioMonitorsRef.current.forEach((stopFn) => stopFn());
      audioMonitorsRef.current.clear();
    };
  }, []);

  return {
    participants,
    sessionState,
    mediaDevice,
    joinSession,
    leaveSession,
    toggleMicrophone,
    toggleCamera,
    toggleScreenShare,
    getDevices,
    switchVideoDevice,
    switchAudioDevice,
  };
};
