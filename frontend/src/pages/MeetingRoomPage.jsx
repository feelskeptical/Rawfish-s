/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable no-unused-vars */
// MeetingRoomPage.jsx
import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Box, CircularProgress, Alert } from "@mui/material";
import ViewingArea from "../components/meeting/ViewingArea";
import AgendaPanel from "../components/meeting/AgendaPanel";
import VideoPanel from "../components/meeting/VideoPanel";
import SidePanel from "../components/meeting/SidePanel";
import InteractionArea from "../components/meeting/InteractionArea";
import MeetingInfoDialog from "../components/meeting/MeetingInfoDialog";
import TimerDialog from "../components/meeting/TimerDialog";
import FloatingTimer from "../components/meeting/FloatingTimer";

import {
  cleanupAllMeetingMedia,
  registerMediaStream,
  registerCleanup,
} from "../utils/mediaRegistry";
import DeviceSettingsDialog from "../components/meeting/DeviceSettingsDialog";
import { useOpenVidu } from "../hooks/useOpenVidu";

const MeetingRoomPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { roomId: meetingCode } = useParams();

  // Get nickname and media settings from router state
  const { nickname, videoEnabled, audioEnabled } = location.state || {
    nickname: "Guest",
    videoEnabled: true,
    audioEnabled: true,
  };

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
  const [availableDevices, setAvailableDevices] = useState({
    videoDevices: [],
    audioDevices: [],
  });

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

  // =========================
  // ✅ 1) DOM 기반 트랙 정리
  // =========================
  const stopAllMediaTracksFromDOM = useCallback(() => {
    const mediaElements = document.querySelectorAll("video, audio");

    mediaElements.forEach((el) => {
      try {
        const stream = el.srcObject;
        if (stream && typeof stream.getTracks === "function") {
          stream.getTracks().forEach((track) => track.stop());
        }
        el.srcObject = null;
      } catch (_) {
        // noop
      }
    });
  }, []);

  // =========================
  // ✅ 2) 레지스트리 기반 트랙/세션 정리
  // =========================
  const stopAllMeetingMedia = useCallback(() => {
    // DOM에 붙은 트랙 정리
    stopAllMediaTracksFromDOM();

    // DOM에 안 붙은 트랙/cleanup 정리 (핵심)
    cleanupAllMeetingMedia();
  }, [stopAllMediaTracksFromDOM]);

  /**
   * ✅ 나가기 핸들러
   * - 트랙/세션 정리 후 summary로 이동
   */
  const handleLeave = useCallback(() => {
    stopAllMeetingMedia();
    navigate(`/summary`);
  }, [navigate, meetingCode, stopAllMeetingMedia]);

  /**
   * ✅ 언마운트 시에도 무조건 정리
   */
  useEffect(() => {
    return () => {
      stopAllMeetingMedia();
    };
  }, [stopAllMeetingMedia]);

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

  // OpenVidu session management
  useEffect(() => {
    const initSession = async () => {
      try {
        await joinSession(meetingCode, nickname, videoEnabled, audioEnabled);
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

  const handleTimerStart = (seconds) => {
    setTimerSeconds(seconds);
    setInitialTimerSeconds(seconds);
    setIsTimerRunning(true);
    setIsTimerVisible(true);
    setIsTimerMinimized(false); // 시작 시 펼침 상태로
    setIsTimerDialogOpen(false);
  };

  const handleTimerReset = () => {
    setIsTimerRunning(false);
    setTimerSeconds(0);
    setIsTimerVisible(false);
  };

  const formatTime = (totalSeconds) => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds
      .toString()
      .padStart(2, "0")}`;
  };

  // Mock data
  const meetingData = {
    title: "MVP 기능 확정 회의",
    currentAgenda: "메인 안건: MVP 기능 확정",
    focusStatus: "focus",
    timer: "25:30",
    totalTime: "1:15:30",
    participantCount: 5,
    agendas: [
      {
        id: 1,
        title: "개최 및 아이스브레이킹",
        duration: "5분",
        status: "completed",
      },
      {
        id: 2,
        title: "지난 주 이슈 리뷰",
        duration: "10분",
        status: "completed",
      },
      {
        id: 3,
        title: "메인 안건: MVP 기능 확정",
        duration: "30분",
        status: "current",
      },
      {
        id: 4,
        title: "업무 분장 및 일정 수립",
        duration: "10분",
        status: "pending",
      },
      { id: 5, title: "폐회", duration: "5분", status: "pending" },
    ],
    participants: [
      {
        id: 1,
        name: "이상현",
        role: "Frontend Lead",
        isSpeaking: true,
        isMicOn: true,
        isCameraOn: true,
      },
      {
        id: 2,
        name: "김채윤",
        role: "Backend Lead",
        isSpeaking: false,
        isMicOn: true,
        isCameraOn: true,
      },
      {
        id: 3,
        name: "박준영",
        role: "AI Lead",
        isSpeaking: false,
        isMicOn: false,
        isCameraOn: true,
      },
      {
        id: 4,
        name: "김성민",
        role: "Frontend",
        isSpeaking: false,
        isMicOn: true,
        isCameraOn: false,
      },
      {
        id: 5,
        name: "선영욱",
        role: "Backend",
        isSpeaking: false,
        isMicOn: true,
        isCameraOn: true,
      },
    ],
    speakQueue: [
      { id: 1, name: "김채윤", waitTime: "2분 30초" },
      { id: 2, name: "박준영", waitTime: "0분 10초" },
    ],
    transcript: [
      {
        speaker: "이상현",
        text: "이번 MVP 기능 명세에 대해서 다시 한 번 정리가 필요할 것 같습니다. PO 기능까지는 어떻게 생각하시나요?",
        timestamp: "25:28",
        isPartial: false,
      },
      {
        speaker: "김채윤",
        text: "백엔드 쪽에서는 WebRTC 서버 구축이 시간이 좀 걸릴 것으로 예상됩니다.",
        timestamp: "25:15",
        isPartial: false,
      },
      {
        speaker: "이상현",
        text: "네, 알겠습니다. 그럼 OpenVidu 사용을 고려해보는 것은 어떨까요?",
        timestamp: "24:50",
        isPartial: true,
      },
    ],
  };

  const getTimerStatus = () => {
    if (timerSeconds === 0 && initialTimerSeconds > 0) return "ended";
    if (timerSeconds > 0 && timerSeconds <= 60) return "warning";
    return "normal";
  };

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
      {/* Viewing Area - 상단 정보 영역 */}
      <Box sx={{ height: "80px", flexShrink: 0 }}>
        <ViewingArea
          currentAgenda={meetingData.currentAgenda}
          focusStatus={meetingData.focusStatus}
          timer={meetingData.timer}
          totalTime={meetingData.totalTime}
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
        <AgendaPanel
          agendas={meetingData.agendas}
          isOpen={isAgendaOpen}
          onToggle={() => setIsAgendaOpen(!isAgendaOpen)}
          onAgendaAdd={() => console.log("Add agenda")}
          onAgendaEdit={(agenda) => console.log("Edit agenda", agenda)}
        />

        {/* ✅ 핵심: VideoPanel(혹은 스트림 생성 컴포넌트)에 registry 함수 전달 */}
        <VideoPanel
          participants={participants}
          isScreenSharing={isScreenSharing}
          screenSharerId={isScreenSharing ? 1 : null}
          registerMediaStream={registerMediaStream}
          registerCleanup={registerCleanup}
        />

        <SidePanel
          activeTab={activeRightTab}
          onTabChange={setActiveRightTab}
          isOpen={isSidePanelOpen}
          onToggle={() => setIsSidePanelOpen(!isSidePanelOpen)}
          transcript={meetingData.transcript}
          speakQueue={meetingData.speakQueue}
          participants={meetingData.participants}
        />
      </Box>

      {/* Interaction Area - 하단 액션 버튼 */}
      <Box sx={{ height: "88px", flexShrink: 0 }}>
        <InteractionArea
          isMicOn={mediaDevice.audioEnabled}
          isCameraOn={mediaDevice.videoEnabled}
          isScreenSharing={isScreenSharing}
          onMicToggle={handleMicToggle}
          onCameraToggle={handleCameraToggle}
          onScreenShareToggle={() => setIsScreenSharing(!isScreenSharing)}
          onSpeakRequest={() => console.log("Speak request")}
          onLeave={handleLeave}
          onTimerClick={() => setIsTimerDialogOpen(true)}
          onSettingsClick={() => setDeviceSettingsOpen(true)}
        />
      </Box>

      {/* 회의 정보 다이얼로그 */}
      <MeetingInfoDialog
        open={meetingInfoOpen}
        onClose={() => setMeetingInfoOpen(false)}
        meetingData={meetingData}
      />

      {/* 타이머 설정 다이얼로그 */}
      <TimerDialog
        open={isTimerDialogOpen}
        onClose={() => setIsTimerDialogOpen(false)}
        currentTimer={timerSeconds}
        onStart={() => {
          if (timerSeconds <= 0) return;
          setIsTimerRunning(true);
          setIsTimerVisible(true);
          setIsTimerMinimized(false);
          setIsTimerDialogOpen(false);
        }}
        onUpdate={(newTime) => {
          setTimerSeconds(newTime);
          setInitialTimerSeconds(newTime);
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
    </Box>
  );
};

export default MeetingRoomPage;
