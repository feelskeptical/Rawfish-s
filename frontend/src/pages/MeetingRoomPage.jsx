/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable no-unused-vars */
// MeetingRoomPage.jsx
import { useCallback, useEffect, useMemo, useState } from "react";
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
// import { useOpenVidu } from "../hooks/useOpenVidu"; // ⚠️ Legacy OpenVidu 2.x
import { useLiveKit as useOpenVidu } from "../hooks/useLiveKit"; // ✅ LiveKit (OpenVidu 3.x compatible)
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
    nickname,
    videoEnabled,
    audioEnabled,
    token,
    roomUrl,
    isHost,
    isFirstJoin,
    meetingId,
    userId,
  } = location.state || {
    nickname: "Guest",
    videoEnabled: true,
    audioEnabled: true,
    token: null,
    roomUrl: null,
    isHost: false,
    isFirstJoin: false,
    meetingId: null,
    userId: null,
  };

  console.log("🔍 MeetingRoomPage received:", {
    nickname,
    videoEnabled,
    audioEnabled,
    token,
    roomUrl,
    isHost,
    isFirstJoin,
    meetingId,
    userId,
  });

  // OpenVidu hook
  const {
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
  } = useOpenVidu();

  const [activeRightTab, setActiveRightTab] = useState("transcript");
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [meetingInfoOpen, setMeetingInfoOpen] = useState(false);
  const [deviceSettingsOpen, setDeviceSettingsOpen] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(isHost && isFirstJoin);
  const [availableDevices, setAvailableDevices] = useState({
    videoDevices: [],
    audioDevices: [],
  });

  // 초대 링크 복사 Toast 상태
  const [inviteToastOpen, setInviteToastOpen] = useState(false);

  // 패널 접기/펼치기 상태 관리
  const [isAgendaOpen, setIsAgendaOpen] = useState(true);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(true);

  // 타이머 상태 관리
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [initialTimerSeconds, setInitialTimerSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [isTimerDialogOpen, setIsTimerDialogOpen] = useState(false);
  const [isTimerVisible, setIsTimerVisible] = useState(false);
  const [isTimerMinimized, setIsTimerMinimized] = useState(false);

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
  const { isConnected: isAiConnected, error: aiError } = useAiTranscription({
    aiServerUrl: import.meta.env.VITE_AI_SERVER_URL,
    meetingId: meetingId || meetingCode,
    userId: userId || localUserId,
    audioTrack: localAudioTrack,
    enabled: isAiTranscriptionEnabled,
  });

  const isMeetingWsEnabled = useMemo(() => {
    // ⚠️ TEMPORARILY DISABLED - WebSocket 백엔드 문제 해결 전까지 비활성화
    return false;

    // ✅ 최소 조건: meetingCode가 있고, OpenVidu 세션 연결이 끝난 뒤에만 WS 연결 시도
    // (회의방 생성/권한이 더 필요하면 여기 조건을 더 빡세게 잡으면 됨)
    // return Boolean(wsBaseUrl && meetingCode && sessionState.isConnected);
  }, []);

  // ✅ Meeting WebSocket hook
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
    enabled: isMeetingWsEnabled, // ✅ 핵심: 준비 전에는 연결 시도 자체를 하지 않음
  });

  // ✅ WS 연결 초기 동기화
  useEffect(() => {
    if (!isMeetingWsConnected) return;
    getQueue?.();
    agendaSync?.();
  }, [isMeetingWsConnected, getQueue, agendaSync]);

  // ✅ AI 전사 연결 상태 로깅
  useEffect(() => {
    console.log("[MeetingRoom] AI Transcription:", {
      enabled: isAiTranscriptionEnabled,
      connected: isAiConnected,
      audioTrack: !!localAudioTrack,
      userId: userId || localUserId,
      meetingId: meetingId || meetingCode,
      meetingCode,
    });
  }, [
    isAiTranscriptionEnabled,
    isAiConnected,
    localAudioTrack,
    localUserId,
    userId,
    meetingId,
    meetingCode,
  ]);

  /**
   * ✅ 나가기 핸들러
   * - 트랙/세션 정리 후 summary로 이동
   */
  const handleLeave = useCallback(async () => {
    // OpenVidu 세션 정리 (모든 미디어 트랙 stop 포함)
    await leaveSession(meetingCode);

    // DOM의 모든 video/audio 엘리먼트 정리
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

    // 브라우저가 정리할 시간을 주기 위해 약간의 delay
    await new Promise((resolve) => setTimeout(resolve, 100));

    navigate(`/meeting/${meetingCode}/end`);
  }, [navigate, meetingCode, leaveSession]);

  // 타이머 로직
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

  const handleTimerStart = useCallback((seconds) => {
    setTimerSeconds(seconds);
    setInitialTimerSeconds(seconds);
    setIsTimerRunning(true);
    setIsTimerVisible(true);
    setIsTimerMinimized(false); // 시작 시 펼침 상태로
    setIsTimerDialogOpen(false);
  }, []);

  // OpenVidu session management
  useEffect(() => {
    const initSession = async () => {
      try {
        console.log("🔍 MeetingRoomPage calling joinSession with:", {
          meetingCode,
          nickname,
          videoEnabled,
          audioEnabled,
          token,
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
        navigate("/meeting/join", {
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

  // ✅ 현재 안건 / 타이틀은 WS 기반으로 파생
  const currentAgendaTitle = useMemo(() => {
    if (!agendas?.length) return "안건이 없습니다";
    const firstUnchecked = agendas.find((a) => !a.isChecked);
    return firstUnchecked ? firstUnchecked.title : agendas[0].title;
  }, [agendas]);

  // ✅ SidePanel speakQueue는 WS queueUsers 형태에 맞춰 변환
  const speakQueueForSidePanel = useMemo(() => {
    return (queueUsers || []).map((u) => ({
      id: `${u.name}-${u.order}`,
      name: u.name,
      waitTime: u.enqueuedAt ?? "", // 서버가 time string 준다고 했으니 그대로 사용
      order: u.order,
    }));
  }, [queueUsers]);

  const isUserInQueue = useMemo(() => {
    return (queueUsers || []).some((u) => u?.name === nickname);
  }, [queueUsers, nickname]);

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
   * ✅ 안전장치(중요)
   * - MeetingRoomPage에서 "STOMP not connected"가 난 이유:
   *   연결되기 전에 enqueue/agendaAdd 같은 SEND를 때렸기 때문
   * - 그래서 "UI 이벤트 핸들러"에서 연결 여부 가드 걸어줌
   */
  const guardMeetingWs = useCallback(() => {
    if (!isMeetingWsConnected) {
      console.warn("[MeetingRoomPage] Meeting WS not connected yet");
      return false;
    }
    return true;
  }, [isMeetingWsConnected]);

  // ✅ AgendaPanel 이벤트 핸들러 (실제 WS 전송)
  const handleAgendaAdd = useCallback(() => {
    if (!guardMeetingWs()) return;

    // 지금은 입력 UI가 없어서 "기본값"으로 추가
    // AgendaPanel 내부에 입력 모달이 있다면, 그 payload를 여기로 넘기도록 바꾸면 됨.
    agendaAdd?.({
      title: "새 안건",
      sortOrder: (agendas?.length || 0) + 1,
      estimatedMinutes: 5,
    });

    // 추가 후 동기화(서버가 add 응답 payload만 준다고 했으니)
    agendaSync?.();
  }, [guardMeetingWs, agendaAdd, agendaSync, agendas]);

  const handleAgendaEdit = useCallback(
    (agenda) => {
      if (!guardMeetingWs()) return;

      // AgendaPanel에서 agenda 객체를 넘긴다고 가정
      // title/estimatedMinutes 수정용. sortOrder는 서버 스펙에 없어서 제외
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

  // ✅ 안건 순서 변경 (드래그 앤 드롭)
  const handleAgendaReorder = useCallback(
    (reorderedAgendas) => {
      agendaReorder?.(reorderedAgendas);
    },
    [agendaReorder],
  );

  // ✅ 발언 요청(손들기) -> enqueue
  const handleSpeakRequest = useCallback(() => {
    if (!guardMeetingWs()) return;
    if (isUserInQueue) {
      dequeue?.();
    } else {
      enqueue?.();
    }
    getQueue?.();
  }, [guardMeetingWs, isUserInQueue, dequeue, enqueue, getQueue]);

  // Handle media toggle
  const handleMicToggle = () => {
    const newState = !mediaDevice.audioEnabled;
    toggleMicrophone(newState);
  };

  const handleCameraToggle = () => {
    const newState = !mediaDevice.videoEnabled;
    toggleCamera(newState);
  };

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

  // 초대 링크 복사 핸들러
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

  // ✅ MeetingInfoDialog 용 데이터(실제 값 기반으로 최소만 구성)
  const meetingDataForDialog = {
    meetingId: meetingId ?? meetingId,
    title: `Meeting (${meetingCode})`,
    currentAgenda: currentAgendaTitle,
    focusStatus: "focus",
    timer: formatTime(timerSeconds),
    totalTime: "", // 원하면 회의 시작시간 찍어서 계산 가능
    participantCount: participants.length,
    agendas: agendasForAgendaPanel,
    participants,
    speakQueue: speakQueueForSidePanel,
    transcript: [], // STT 붙이면 여기로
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
      {/* ✅ WS 에러 표시(원하면 UI 위치 조정) */}
      {meetingWsError && (
        <Box sx={{ px: 2, pt: 1 }}>
          <Alert severity="warning">
            Meeting WS Error:{" "}
            {meetingWsError?.message || "웹소켓 오류가 발생했습니다."}
          </Alert>
        </Box>
      )}

      {/* ✅ AI 전사 에러 표시 */}
      {aiError && (
        <Box sx={{ px: 2, pt: 1 }}>
          <Alert severity="warning">
            AI 전사 오류:{" "}
            {aiError.message || "AI 전사 연결 오류가 발생했습니다."}
          </Alert>
        </Box>
      )}

      {/* Viewing Area - 상단 정보 영역 */}
      <Box sx={{ height: "80px", flexShrink: 0 }}>
        <ViewingArea
          currentAgenda={currentAgendaTitle}
          focusStatus={"focus"}
          timer={formatTime(timerSeconds)}
          totalTime={""}
          participantCount={participants.length}
          onInfoClick={() => setMeetingInfoOpen(true)}
          dockedTimerVisible={isTimerVisible && isTimerMinimized}
          dockedTime={formatTime(timerSeconds)}
          dockedTimerStatus={getTimerStatus()}
          onUndock={() => setIsTimerMinimized(false)}
        />
      </Box>

      {/* Content Area - 중앙 3단 레이아웃 */}
      <Box
        sx={{
          flex: 1,
          display: "flex",
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        {/* ✅ AgendaPanel 실제 WS 연결 */}
        <AgendaPanel
          agendas={agendasForAgendaPanel}
          isOpen={isAgendaOpen}
          onToggle={() => setIsAgendaOpen(!isAgendaOpen)}
          onAgendaAdd={handleAgendaAdd}
          onAgendaEdit={handleAgendaEdit}
          /**
           * 아래 2개는 AgendaPanel이 이런 props를 받을 때만 사용
           * - 만약 AgendaPanel에서 체크/삭제 이벤트를 내부에서 안 빼고 있다면,
           *   AgendaPanel에 onAgendaCheck/onAgendaRemove props를 추가하는게 정석
           */
          onAgendaCheck={handleAgendaToggleCheck}
          onAgendaRemove={handleAgendaRemove}
          onAgendaReorder={handleAgendaReorder}
        />

        <VideoPanel
          participants={participants}
          isScreenSharing={isScreenSharing}
          screenSharerId={isScreenSharing ? localParticipantId : null}
        />

        {/* ✅ SidePanel에 발언 큐/참가자 전달 */}
        <SidePanel
          activeTab={activeRightTab}
          onTabChange={setActiveRightTab}
          isOpen={isSidePanelOpen}
          onToggle={() => setIsSidePanelOpen(!isSidePanelOpen)}
          transcript={[]} // STT 붙이면 실제 transcript state로 교체
          speakQueue={speakQueueForSidePanel}
          participants={participants}
        />
      </Box>

      {/* Interaction Area - 하단 액션 버튼 */}
      <Box sx={{ height: "88px", flexShrink: 0 }}>
        <InteractionArea
          isMicOn={mediaDevice.audioEnabled}
          isCameraOn={mediaDevice.videoEnabled}
          isScreenSharing={isScreenSharing}
          isHandRaised={isUserInQueue}
          onMicToggle={handleMicToggle}
          onCameraToggle={handleCameraToggle}
          onScreenShareToggle={() => setIsScreenSharing(!isScreenSharing)}
          onSpeakRequest={handleSpeakRequest}
          onLeave={handleLeave}
          onTimerClick={() => setIsTimerDialogOpen(true)}
          onInviteClick={handleInviteClick}
          onSettingsClick={() => setDeviceSettingsOpen(true)}
        />
      </Box>

      {/* 회의 정보 다이얼로그 */}
      <MeetingInfoDialog
        open={meetingInfoOpen}
        onClose={() => setMeetingInfoOpen(false)}
        meetingData={meetingDataForDialog}
      />

      {/* 타이머 설정 다이얼로그 */}
      <TimerDialog
        open={isTimerDialogOpen}
        onClose={() => setIsTimerDialogOpen(false)}
        currentTimer={timerSeconds}
        onStart={(totalSeconds) => {
          // ✅ 기존 인라인 로직 대신 handleTimerStart로 통일(유지보수↑)
          handleTimerStart(totalSeconds);
        }}
      />

      {/* 플로팅 타이머 */}
      <FloatingTimer
        visible={isTimerVisible}
        isMinimized={isTimerMinimized}
        seconds={timerSeconds}
        totalSeconds={initialTimerSeconds}
        onExpand={() => setIsTimerMinimized(false)}
        onMinimize={() => setIsTimerMinimized(true)}
        onClose={handleTimerReset}
      />

      {/* 디바이스 설정 다이얼로그 */}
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

      {/* 초대 코드 모달 (호스트 최초 입장 시) */}
      <InviteCodeModal
        open={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        joinCode={meetingCode}
        title="회의 초대"
      />

      {/* 초대 링크 복사 Toast */}
      <Snackbar
        open={inviteToastOpen}
        autoHideDuration={2000}
        onClose={() => setInviteToastOpen(false)}
        message="초대 링크가 복사되었습니다!"
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </Box>
  );
};

export default MeetingRoomPage;
