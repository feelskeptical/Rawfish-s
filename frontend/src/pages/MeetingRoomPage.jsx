/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable no-unused-vars */
// MeetingRoomPage.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Box, CircularProgress, Alert, Snackbar } from "@mui/material";
import ViewingArea from "../components/meeting/ViewingArea";
import AgendaPanel from "../components/meeting/AgendaPanel";
import VideoPanel from "../components/meeting/VideoPanel";
import SidePanel from "../components/meeting/SidePanel";
import InteractionArea from "../components/meeting/InteractionArea";
import MeetingInfoDialog from "../components/meeting/MeetingInfoDialog";
import TimerDialog from "../components/meeting/TimerDialog";
import FloatingTimer from "../components/meeting/FloatingTimer";
import InviteCodeModal from "../components/create/InviteCodeModal";

import DeviceSettingsDialog from "../components/meeting/DeviceSettingsDialog";
import { useLiveKit as useOpenVidu } from "../hooks/useLiveKit"; // LiveKit (OpenVidu 3.x compatible)
import { useMeetingSocket } from "../hooks/useMeetingSocket";
import { useAiTranscription } from "../hooks/useAiTranscription";
import livekitService from "../services/livekitService";

const wsBaseUrl = import.meta.env.VITE_WS_BASE_URL;

const MeetingRoomPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { roomId: meetingCode } = useParams();

  // Get nickname, media settings, token, meetingId, and userId from router state
  const {
    nickname = "Guest",
    videoEnabled = true,
    audioEnabled = true,
    token = null,
    roomUrl = null,
    isHost = false,
    isFirstJoin = false,
    meetingId = null,
    userId = null,
  } = location.state || {};

  // OpenVidu hook
  const {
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
  } = useOpenVidu();

  const [activeRightTab, setActiveRightTab] = useState("transcript");
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenSharerId, setScreenSharerId] = useState(null);
  const [meetingInfoOpen, setMeetingInfoOpen] = useState(false);
  const [deviceSettingsOpen, setDeviceSettingsOpen] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(Boolean(isHost && isFirstJoin));
  const [availableDevices, setAvailableDevices] = useState({
    videoDevices: [],
    audioDevices: [],
  });

  const [inviteToastOpen, setInviteToastOpen] = useState(false);

  const [isAgendaOpen, setIsAgendaOpen] = useState(true);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(true);

  const [timerSeconds, setTimerSeconds] = useState(0);
  const [initialTimerSeconds, setInitialTimerSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [isTimerDialogOpen, setIsTimerDialogOpen] = useState(false);
  const [isTimerVisible, setIsTimerVisible] = useState(false);
  const [isTimerMinimized, setIsTimerMinimized] = useState(false);

  // Temporary meeting elapsed timer groundwork (replace with WS start time later)
  const meetingStartRef = useRef(null);
  const [meetingElapsedSeconds, setMeetingElapsedSeconds] = useState(0);
  const [isQueueRequested, setIsQueueRequested] = useState(false);

  const localParticipantId = participants.find((p) => p.isLocal)?.id || null;

  // ✅ 로컬 참가자 정보 추출 (AI 전사용)
  const localParticipant = useMemo(() => {
    return participants.find((p) => p.isLocal);
  }, [participants]);

  const localUserId = localParticipant?.userId || localParticipant?.id;

  // ✅ AI 전사 활성화 조건: 회의 연결됨 + 마이크 켜짐
  const isAiTranscriptionEnabled = useMemo(() => {
    return sessionState.isConnected && mediaDevice.audioEnabled;
  }, [sessionState.isConnected, mediaDevice.audioEnabled]);

  // ✅ Livekit 오디오 트랙 가져오기
  const localAudioTrack = useMemo(() => {
    return livekitService.getLocalAudioTrack();
  }, [sessionState.isConnected, mediaDevice.audioEnabled]);

  // ✅ AI 전사 Hook 사용
  const {
    isConnected: isAiConnected,
    error: aiError
  } = useAiTranscription({
    aiServerUrl: import.meta.env.VITE_AI_SERVER_URL,
    meetingId: meetingId || meetingCode,
    userId: userId || localUserId,
    audioTrack: localAudioTrack,
    enabled: isAiTranscriptionEnabled
  });

  const isMeetingWsEnabled = useMemo(() => {
    return Boolean(wsBaseUrl && meetingCode && sessionState.isConnected);
  }, [wsBaseUrl, meetingCode, sessionState.isConnected]);

  const {
    isConnected: isMeetingWsConnected,
    error: meetingWsError,
    queueUsers,
    agendas,
    enqueue,
    getQueue,
    dequeue,
    agendaSync,
    agendaAdd,
    agendaUpdate,
    agendaRemove,
    agendaCheck,
    agendaReorder,
  } = useMeetingSocket({
    wsBaseUrl,
    joinCode: meetingCode,
    meetingId: meetingId || meetingCode, // POST 응답으로 받은 meetingId 사용
    enabled: isMeetingWsEnabled,
  });

  useEffect(() => {
    if (!isMeetingWsConnected) return;
    getQueue?.();
    agendaSync?.();
  }, [isMeetingWsConnected, getQueue, agendaSync]);

  // ✅ AI 전사 연결 상태 로깅 (에러 발생 시에만)
  useEffect(() => {
    if (aiError) {
      console.log('[MeetingRoom] AI Transcription Error:', {
        enabled: isAiTranscriptionEnabled,
        connected: isAiConnected,
        audioTrack: !!localAudioTrack,
        userId: userId || localUserId,
        meetingId: meetingId || meetingCode,
        meetingCode,
        error: aiError
      });
    }
  }, [aiError, isAiTranscriptionEnabled, isAiConnected, localAudioTrack, localUserId, userId, meetingId, meetingCode]);

  /**
   */
  const handleLeave = useCallback(async () => {
    await leaveSession(meetingCode);

    document.querySelectorAll("video, audio").forEach((element) => {
      try {
        if (element.srcObject) {
          element.srcObject = null;
        }
        element.pause();
        element.load();
      } catch (error) {
        console.error("Error cleaning up media element:", error);
      }
    });

    await new Promise((resolve) => setTimeout(resolve, 100));

    navigate(`/meeting/${meetingCode}/end`);
  }, [navigate, meetingCode, leaveSession]);

  useEffect(() => {
    let interval = null;
    if (isTimerRunning && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev - 1);
      }, 1000);
    } else if (timerSeconds === 0 && isTimerRunning) {
      setIsTimerRunning(false);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, timerSeconds]);

  // Temporary meeting elapsed timer (count up from connect time)
  useEffect(() => {
    if (!sessionState.isConnected) return;
    if (!meetingStartRef.current) {
      meetingStartRef.current = Date.now();
    }

    const tick = () => {
      const elapsed = Math.floor((Date.now() - meetingStartRef.current) / 1000);
      setMeetingElapsedSeconds(elapsed);
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [sessionState.isConnected]);

  const handleTimerStart = useCallback((seconds) => {
    setTimerSeconds(seconds);
    setInitialTimerSeconds(seconds);
    setIsTimerRunning(true);
    setIsTimerVisible(true);
    setIsTimerMinimized(false); // start expanded
    setIsTimerDialogOpen(false);
  }, []);

  // Validate meeting code format (8 characters, not a route keyword)
  useEffect(() => {
    if (!meetingCode || meetingCode.length !== 8 || meetingCode === 'join' || meetingCode === 'end') {
      console.error('Invalid meeting code:', meetingCode);
      navigate('/join', {
        replace: true,
        state: { error: 'Invalid meeting code. Please enter a valid 8-character code.' }
      });
    }
  }, []); // Run only once on mount

  // OpenVidu session management
  useEffect(() => {
    // Skip if invalid meeting code
    if (!meetingCode || meetingCode.length !== 8 || meetingCode === 'join' || meetingCode === 'end') {
      return;
    }

    const initSession = async () => {
      try {
        console.log("🔹 [MeetingRoom] initSession called:", {
          meetingCode,
          nickname,
          token: token ? 'present' : 'missing',
          isHost,
          meetingId,
          userId
        });

        // Pass token if available (from meeting creation)
        await joinSession(
          meetingCode,
          nickname,
          videoEnabled,
          audioEnabled,
          token,
        );
      } catch (error) {
        console.error("Failed to join session:", error);
        // Navigate back to join page on error
        navigate("/join", {
          replace: true,
          state: { error: "Failed to join meeting. Please try again." },
        });
      }
    };

    if (meetingCode) {
      initSession();
    }

    // Cleanup on unmount
    return () => {
      leaveSession(meetingCode);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meetingCode]);

  // Warn user before leaving page
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Load available devices when settings dialog opens
  useEffect(() => {
    const loadDevices = async () => {
      if (deviceSettingsOpen) {
        const devices = await getDevices();
        setAvailableDevices(devices);
      }
    };
    loadDevices();
  }, [deviceSettingsOpen, getDevices]);

  const handleTimerReset = useCallback(() => {
    setIsTimerRunning(false);
    setTimerSeconds(0);
    setIsTimerVisible(false);
  }, []);

  const formatTime = useCallback((totalSeconds) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds
      .toString()
      .padStart(2, "0")}`;
  }, []);

  const getTimerStatus = useCallback(() => {
    if (timerSeconds === 0 && initialTimerSeconds > 0) return "ended";
    if (timerSeconds > 0 && timerSeconds <= 60) return "warning";
    return "normal";
  }, [timerSeconds, initialTimerSeconds]);

  const currentAgendaTitle = useMemo(() => {
    if (!agendas?.length) return "안건이 없습니다";
    const firstUnchecked = agendas.find((a) => !a.isChecked);
    return firstUnchecked ? firstUnchecked.title : agendas[0].title;
  }, [agendas]);

  const speakQueueForSidePanel = useMemo(() => {
    return (queueUsers || []).map((u) => ({
      id: `${u.name}-${u.order}`,
      name: u.name || `참가자 ${u.order ?? ""}`.trim(),
      waitTime: u.enqueuedAt ?? "", // server time string (if provided)
      order: u.order,
      userId: u.userId ?? u.id,
    }));
  }, [queueUsers]);

  const isCurrentUserQueued = useMemo(() => {
    if (!queueUsers?.length) return false;
    const currentUserId = userId || localUserId;
    return queueUsers.some((u) => {
      if (currentUserId !== null && currentUserId !== undefined) {
        if (u.userId === currentUserId || u.id === currentUserId) return true;
      }
      if (nickname && u.name === nickname) return true;
      return false;
    });
  }, [queueUsers, userId, localUserId, nickname]);

  useEffect(() => {
    const currentUserId = userId || localUserId;
    const hasIdentifier = Boolean(currentUserId || nickname);
    if (!hasIdentifier) return;
    setIsQueueRequested(isCurrentUserQueued);
  }, [isCurrentUserQueued, userId, localUserId, nickname]);

  const agendasForAgendaPanel = useMemo(() => {
    return (agendas || []).map((a) => ({
      id: a.id,
      title: a.title,
      status: a.status || (a.isChecked ? "completed" : "pending"),
      duration: a.duration || `${a.estimatedMinutes || 5}분`,
      estimatedMinutes: a.estimatedMinutes,
      sortOrder: a.sortOrder,
      isChecked: a.isChecked,
    }));
  }, [agendas]);

  /**
   */
  const guardMeetingWs = useCallback(() => {
    if (!isMeetingWsConnected) {
      console.warn("[MeetingRoomPage] Meeting WS not connected yet");
      return false;
    }
    return true;
  }, [isMeetingWsConnected]);

  const handleAgendaAdd = useCallback(() => {
    if (!guardMeetingWs()) return;

    agendaAdd?.({
      title: "새 안건",
      sortOrder: (agendas?.length || 0) + 1,
      estimatedMinutes: 5,
    });

    agendaSync?.();
  }, [guardMeetingWs, agendaAdd, agendaSync, agendas]);

  const handleAgendaEdit = useCallback(
    (agenda) => {
      if (!guardMeetingWs()) return;

      agendaUpdate?.({
        agendaId: agenda.id,
        title: agenda.title,
        estimatedMinutes: agenda.estimatedMinutes ?? 5,
      });

      agendaSync?.();
    },
    [guardMeetingWs, agendaUpdate, agendaSync],
  );

  const handleAgendaToggleCheck = useCallback(
    (agendaId, isChecked) => {
      if (!guardMeetingWs()) return;

      agendaCheck?.({ agendaId, isChecked });
      agendaSync?.();
    },
    [guardMeetingWs, agendaCheck, agendaSync],
  );

  const handleAgendaRemove = useCallback(
    (agendaId) => {
      if (!guardMeetingWs()) return;

      agendaRemove?.({ agendaId });
      agendaSync?.();
    },
    [guardMeetingWs, agendaRemove, agendaSync],
  );

  const handleAgendaReorder = useCallback(
    (reorderedAgendas) => {
      agendaReorder?.(reorderedAgendas);
    },
    [agendaReorder],
  );

  const handleSpeakRequest = useCallback(() => {
    if (!guardMeetingWs()) return;

    if (isQueueRequested) {
      dequeue?.();
      setIsQueueRequested(false);
    } else {
      enqueue?.();
      setIsQueueRequested(true);
    }
    getQueue?.();
  }, [
    guardMeetingWs,
    isQueueRequested,
    enqueue,
    dequeue,
    getQueue,
  ]);

  // Handle media toggle
  const handleMicToggle = () => {
    const newState = !mediaDevice.audioEnabled;
    toggleMicrophone(newState);
  };

  const handleCameraToggle = () => {
    const newState = !mediaDevice.videoEnabled;
    toggleCamera(newState);
  };

  const handleScreenShareToggle = async () => {
    try {
      const newState = !isScreenSharing;
      const success = await toggleScreenShare(newState);

      // Only update state if user didn't cancel
      if (success !== false) {
        setIsScreenSharing(newState);
        if (newState) {
          setScreenSharerId(localParticipantId);
        } else {
          setScreenSharerId(null);
        }
      }
    } catch (error) {
      console.error('Failed to toggle screen share:', error);
      // Reset state on error
      setIsScreenSharing(false);
      setScreenSharerId(null);
    }
  };

  // 화면 공유 상태 감지 (다른 참가자 또는 본인)
  useEffect(() => {
    // Check if any participant is sharing screen by checking LiveKit participants
    let foundScreenShare = false;

    participants.forEach(participant => {
      const livekitParticipant = livekitService.getParticipantBySid(participant.id);
      if (livekitParticipant && livekitParticipant.videoTrackPublications) {
        // Check if participant has screen share track
        livekitParticipant.videoTrackPublications.forEach(publication => {
          if (publication.source === 'screen_share') {
            foundScreenShare = true;
            setIsScreenSharing(true);
            setScreenSharerId(participant.id);
          }
        });
      }
    });

    if (!foundScreenShare && !livekitService.isScreenSharing()) {
      setIsScreenSharing(false);
      setScreenSharerId(null);
    }
  }, [participants]);

  const handleVideoDeviceChange = async (deviceId) => {
    try {
      await switchVideoDevice(deviceId);
    } catch (error) {
      console.error("Failed to switch video device:", error);
    }
  };

  const handleAudioDeviceChange = async (deviceId) => {
    try {
      await switchAudioDevice(deviceId);
    } catch (error) {
      console.error("Failed to switch audio device:", error);
    }
  };

  const handleInviteClick = async () => {
    try {
      const inviteLink = `${window.location.origin}/join?code=${meetingCode}`;
      await navigator.clipboard.writeText(inviteLink);
      setInviteToastOpen(true);
    } catch (error) {
      console.error("Failed to copy invite link:", error);
    }
  };

  // Show loading state while connecting
  if (sessionState.isConnecting) {
    return (
      <Box
        sx={{
          width: "100vw",
          height: "100vh",
          bgcolor: "#0a0f1a",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <CircularProgress sx={{ color: "#fff" }} />
        <Box sx={{ color: "#fff", fontSize: "18px" }}>
          Connecting to meeting...
        </Box>
      </Box>
    );
  }

  // Show error state if connection failed
  if (sessionState.error && !sessionState.isConnected) {
    return (
      <Box
        sx={{
          width: "100vw",
          height: "100vh",
          bgcolor: "#0a0f1a",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 3,
        }}
      >
        <Alert severity="error" sx={{ maxWidth: "500px" }}>
          {sessionState.error}
        </Alert>
      </Box>
    );
  }

  const meetingDataForDialog = {
    title: `Meeting (${meetingCode})`,
    currentAgenda: currentAgendaTitle,
    focusStatus: "focus",
    timer: formatTime(timerSeconds),
    totalTime: formatTime(meetingElapsedSeconds),
    participantCount: participants.length,
    agendas: agendasForAgendaPanel,
    participants,
    speakQueue: speakQueueForSidePanel,
    transcript: [], // TODO: wire STT transcript
  };

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        bgcolor: "#0a0f1a",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
      }}
    >
      {meetingWsError && (
        <Box sx={{ px: 2, pt: 1 }}>
          <Alert severity="warning">
            Meeting WS Error:{" "}
            {meetingWsError?.message || "미팅 WebSocket 오류가 발생했습니다."}
          </Alert>
        </Box>
      )}

      {/* ✅ AI 전사 에러 표시 */}
      {aiError && (
        <Box sx={{ px: 2, pt: 1 }}>
          <Alert severity="warning">
            AI 전사 오류: {aiError.message || "AI 전사 연결 오류가 발생했습니다."}
          </Alert>
        </Box>
      )}

      {/* Viewing Area - 상단 정보 영역 */}
      <Box sx={{ height: "80px", flexShrink: 0 }}>
        <ViewingArea
          currentAgenda={currentAgendaTitle}
          focusStatus={"focus"}
          timer={formatTime(timerSeconds)}
          totalTime={formatTime(meetingElapsedSeconds)}
          participantCount={participants.length}
          onInfoClick={() => setMeetingInfoOpen(true)}
          dockedTimerVisible={isTimerVisible && isTimerMinimized}
          dockedTime={formatTime(timerSeconds)}
          dockedTimerStatus={getTimerStatus()}
          onUndock={() => setIsTimerMinimized(false)}
        />
      </Box>

      <Box
        sx={{
          flex: 1,
          display: "flex",
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <AgendaPanel
          agendas={agendasForAgendaPanel}
          isOpen={isAgendaOpen}
          onToggle={() => setIsAgendaOpen(!isAgendaOpen)}
          onAgendaAdd={handleAgendaAdd}
          onAgendaEdit={handleAgendaEdit}
          /**
           */
          onAgendaCheck={handleAgendaToggleCheck}
          onAgendaRemove={handleAgendaRemove}
          onAgendaReorder={handleAgendaReorder}
        />

        <VideoPanel
          participants={participants}
          isScreenSharing={isScreenSharing}
          screenSharerId={screenSharerId}
        />

        <SidePanel
          activeTab={activeRightTab}
          onTabChange={setActiveRightTab}
          isOpen={isSidePanelOpen}
          onToggle={() => setIsSidePanelOpen(!isSidePanelOpen)}
          transcript={[]} // TODO: wire transcript state
          speakQueue={speakQueueForSidePanel}
          participants={participants}
        />
      </Box>

      <Box sx={{ height: "88px", flexShrink: 0 }}>
        <InteractionArea
          isMicOn={mediaDevice.audioEnabled}
          isCameraOn={mediaDevice.videoEnabled}
          isScreenSharing={isScreenSharing}
          isHandRaised={isQueueRequested}
          onMicToggle={handleMicToggle}
          onCameraToggle={handleCameraToggle}
          onScreenShareToggle={handleScreenShareToggle}
          onSpeakRequest={handleSpeakRequest}
          onLeave={handleLeave}
          onTimerClick={() => setIsTimerDialogOpen(true)}
          onInviteClick={handleInviteClick}
          onSettingsClick={() => setDeviceSettingsOpen(true)}
        />
      </Box>

      <MeetingInfoDialog
        open={meetingInfoOpen}
        onClose={() => setMeetingInfoOpen(false)}
        meetingData={meetingDataForDialog}
      />

      <TimerDialog
        open={isTimerDialogOpen}
        onClose={() => setIsTimerDialogOpen(false)}
        currentTimer={timerSeconds}
        onStart={(totalSeconds) => {
          handleTimerStart(totalSeconds);
        }}
      />

      <FloatingTimer
        visible={isTimerVisible}
        isMinimized={isTimerMinimized}
        seconds={timerSeconds}
        totalSeconds={initialTimerSeconds}
        onExpand={() => setIsTimerMinimized(false)}
        onMinimize={() => setIsTimerMinimized(true)}
        onClose={handleTimerReset}
      />

      <DeviceSettingsDialog
        open={deviceSettingsOpen}
        onClose={() => setDeviceSettingsOpen(false)}
        videoDevices={availableDevices.videoDevices}
        audioDevices={availableDevices.audioDevices}
        selectedVideoDeviceId={mediaDevice.videoDeviceId}
        selectedAudioDeviceId={mediaDevice.audioDeviceId}
        onVideoDeviceChange={handleVideoDeviceChange}
        onAudioDeviceChange={handleAudioDeviceChange}
      />

      <InviteCodeModal
        open={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        joinCode={meetingCode}
        title="회의 초대"
      />

      <Snackbar
        open={inviteToastOpen}
        autoHideDuration={2000}
        onClose={() => setInviteToastOpen(false)}
        message="초대 링크가 복사되었습니다."
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </Box>
  );
};

export default MeetingRoomPage;

