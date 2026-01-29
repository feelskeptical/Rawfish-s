import { useCallback, useEffect, useRef } from "react";
import { useRecoilState } from "recoil";
import openViduService from "../services/openViduService";
import { meetingService } from "../services/meetingService";
import {
  openViduSessionState,
  localStreamState,
  remoteStreamsState,
  participantsState,
  meetingSessionState,
  mediaDeviceState,
} from "../store/openViduState";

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
      displayName: "Unknown",
      userId: null,
      role: "participant",
      isGuest: true,
    };

    try {
      if (connection.data) {
        connectionData = JSON.parse(connection.data);
      }
    } catch (error) {
      console.error("Error parsing connection data:", error);
    }

    return {
      id: connection.connectionId,
      streamId: stream.streamId,
      name: connectionData.displayName || "Unknown",
      role: connectionData.role || "participant",
      isMicOn: stream.audioActive,
      isCameraOn: stream.videoActive,
      isLocal,
      streamManager,
    };
  }, []);

  /**
   * Start monitoring audio level for speaking detection
   */
  const startAudioMonitoring = useCallback(
    (streamManager, participantId) => {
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

          // Use queueMicrotask to avoid updating state during render
          queueMicrotask(() => {
            setParticipants((prev) =>
              prev.map((p) =>
                p.id === participantId ? { ...p, isSpeaking } : p,
              ),
            );
          });
        },
      );

      audioMonitorsRef.current.set(participantId, stopMonitoring);
    },
    [setParticipants],
  );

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
      console.log("Stream created:", event.stream);

      const subscriber = session.subscribe(event.stream, undefined);
      setRemoteStreams((prev) => [...prev, subscriber]);

      const participant = parseParticipant(subscriber, false);
      setParticipants((prev) => [...prev, participant]);

      // Start audio monitoring for speaking detection
      if (participant.isMicOn) {
        startAudioMonitoring(subscriber, participant.id);
      }
    },
    [
      session,
      parseParticipant,
      setRemoteStreams,
      setParticipants,
      startAudioMonitoring,
    ],
  );

  /**
   * Handle stream destroyed event
   */
  const handleStreamDestroyed = useCallback(
    (event) => {
      console.log("Stream destroyed:", event.stream);

      const streamId = event.stream.streamId;
      const connectionId = event.stream.connection.connectionId;

      // Stop audio monitoring
      stopAudioMonitoring(connectionId);

      setRemoteStreams((prev) =>
        prev.filter((s) => s.stream.streamId !== streamId),
      );

      setParticipants((prev) => prev.filter((p) => p.streamId !== streamId));
    },
    [setRemoteStreams, setParticipants, stopAudioMonitoring],
  );

  /**
   * Handle session disconnected event
   */
  const handleSessionDisconnected = useCallback(
    (event) => {
      console.log("Session disconnected:", event);

      let errorMessage = "Session disconnected";

      // Determine reason for disconnection
      if (event.reason === "networkDisconnect") {
        errorMessage =
          "Network connection lost. Please check your internet connection.";
      } else if (event.reason === "sessionClosedByServer") {
        errorMessage = "Meeting ended by host.";
      } else if (event.reason === "disconnect") {
        errorMessage = "You have been disconnected from the meeting.";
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
    [setSessionState, setRemoteStreams, setParticipants],
  );

  /**
   * Handle exception event
   */
  const handleException = useCallback(
    (event) => {
      console.error("OpenVidu exception:", event);

      setSessionState((prev) => ({
        ...prev,
        error: event.message || "Unknown error occurred",
      }));
    },
    [setSessionState],
  );

  /**
   * Handle stream property changed event (audio/video toggle)
   */
  const handleStreamPropertyChanged = useCallback(
    (event) => {
      const changedProperty = event.changedProperty;
      const stream = event.stream;
      const newValue = event.newValue;

      console.log("Stream property changed:", changedProperty, newValue);

      setParticipants((prev) =>
        prev.map((p) => {
          if (p.streamId === stream.streamId) {
            if (changedProperty === "audioActive") {
              // Handle audio state change
              if (!newValue) {
                // Audio turned off, stop monitoring
                stopAudioMonitoring(p.id);
              } else {
                // Audio turned on, start monitoring
                startAudioMonitoring(p.streamManager, p.id);
              }
              return { ...p, isMicOn: newValue, isSpeaking: false };
            } else if (changedProperty === "videoActive") {
              return { ...p, isCameraOn: newValue };
            }
          }
          return p;
        }),
      );
    },
    [setParticipants, startAudioMonitoring, stopAudioMonitoring],
  );

  /**
   * Join OpenVidu session in MOCK mode (local only, no backend)
   */
  const joinSessionMock = useCallback(
    async (nickname, videoEnabled, audioEnabled) => {
      try {
        console.log("[MOCK MODE] Starting local media only...");

        // Always get both video and audio tracks, then control them via enabled property
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        // Set initial enabled state based on user preferences
        stream.getVideoTracks().forEach((track) => {
          track.enabled = videoEnabled;
        });
        stream.getAudioTracks().forEach((track) => {
          track.enabled = audioEnabled;
        });

        // Create mock publisher-like object with mutable stream state
        const streamState = {
          audioActive: audioEnabled,
          videoActive: videoEnabled,
        };

        const mockPublisher = {
          stream: {
            getMediaStream: () => stream,
            streamId: "local-mock-stream",
            connection: {
              connectionId: "local-mock-connection",
              data: JSON.stringify({
                displayName: nickname,
                role: "participant",
                isGuest: true,
              }),
            },
            get audioActive() {
              return streamState.audioActive;
            },
            get videoActive() {
              return streamState.videoActive;
            },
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
            streamState.audioActive = enabled;
          },
          publishVideo: (enabled) => {
            stream.getVideoTracks().forEach((track) => {
              track.enabled = enabled;
            });
            streamState.videoActive = enabled;
          },
        };

        setLocalStream(mockPublisher);

        // Create local participant
        const localParticipant = {
          id: "local-mock-connection",
          streamId: "local-mock-stream",
          name: nickname,
          role: "participant",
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
          sessionId: "mock-session",
          error: null,
        });

        console.log("[MOCK MODE] Local media initialized successfully");
      } catch (error) {
        console.error("[MOCK MODE] Error initializing local media:", error);

        let errorMessage =
          error.message || "Failed to access camera/microphone";

        if (error.name === "NotAllowedError") {
          errorMessage =
            "Camera or microphone access denied. Please grant permissions.";
        } else if (error.name === "NotFoundError") {
          errorMessage = "No camera or microphone found.";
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
      setLocalStream,
      setParticipants,
      setMediaDevice,
      setSessionState,
      startAudioMonitoring,
    ],
  );

  /**
   * Helper: Connect to OpenVidu session with token
   */
  const connectToOpenViduSession = useCallback(
    async (token, videoEnabled, audioEnabled) => {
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
      ovSession.on("streamPropertyChanged", handleStreamPropertyChanged);

      setSession(ovSession);

      // Initialize local publisher
      let publisher;
      try {
        publisher = await openViduService.initPublisher(undefined, {
          audioSource: undefined,
          videoSource: undefined,
          publishAudio: audioEnabled,
          publishVideo: videoEnabled,
          resolution: "640x480",
          frameRate: 30,
          insertMode: "APPEND",
          mirror: true,
        });
      } catch (error) {
        // Handle camera/microphone permission errors
        if (error.name === "DEVICE_ACCESS_DENIED") {
          throw new Error(
            "Camera or microphone access denied. Please grant permissions and try again.",
          );
        } else if (error.name === "DEVICE_ALREADY_IN_USE") {
          throw new Error(
            "Camera or microphone is already in use. Please close other applications and try again.",
          );
        } else if (error.name === "NO_INPUT_SOURCE_SET") {
          throw new Error(
            "No camera or microphone found. Please check your device settings.",
          );
        }
        throw new Error(
          "Failed to initialize camera/microphone. Please try again.",
        );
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

      return ovSession;
    },
    [
      setSession,
      setLocalStream,
      setParticipants,
      setMediaDevice,
      parseParticipant,
      handleStreamCreated,
      handleStreamDestroyed,
      handleSessionDisconnected,
      handleException,
      handleStreamPropertyChanged,
      startAudioMonitoring,
    ],
  );

  /**
   * Create a new meeting and join OpenVidu session
   */
  const createMeetingAndJoin = useCallback(
    async (title, nickname, videoEnabled = true, audioEnabled = true) => {
      // Check if MOCK_MODE is enabled
      const isMockMode = false;

      if (isMockMode) {
        console.log("[MOCK MODE] Enabled - Using local media only");
        return joinSessionMock(nickname, videoEnabled, audioEnabled);
      }

      try {
        setSessionState({
          isConnected: false,
          isConnecting: true,
          sessionId: null,
          error: null,
        });

        // Create meeting and get token
        let meetingData;
        try {
          meetingData = await meetingService.createMeeting({ title, nickname });
        } catch (error) {
          if (error.response?.status === 401) {
            throw new Error("Unauthorized. Please log in again.");
          }
          throw new Error("Failed to create meeting. Please try again.");
        }

        const { data } = meetingData;
        const { token, joinCode } = data;

        // Connect to OpenVidu session
        await connectToOpenViduSession(token, videoEnabled, audioEnabled);

        // Update session state
        setSessionState({
          isConnected: true,
          isConnecting: false,
          sessionId: joinCode,
          error: null,
        });

        console.log("Successfully created and joined meeting:", joinCode);

        return { joinCode, ...data };
      } catch (error) {
        console.error("Error creating meeting:", error);

        let errorMessage = error.message || "Failed to create meeting";

        // Handle network errors
        if (!navigator.onLine) {
          errorMessage =
            "No internet connection. Please check your network and try again.";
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
    [setSessionState, connectToOpenViduSession, joinSessionMock],
  );

  /**
   * Join existing OpenVidu session with meeting code
   */
  const joinSession = useCallback(
    async (
      meetingCode,
      nickname,
      videoEnabled = true,
      audioEnabled = true,
      existingToken = null,
    ) => {
      // Check if MOCK_MODE is enabled
      const isMockMode = false;

      if (isMockMode) {
        console.log("[MOCK MODE] Enabled - Using local media only");
        return joinSessionMock(nickname, videoEnabled, audioEnabled);
      }

      try {
        setSessionState({
          isConnected: false,
          isConnecting: true,
          sessionId: null,
          error: null,
        });

        // If token is already provided (from meeting creation), use it directly
        let token = existingToken;
        let joinCode = meetingCode;

        // TODO: Implement /meetings/join API for external participants
        // For now, only meeting creators (with token) can join
        if (!token) {
          throw new Error(
            "외부 참가자 입장 기능은 아직 구현되지 않았습니다. 회의를 생성한 후 입장해주세요.",
          );

          // This will be implemented later when backend adds /meetings/join endpoint
          // let meetingData;
          // try {
          //   meetingData = await meetingService.joinMeeting(meetingCode, nickname);
          // } catch (error) {
          //   if (error.response?.status === 404) {
          //     throw new Error('Meeting not found. Please check the meeting code.');
          //   } else if (error.response?.status === 401) {
          //     throw new Error('Unauthorized. Please log in again.');
          //   }
          //   throw new Error('Failed to join meeting. Please try again.');
          // }
          // const { data } = meetingData;
          // token = data.token;
          // joinCode = data.joinCode;
        }

        // Connect to OpenVidu session
        await connectToOpenViduSession(token, videoEnabled, audioEnabled);

        // Update session state
        setSessionState({
          isConnected: true,
          isConnecting: false,
          sessionId: joinCode || meetingCode,
          error: null,
        });

        console.log("Successfully joined meeting:", joinCode || meetingCode);
      } catch (error) {
        console.error("Error joining session:", error);

        let errorMessage = error.message || "Failed to join session";

        // Handle network errors
        if (!navigator.onLine) {
          errorMessage =
            "No internet connection. Please check your network and try again.";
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
    [setSessionState, connectToOpenViduSession, joinSessionMock],
  );

  /**
   * Leave OpenVidu session
   */
  const leaveSession = useCallback(
    async (meetingCode) => {
      try {
        // Prevent multiple cleanup calls
        if (sessionState.isConnected === false && !localStream) {
          return; // Already cleaned up
        }

        // Stop all audio monitoring
        audioMonitorsRef.current.forEach((stopFn) => stopFn());
        audioMonitorsRef.current.clear();

        const isMockMode = false;

        if (isMockMode) {
          // Stop local media tracks
          if (localStream && localStream.stream) {
            const stream = localStream.stream.getMediaStream();
            stream.getTracks().forEach((track) => {
              track.stop();
              console.log("[MOCK MODE] Stopped track:", track.kind);
            });
          }
          console.log("[MOCK MODE] Stopped local media");
        } else {
          // Disconnect from OpenVidu (this stops all tracks)
          openViduService.disconnect();

          // Notify backend
          if (meetingCode) {
            try {
              await meetingService.leaveSession(meetingCode);
            } catch (error) {
              console.error("Failed to notify backend about leaving:", error);
            }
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

        console.log("Successfully left session");
      } catch (error) {
        console.error("Error leaving session:", error);
      }
    },
    [
      localStream,
      setSession,
      setLocalStream,
      setRemoteStreams,
      setParticipants,
      setSessionState,
    ],
  );

  /**
   * Toggle microphone
   */
  const toggleMicrophone = useCallback(
    async (enabled) => {
      // Check if in mock mode
      const isMockMode = false;

      try {
        if (isMockMode && localStream) {
          // Mock Mode: Hard toggle for hardware light control
          if (enabled) {
            // Turning ON
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  deviceId: mediaDevice.audioDeviceId
                    ? { exact: mediaDevice.audioDeviceId }
                    : undefined,
                },
                video: false,
              });
              const newTrack = stream.getAudioTracks()[0];

              if (newTrack) {
                const currentStream = localStream.stream.getMediaStream();
                const oldTrack = currentStream.getAudioTracks()[0];
                if (oldTrack) {
                  currentStream.removeTrack(oldTrack);
                  oldTrack.stop();
                }
                currentStream.addTrack(newTrack);
                localStream.publishAudio(true);
              }
            } catch (e) {
              console.error("[MOCK MODE] Failed to restart audio:", e);
              return; // Don't update state if failed
            }
          } else {
            // Turning OFF
            localStream.publishAudio(false);
            const track = localStream.stream
              .getMediaStream()
              .getAudioTracks()[0];
            if (track) track.stop();
          }
        } else {
          // Real OpenVidu: Use new method with device handling
          await openViduService.toggleAudioWithDevice(
            enabled,
            mediaDevice.audioDeviceId,
          );
        }

        setMediaDevice((prev) => ({
          ...prev,
          audioEnabled: enabled,
        }));

        // Get local participant ID before updating state
        let localParticipantId = null;
        setParticipants((prev) => {
          const localParticipant = prev.find((p) => p.isLocal);
          if (localParticipant) {
            localParticipantId = localParticipant.id;
          }
          return prev.map((p) =>
            p.isLocal ? { ...p, isMicOn: enabled, isSpeaking: false } : p,
          );
        });

        // Start or stop audio monitoring (outside of state updater)
        if (localParticipantId) {
          if (enabled) {
            startAudioMonitoring(localStream, localParticipantId);
          } else {
            stopAudioMonitoring(localParticipantId);
          }
        }
      } catch (error) {
        console.error("Error toggling microphone:", error);
      }
    },
    [
      setMediaDevice,
      setParticipants,
      localStream,
      startAudioMonitoring,
      stopAudioMonitoring,
      mediaDevice.audioDeviceId,
    ],
  );

  /**
   * Toggle camera
   */
  const toggleCamera = useCallback(
    async (enabled) => {
      // Check if in mock mode
      const isMockMode = false;

      try {
        if (isMockMode && localStream) {
          // Mock Mode: Hard toggle for hardware light control
          if (enabled) {
            // Turning ON
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                video: {
                  deviceId: mediaDevice.videoDeviceId
                    ? { exact: mediaDevice.videoDeviceId }
                    : undefined,
                },
                audio: false,
              });
              const newTrack = stream.getVideoTracks()[0];

              if (newTrack) {
                const currentStream = localStream.stream.getMediaStream();
                const oldTrack = currentStream.getVideoTracks()[0];
                if (oldTrack) {
                  currentStream.removeTrack(oldTrack);
                  oldTrack.stop();
                }
                currentStream.addTrack(newTrack);
                localStream.publishVideo(true);
              }
            } catch (e) {
              console.error("[MOCK MODE] Failed to restart video:", e);
              return; // Don't update state if failed
            }
          } else {
            // Turning OFF
            localStream.publishVideo(false);
            const track = localStream.stream
              .getMediaStream()
              .getVideoTracks()[0];
            if (track) track.stop();
          }
        } else {
          // Real OpenVidu: Use new method with device handling
          await openViduService.toggleVideoWithDevice(
            enabled,
            mediaDevice.videoDeviceId,
          );
        }

        setMediaDevice((prev) => ({
          ...prev,
          videoEnabled: enabled,
        }));

        // Update local participant
        setParticipants((prev) =>
          prev.map((p) => (p.isLocal ? { ...p, isCameraOn: enabled } : p)),
        );
      } catch (error) {
        console.error("Error toggling camera:", error);
      }
    },
    [setMediaDevice, setParticipants, localStream, mediaDevice.videoDeviceId],
  );

  /**
   * Get available devices
   */
  const getDevices = useCallback(async () => {
    try {
      const isMockMode = false;

      if (isMockMode) {
        // Use native enumerateDevices in mock mode
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter(
          (device) => device.kind === "videoinput",
        );
        const audioDevices = devices.filter(
          (device) => device.kind === "audioinput",
        );
        return { videoDevices, audioDevices };
      } else {
        return await openViduService.getDevices();
      }
    } catch (error) {
      console.error("Error getting devices:", error);
      return { videoDevices: [], audioDevices: [] };
    }
  }, []);

  /**
   * Switch video device
   */
  const switchVideoDevice = useCallback(
    async (deviceId) => {
      try {
        const isMockMode = false;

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

          console.log("[MOCK MODE] Switched video device");
        } else {
          await openViduService.switchVideoDevice(deviceId);
        }

        setMediaDevice((prev) => ({
          ...prev,
          videoDeviceId: deviceId,
        }));
      } catch (error) {
        console.error("Error switching video device:", error);
        throw error;
      }
    },
    [setMediaDevice, localStream, mediaDevice.audioDeviceId],
  );

  /**
   * Switch audio device
   */
  const switchAudioDevice = useCallback(
    async (deviceId) => {
      try {
        const isMockMode = false;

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

          console.log("[MOCK MODE] Switched audio device");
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
        console.error("Error switching audio device:", error);
        throw error;
      }
    },
    [
      setMediaDevice,
      participants,
      mediaDevice,
      localStream,
      startAudioMonitoring,
      stopAudioMonitoring,
    ],
  );

  return {
    session,
    localStream,
    remoteStreams,
    participants,
    sessionState,
    mediaDevice,
    createMeetingAndJoin,
    joinSession,
    leaveSession,
    toggleMicrophone,
    toggleCamera,
    getDevices,
    switchVideoDevice,
    switchAudioDevice,
  };
};
