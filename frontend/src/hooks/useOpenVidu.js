import { useCallback, useEffect, useRef } from 'react';
import { useRecoilState } from 'recoil';
import openViduService from '../services/openViduService';
import { meetingService } from '../services/meetingService';
import {
  openViduSessionState,
  localStreamState,
  remoteStreamsState,
  participantsState,
  meetingSessionState,
  mediaDeviceState,
} from '../store/openViduState';

export const useOpenVidu = () => {
  const [session, setSession] = useRecoilState(openViduSessionState);
  const [localStream, setLocalStream] = useRecoilState(localStreamState);
  const [remoteStreams, setRemoteStreams] = useRecoilState(remoteStreamsState);
  const [participants, setParticipants] = useRecoilState(participantsState);
  const [sessionState, setSessionState] = useRecoilState(meetingSessionState);
  const [mediaDevice, setMediaDevice] = useRecoilState(mediaDeviceState);

  const audioMonitorsRef = useRef(new Map()); // Store audio monitoring cleanup functions

  /**
   * Parse participant data from OpenVidu stream
   */
  const parseParticipant = useCallback((streamManager, isLocal = false) => {
    const stream = streamManager.stream;
    const connection = stream.connection;

    let connectionData = {
      displayName: 'Unknown',
      userId: null,
      role: 'participant',
      isGuest: true,
    };

    try {
      if (connection.data) {
        connectionData = JSON.parse(connection.data);
      }
    } catch (error) {
      console.error('Error parsing connection data:', error);
    }

    return {
      id: connection.connectionId,
      streamId: stream.streamId,
      name: connectionData.displayName || 'Unknown',
      role: connectionData.role || 'participant',
      isMicOn: stream.audioActive,
      isCameraOn: stream.videoActive,
      isLocal,
      streamManager,
    };
  }, []);

  /**
   * Start monitoring audio level for speaking detection
   */
  const startAudioMonitoring = useCallback((streamManager, participantId) => {
    // Stop existing monitor if any
    if (audioMonitorsRef.current.has(participantId)) {
      audioMonitorsRef.current.get(participantId)();
      audioMonitorsRef.current.delete(participantId);
    }

    // Start new monitor
    const stopMonitoring = openViduService.monitorAudioLevel(
      streamManager,
      (volume) => {
        const isSpeaking = volume > 15; // Threshold for speaking detection

        setParticipants((prev) =>
          prev.map((p) =>
            p.id === participantId ? { ...p, isSpeaking } : p
          )
        );
      }
    );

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
   * Handle stream created event
   */
  const handleStreamCreated = useCallback(
    (event) => {
      console.log('Stream created:', event.stream);

      const subscriber = session.subscribe(event.stream, undefined);
      setRemoteStreams((prev) => [...prev, subscriber]);

      const participant = parseParticipant(subscriber, false);
      setParticipants((prev) => [...prev, participant]);

      // Start audio monitoring for speaking detection
      if (participant.isMicOn) {
        startAudioMonitoring(subscriber, participant.id);
      }
    },
    [session, parseParticipant, setRemoteStreams, setParticipants, startAudioMonitoring]
  );

  /**
   * Handle stream destroyed event
   */
  const handleStreamDestroyed = useCallback(
    (event) => {
      console.log('Stream destroyed:', event.stream);

      const streamId = event.stream.streamId;
      const connectionId = event.stream.connection.connectionId;

      // Stop audio monitoring
      stopAudioMonitoring(connectionId);

      setRemoteStreams((prev) =>
        prev.filter((s) => s.stream.streamId !== streamId)
      );

      setParticipants((prev) =>
        prev.filter((p) => p.streamId !== streamId)
      );
    },
    [setRemoteStreams, setParticipants, stopAudioMonitoring]
  );

  /**
   * Handle session disconnected event
   */
  const handleSessionDisconnected = useCallback(
    (event) => {
      console.log('Session disconnected:', event);

      let errorMessage = 'Session disconnected';

      // Determine reason for disconnection
      if (event.reason === 'networkDisconnect') {
        errorMessage = 'Network connection lost. Please check your internet connection.';
      } else if (event.reason === 'sessionClosedByServer') {
        errorMessage = 'Meeting ended by host.';
      } else if (event.reason === 'disconnect') {
        errorMessage = 'You have been disconnected from the meeting.';
      }

      setSessionState({
        isConnected: false,
        isConnecting: false,
        sessionId: null,
        error: errorMessage,
      });

      setRemoteStreams([]);
      setParticipants([]);
    },
    [setSessionState, setRemoteStreams, setParticipants]
  );

  /**
   * Handle exception event
   */
  const handleException = useCallback(
    (event) => {
      console.error('OpenVidu exception:', event);

      setSessionState((prev) => ({
        ...prev,
        error: event.message || 'Unknown error occurred',
      }));
    },
    [setSessionState]
  );

  /**
   * Handle stream property changed event (audio/video toggle)
   */
  const handleStreamPropertyChanged = useCallback(
    (event) => {
      const changedProperty = event.changedProperty;
      const stream = event.stream;
      const newValue = event.newValue;

      console.log('Stream property changed:', changedProperty, newValue);

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.streamId === stream.streamId) {
            if (changedProperty === 'audioActive') {
              // Handle audio state change
              if (!newValue) {
                // Audio turned off, stop monitoring
                stopAudioMonitoring(p.id);
              } else {
                // Audio turned on, start monitoring
                startAudioMonitoring(p.streamManager, p.id);
              }
              return { ...p, isMicOn: newValue, isSpeaking: false };
            } else if (changedProperty === 'videoActive') {
              return { ...p, isCameraOn: newValue };
            }
          }
          return p;
        })
      );
    },
    [setParticipants, startAudioMonitoring, stopAudioMonitoring]
  );

  /**
   * Join OpenVidu session in MOCK mode (local only, no backend)
   */
  const joinSessionMock = useCallback(
    async (nickname, videoEnabled, audioEnabled) => {
      try {
        console.log('[MOCK MODE] Starting local media only...');

        // Get local media stream without OpenVidu
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoEnabled,
          audio: audioEnabled,
        });

        // Create mock publisher-like object
        const mockPublisher = {
          stream: {
            getMediaStream: () => stream,
            streamId: 'local-mock-stream',
            connection: {
              connectionId: 'local-mock-connection',
              data: JSON.stringify({
                displayName: nickname,
                role: 'participant',
                isGuest: true,
              }),
            },
            audioActive: audioEnabled,
            videoActive: videoEnabled,
          },
          addVideoElement: (videoElement) => {
            if (videoElement && stream) {
              videoElement.srcObject = stream;
            }
          },
          publishAudio: (enabled) => {
            stream.getAudioTracks().forEach((track) => {
              track.enabled = enabled;
            });
          },
          publishVideo: (enabled) => {
            stream.getVideoTracks().forEach((track) => {
              track.enabled = enabled;
            });
          },
        };

        setLocalStream(mockPublisher);

        // Create local participant
        const localParticipant = {
          id: 'local-mock-connection',
          streamId: 'local-mock-stream',
          name: nickname,
          role: 'participant',
          isMicOn: audioEnabled,
          isCameraOn: videoEnabled,
          isLocal: true,
          isSpeaking: false,
          streamManager: mockPublisher,
        };

        setParticipants([localParticipant]);

        // Start audio monitoring if enabled
        if (audioEnabled) {
          startAudioMonitoring(mockPublisher, localParticipant.id);
        }

        setMediaDevice({
          audioEnabled,
          videoEnabled,
          audioDeviceId: null,
          videoDeviceId: null,
        });

        setSessionState({
          isConnected: true,
          isConnecting: false,
          sessionId: 'mock-session',
          error: null,
        });

        console.log('[MOCK MODE] Local media initialized successfully');
      } catch (error) {
        console.error('[MOCK MODE] Error initializing local media:', error);

        let errorMessage = error.message || 'Failed to access camera/microphone';

        if (error.name === 'NotAllowedError') {
          errorMessage = 'Camera or microphone access denied. Please grant permissions.';
        } else if (error.name === 'NotFoundError') {
          errorMessage = 'No camera or microphone found.';
        }

        setSessionState({
          isConnected: false,
          isConnecting: false,
          sessionId: null,
          error: errorMessage,
        });

        throw error;
      }
    },
    [setLocalStream, setParticipants, setMediaDevice, setSessionState, startAudioMonitoring]
  );

  /**
   * Join OpenVidu session
   */
  const joinSession = useCallback(
    async (meetingCode, nickname, videoEnabled = true, audioEnabled = true) => {
      // Check if MOCK_MODE is enabled
      const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';

      if (isMockMode) {
        console.log('[MOCK MODE] Enabled - Using local media only');
        return joinSessionMock(nickname, videoEnabled, audioEnabled);
      }

      try {
        setSessionState({
          isConnected: false,
          isConnecting: true,
          sessionId: null,
          error: null,
        });

        // Create OpenVidu session
        let sessionData;
        try {
          sessionData = await meetingService.createOpenViduSession(meetingCode);
        } catch (error) {
          if (error.response?.status === 404) {
            throw new Error('Meeting not found. Please check the meeting code.');
          } else if (error.response?.status === 401) {
            throw new Error('Unauthorized. Please log in again.');
          }
          throw new Error('Failed to create session. Please try again.');
        }

        const { sessionId } = sessionData;

        // Get OpenVidu token
        let tokenData;
        try {
          tokenData = await meetingService.getOpenViduToken(
            meetingCode,
            nickname,
            sessionId
          );
        } catch (error) {
          if (error.response?.status === 401) {
            throw new Error('Token expired. Please rejoin the meeting.');
          }
          throw new Error('Failed to get connection token. Please try again.');
        }

        const { token } = tokenData;

        // Initialize OpenVidu
        openViduService.initializeOpenVidu();

        // Connect to session with event handlers
        const ovSession = await openViduService.connectToSession(token, {
          streamCreated: handleStreamCreated,
          streamDestroyed: handleStreamDestroyed,
          sessionDisconnected: handleSessionDisconnected,
          exception: handleException,
        });

        // Add stream property changed listener
        ovSession.on('streamPropertyChanged', handleStreamPropertyChanged);

        setSession(ovSession);

        // Initialize local publisher
        let publisher;
        try {
          publisher = await openViduService.initPublisher(undefined, {
            audioSource: undefined,
            videoSource: undefined,
            publishAudio: audioEnabled,
            publishVideo: videoEnabled,
            resolution: '640x480',
            frameRate: 30,
            insertMode: 'APPEND',
            mirror: true,
          });
        } catch (error) {
          // Handle camera/microphone permission errors
          if (error.name === 'DEVICE_ACCESS_DENIED') {
            throw new Error(
              'Camera or microphone access denied. Please grant permissions and try again.'
            );
          } else if (error.name === 'DEVICE_ALREADY_IN_USE') {
            throw new Error(
              'Camera or microphone is already in use. Please close other applications and try again.'
            );
          } else if (error.name === 'NO_INPUT_SOURCE_SET') {
            throw new Error(
              'No camera or microphone found. Please check your device settings.'
            );
          }
          throw new Error('Failed to initialize camera/microphone. Please try again.');
        }

        // Publish stream
        await openViduService.publish(publisher);

        setLocalStream(publisher);

        // Add local participant
        const localParticipant = parseParticipant(publisher, true);
        setParticipants([localParticipant]);

        // Start audio monitoring for local participant
        if (audioEnabled) {
          startAudioMonitoring(publisher, localParticipant.id);
        }

        // Update media device state
        setMediaDevice({
          audioEnabled,
          videoEnabled,
          audioDeviceId: null,
          videoDeviceId: null,
        });

        // Update session state
        setSessionState({
          isConnected: true,
          isConnecting: false,
          sessionId,
          error: null,
        });

        console.log('Successfully joined session');
      } catch (error) {
        console.error('Error joining session:', error);

        let errorMessage = error.message || 'Failed to join session';

        // Handle network errors
        if (!navigator.onLine) {
          errorMessage = 'No internet connection. Please check your network and try again.';
        }

        setSessionState({
          isConnected: false,
          isConnecting: false,
          sessionId: null,
          error: errorMessage,
        });

        throw error;
      }
    },
    [
      setSession,
      setLocalStream,
      setParticipants,
      setSessionState,
      setMediaDevice,
      parseParticipant,
      handleStreamCreated,
      handleStreamDestroyed,
      handleSessionDisconnected,
      handleException,
      handleStreamPropertyChanged,
    ]
  );

  /**
   * Leave OpenVidu session
   */
  const leaveSession = useCallback(
    async (meetingCode) => {
      try {
        // Stop all audio monitoring
        audioMonitorsRef.current.forEach((stopFn) => stopFn());
        audioMonitorsRef.current.clear();

        const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';

        if (isMockMode) {
          // Stop local media tracks
          if (localStream && localStream.stream) {
            const stream = localStream.stream.getMediaStream();
            stream.getTracks().forEach((track) => track.stop());
          }
          console.log('[MOCK MODE] Stopped local media');
        } else {
          // Disconnect from OpenVidu
          openViduService.disconnect();

          // Notify backend
          if (meetingCode) {
            await meetingService.leaveSession(meetingCode);
          }
        }

        // Reset states
        setSession(null);
        setLocalStream(null);
        setRemoteStreams([]);
        setParticipants([]);
        setSessionState({
          isConnected: false,
          isConnecting: false,
          sessionId: null,
          error: null,
        });

        console.log('Successfully left session');
      } catch (error) {
        console.error('Error leaving session:', error);
      }
    },
    [
      localStream,
      setSession,
      setLocalStream,
      setRemoteStreams,
      setParticipants,
      setSessionState,
    ]
  );

  /**
   * Toggle microphone
   */
  const toggleMicrophone = useCallback(
    (enabled) => {
      // Check if in mock mode
      const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';

      if (isMockMode && localStream) {
        // Toggle audio track directly
        localStream.publishAudio(enabled);
      } else {
        openViduService.toggleAudio(enabled);
      }

      setMediaDevice((prev) => ({
        ...prev,
        audioEnabled: enabled,
      }));

      // Update local participant
      setParticipants((prev) => {
        const localParticipant = prev.find((p) => p.isLocal);
        if (!localParticipant) return prev;

        // Start or stop audio monitoring
        if (enabled) {
          startAudioMonitoring(localStream, localParticipant.id);
        } else {
          stopAudioMonitoring(localParticipant.id);
        }

        return prev.map((p) =>
          p.isLocal ? { ...p, isMicOn: enabled, isSpeaking: false } : p
        );
      });
    },
    [setMediaDevice, setParticipants, localStream, startAudioMonitoring, stopAudioMonitoring]
  );

  /**
   * Toggle camera
   */
  const toggleCamera = useCallback(
    (enabled) => {
      // Check if in mock mode
      const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';

      if (isMockMode && localStream) {
        // Toggle video track directly
        localStream.publishVideo(enabled);
      } else {
        openViduService.toggleVideo(enabled);
      }

      setMediaDevice((prev) => ({
        ...prev,
        videoEnabled: enabled,
      }));

      // Update local participant
      setParticipants((prev) =>
        prev.map((p) =>
          p.isLocal ? { ...p, isCameraOn: enabled } : p
        )
      );
    },
    [setMediaDevice, setParticipants, localStream]
  );

  /**
   * Get available devices
   */
  const getDevices = useCallback(async () => {
    try {
      const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';

      if (isMockMode) {
        // Use native enumerateDevices in mock mode
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter((device) => device.kind === 'videoinput');
        const audioDevices = devices.filter((device) => device.kind === 'audioinput');
        return { videoDevices, audioDevices };
      } else {
        return await openViduService.getDevices();
      }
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
        const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';

        if (isMockMode && localStream) {
          // Get new video stream with selected device
          const oldStream = localStream.stream.getMediaStream();
          const newStream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: deviceId } },
            audio: {
              deviceId: mediaDevice.audioDeviceId
                ? { exact: mediaDevice.audioDeviceId }
                : undefined,
            },
          });

          // Stop old video tracks
          oldStream.getVideoTracks().forEach((track) => track.stop());

          // Update stream
          localStream.stream.getMediaStream = () => newStream;

          console.log('[MOCK MODE] Switched video device');
        } else {
          await openViduService.switchVideoDevice(deviceId);
        }

        setMediaDevice((prev) => ({
          ...prev,
          videoDeviceId: deviceId,
        }));
      } catch (error) {
        console.error('Error switching video device:', error);
        throw error;
      }
    },
    [setMediaDevice, localStream, mediaDevice.audioDeviceId]
  );

  /**
   * Switch audio device
   */
  const switchAudioDevice = useCallback(
    async (deviceId) => {
      try {
        const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';

        if (isMockMode && localStream) {
          // Get new audio stream with selected device
          const oldStream = localStream.stream.getMediaStream();
          const newStream = await navigator.mediaDevices.getUserMedia({
            video: {
              deviceId: mediaDevice.videoDeviceId
                ? { exact: mediaDevice.videoDeviceId }
                : undefined,
            },
            audio: { deviceId: { exact: deviceId } },
          });

          // Stop old audio tracks
          oldStream.getAudioTracks().forEach((track) => track.stop());

          // Update stream
          localStream.stream.getMediaStream = () => newStream;

          console.log('[MOCK MODE] Switched audio device');
        } else {
          await openViduService.switchAudioDevice(deviceId);
        }

        setMediaDevice((prev) => ({
          ...prev,
          audioDeviceId: deviceId,
        }));

        // Restart audio monitoring with new device
        const localParticipant = participants.find((p) => p.isLocal);
        if (localParticipant && mediaDevice.audioEnabled) {
          stopAudioMonitoring(localParticipant.id);
          setTimeout(() => {
            startAudioMonitoring(localStream, localParticipant.id);
          }, 100);
        }
      } catch (error) {
        console.error('Error switching audio device:', error);
        throw error;
      }
    },
    [setMediaDevice, participants, mediaDevice, localStream, startAudioMonitoring, stopAudioMonitoring]
  );

  return {
    session,
    localStream,
    remoteStreams,
    participants,
    sessionState,
    mediaDevice,
    joinSession,
    leaveSession,
    toggleMicrophone,
    toggleCamera,
    getDevices,
    switchVideoDevice,
    switchAudioDevice,
  };
};
