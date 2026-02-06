/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable no-unused-vars */
// MeetingRoomPage.jsx
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Box,
  CircularProgress,
  Alert,
  IconButton,
  Typography,
  Portal,
  useMediaQuery,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import MeetingInfoDialog from "../components/meeting/MeetingInfoDialog";
import DesktopMeetingLayout from "../components/meeting/layouts/DesktopMeetingLayout";
import MobileMeetingLayout from "../components/meeting/layouts/MobileMeetingLayout";
import TimerDialog from "../components/meeting/TimerDialog";
import FloatingTimer from "../components/meeting/FloatingTimer";
import InviteCodeModal from "../components/create/InviteCodeModal";

import DeviceSettingsDialog from "../components/meeting/DeviceSettingsDialog";
import { useLiveKit as useOpenVidu } from "../hooks/useLiveKit"; // LiveKit (OpenVidu 3.x compatible)
import { useMeetingSocket } from "../hooks/useMeetingSocket";
import { useAiTranscription } from "../hooks/useAiTranscription";
import { useAuth } from "../hooks/useAuth";
import livekitService from "../services/livekitService";
import { MEETING_EVENT } from "../services/meetingWsService";
import { getAccessToken } from "../utils/authUtils";

const wsBaseUrl = import.meta.env.VITE_WS_BASE_URL;

const MeetingRoomPage = () => {
  const theme = useTheme();
  // 반응형 브레이크포인트 (600px 이하를 모바일로 취급)
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const location = useLocation();
  const navigate = useNavigate();
  const { roomId: meetingCode } = useParams();
  const { isAuthenticated } = useAuth();

  // Get nickname, media settings, token, meetingId, and userId from router state
  // If not available (e.g., after refresh), recover from sessionStorage
  const stateData = location.state || {};

  // Detect page reload (F5, browser refresh)
  // Browser's History API persists location.state across refreshes,
  // so we need to detect reload and prioritize sessionStorage values
  const isPageReload = useMemo(() => {
    try {
      const navEntries = performance.getEntriesByType("navigation");
      return navEntries.length > 0 && navEntries[0].type === "reload";
    } catch {
      return false;
    }
  }, []);

  // Recover media settings from sessionStorage (for refresh)
  const recoveredVideoEnabled = sessionStorage.getItem("videoEnabled");
  const recoveredAudioEnabled = sessionStorage.getItem("audioEnabled");

  // console.log("📦 [MeetingRoom] Recovery check:", {
  //   hasLocationState: !!location.state,
  //   isPageReload,
  //   stateDataKeys: Object.keys(stateData),
  //   recoveredVideoEnabled,
  //   recoveredAudioEnabled,
  // });

  // On page reload, prioritize sessionStorage values over location.state
  // because user may have changed settings during the meeting
  const {
    nickname = "Guest",
    videoEnabled: stateVideoEnabled,
    audioEnabled: stateAudioEnabled,
    videoDeviceId: stateVideoDeviceId = null,
    audioDeviceId: stateAudioDeviceId = null,
    token = null,
    roomUrl = null,
    isHost = false,
    isFirstJoin = false,
    meetingId = null,
    userId = null,
    meetingStartTime = null,
    serverNow = null,
    title = null,
  } = stateData;

  // Determine final media settings:
  // - On reload: use sessionStorage (reflects user's last settings)
  // - On fresh navigation: use location.state, fallback to sessionStorage, then defaults
  const videoEnabled =
    isPageReload && recoveredVideoEnabled !== null
      ? recoveredVideoEnabled === "true"
      : stateVideoEnabled !== undefined
        ? stateVideoEnabled
        : recoveredVideoEnabled !== null
          ? recoveredVideoEnabled === "true"
          : true;

  const audioEnabled =
    isPageReload && recoveredAudioEnabled !== null
      ? recoveredAudioEnabled === "true"
      : stateAudioEnabled !== undefined
        ? stateAudioEnabled
        : recoveredAudioEnabled !== null
          ? recoveredAudioEnabled === "true"
          : true;

  // console.log('📦 [MeetingRoom] Final media settings:', {
  //   videoEnabled,
  //   audioEnabled,
  //   isPageReload,
  //   fromSessionStorage: isPageReload && (recoveredVideoEnabled !== null || recoveredAudioEnabled !== null),
  // });

  const [storedMeetingToken] = useState(() => {
    try {
      return sessionStorage.getItem("meetingToken");
    } catch (error) {
      console.warn("Failed to read meetingToken from sessionStorage:", error);
      return null;
    }
  });

  const [storedMeetingId] = useState(() => {
    try {
      return sessionStorage.getItem("meetingId");
    } catch (error) {
      console.warn("Failed to read meetingId from sessionStorage:", error);
      return null;
    }
  });

  const effectiveMeetingToken = token || storedMeetingToken || null;
  const effectiveMeetingId = meetingId || storedMeetingId || meetingCode;
  const [participantType] = useState(() => {
    try {
      return sessionStorage.getItem("participantType");
    } catch (error) {
      console.warn(
        "Failed to read participantType from sessionStorage:",
        error,
      );
      return null;
    }
  });
  const isHostUser = participantType === "HOST" || isHost;

  // Track if user has valid entry to the meeting (null = checking, true = valid, false = invalid)
  const [isValidEntry, setIsValidEntry] = useState(null);

  // Validate meeting access - redirect if accessed directly without proper flow
  useEffect(() => {
    // If no location.state, user accessed URL directly (not through join flow)
    const hasValidEntry =
      location.state && (location.state.token || location.state.meetingId);

    // Check if recovery data matches current meeting code
    const storedCode = sessionStorage.getItem("meetingCode");
    const hasMatchingRecoveryData =
      storedCode === meetingCode &&
      sessionStorage.getItem("meetingToken") &&
      sessionStorage.getItem("meetingId");

    if (!hasValidEntry && !hasMatchingRecoveryData) {
      console.warn("⚠️ No valid meeting entry found, redirecting to join page");
      setIsValidEntry(false);
      // Clean up any stale data before redirect
      sessionStorage.removeItem("meetingStartTime");
      sessionStorage.removeItem("timeOffset");
      sessionStorage.removeItem("meetingToken");
      sessionStorage.removeItem("meetingId");
      sessionStorage.removeItem("meetingCode");
      sessionStorage.removeItem("participantType");
      sessionStorage.removeItem("videoEnabled");
      sessionStorage.removeItem("audioEnabled");
      sessionStorage.removeItem("title");
      navigate(`/join/${meetingCode}`, { replace: true });
    } else {
      console.log("✅ Valid meeting entry found");
      setIsValidEntry(true);
    }
  }, [location.state, meetingCode, navigate]);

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
    setSpeakingThreshold,
  } = useOpenVidu();

  const [activeRightTab, setActiveRightTab] = useState("transcript");
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenSharerId, setScreenSharerId] = useState(null);
  const [meetingInfoOpen, setMeetingInfoOpen] = useState(false);
  const [deviceSettingsOpen, setDeviceSettingsOpen] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(
    Boolean(isHost && isFirstJoin),
  );
  const [availableDevices, setAvailableDevices] = useState({
    videoDevices: [],
    audioDevices: [],
  });

  // Video effects state
  const [blurEnabled, setBlurEnabled] = useState(false);
  const [mirrorEnabled, setMirrorEnabled] = useState(true);
  const [blurSupported, setBlurSupported] = useState(true);
  const [virtualBackground, setVirtualBackground] = useState(null);

  // 마이크 캘리브레이션 상태 (보정 중에는 마이크 버튼 비활성화)
  const [isMicCalibrating, setIsMicCalibrating] = useState(false);

  const [toasts, setToasts] = useState([]);
  const toastTimersRef = useRef(new Map());
  const lastToastMessageRef = useRef({ message: "", at: 0 });
  const TOAST_DURATION_MS = 3000;
  const TOAST_MAX_VISIBLE = 4;
  const OFF_AGENDA_GLOW_MS = 12000;

  const [offAgendaActive, setOffAgendaActive] = useState(false);
  const offAgendaTimerRef = useRef(null);

  const [isAgendaOpen, setIsAgendaOpen] = useState(true);
  const [isSidePanelOpen, setIsSidePanelOpen] = useState(true);

  const [timerSeconds, setTimerSeconds] = useState(0);
  const [initialTimerSeconds, setInitialTimerSeconds] = useState(0);
  const [isTimerDialogOpen, setIsTimerDialogOpen] = useState(false);
  const [isTimerVisible, setIsTimerVisible] = useState(false);
  const [isTimerMinimized, setIsTimerMinimized] = useState(false);
  const timerCloseRequestedRef = useRef(false);
  const userMinimizedTimerRef = useRef(false); // 사용자가 직접 최소화했는지 추적

  // Meeting time sync (meetingStartTime from server)
  const meetingStartRef = useRef(null);
  const [meetingElapsedSeconds, setMeetingElapsedSeconds] = useState(0);
  const [timeOffset, setTimeOffset] = useState(0); // serverNow - clientNow (in ms)
  const [isQueueRequested, setIsQueueRequested] = useState(false);
  const meetingEndRef = useRef(false);
  const meetingInfoRef = useRef(null);
  const meetingElapsedRef = useRef(0);

  const formatElapsedLabel = (totalSeconds) => {
    const minutes = Math.floor((totalSeconds || 0) / 60);
    const seconds = Math.max(0, (totalSeconds || 0) % 60);
    return `${minutes.toString().padStart(2, "0")}:${seconds
      .toString()
      .padStart(2, "0")}`;
  };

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

  // ✅ AI 전사 Hook 사용 (speaker_id + meeting_id 전달)
  const {
    isConnected: isAiConnected,
    error: aiError,
    getProcessor,
  } = useAiTranscription({
    aiServerUrl: import.meta.env.VITE_AI_SERVER_URL,
    speakerId: userId || localUserId,
    meetingId: effectiveMeetingId,
    audioTrack: localAudioTrack,
    enabled: isAiTranscriptionEnabled,
    timeOffset,
    meetingStartTime: meetingStartRef.current,
  });

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
  }, []);

  const showToast = useCallback(
    (message, severity = "warning") => {
      if (!message) return;
      const now = Date.now();
      const last = lastToastMessageRef.current;
      if (last.message === message && now - last.at < 1500) return;
      lastToastMessageRef.current = { message, at: now };

      const id = `${now}-${Math.random().toString(16).slice(2)}`;
      setToasts((prev) => {
        const next = [...prev, { id, message, severity }];
        if (next.length > TOAST_MAX_VISIBLE) {
          const overflow = next.length - TOAST_MAX_VISIBLE;
          const removed = next.splice(0, overflow);
          removed.forEach((toast) => {
            const timer = toastTimersRef.current.get(toast.id);
            if (timer) {
              clearTimeout(timer);
              toastTimersRef.current.delete(toast.id);
            }
          });
        }
        return next;
      });

      const timer = setTimeout(() => removeToast(id), TOAST_DURATION_MS);
      toastTimersRef.current.set(id, timer);
    },
    [removeToast],
  );

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((timer) => clearTimeout(timer));
      toastTimersRef.current.clear();
    };
  }, []);

  const cleanupMediaElements = useCallback(() => {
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
  }, []);

  const finalizeLeaveSession = useCallback(async () => {
    await leaveSession(meetingCode);
    cleanupMediaElements();
    await new Promise((resolve) => setTimeout(resolve, 100));
  }, [leaveSession, meetingCode, cleanupMediaElements]);

  /**
   * Clean up meeting-related data from storage
   */
  const cleanupMeetingData = useCallback(() => {
    // Clean up sessionStorage - meeting-specific data
    sessionStorage.removeItem("meetingStartTime");
    sessionStorage.removeItem("timeOffset");
    sessionStorage.removeItem("meetingToken");
    sessionStorage.removeItem("meetingId");
    sessionStorage.removeItem("meetingCode");
    sessionStorage.removeItem("participantType");
    sessionStorage.removeItem("videoEnabled");
    sessionStorage.removeItem("audioEnabled");
    sessionStorage.removeItem("title");

    // For guest users, also clean up accessToken from sessionStorage
    // (Logged-in users keep their auth token in localStorage)
    if (!isAuthenticated) {
      sessionStorage.removeItem("accessToken");
      console.log("🧹 Guest user: cleared meeting tokens from sessionStorage");
    }

    console.log("🧹 Cleaned up meeting data from sessionStorage");
  }, [isAuthenticated]);

  const handleMeetingEnd = useCallback(async () => {
    if (meetingEndRef.current) return;
    meetingEndRef.current = true;
    if (!isHostUser) {
      showToast("회의가 종료되었습니다. 요약 페이지로 이동합니다.", "info");
    }
    const latestMeetingInfo = meetingInfoRef.current;
    const endInfo = {
      meetingId: effectiveMeetingId || meetingId || meetingCode || null,
      joinCode: latestMeetingInfo?.joinCode || meetingCode || null,
      title:
        latestMeetingInfo?.title ||
        title ||
        (meetingCode ? `Meeting (${meetingCode})` : "Meeting"),
      schedule: latestMeetingInfo?.schedule || null,
      duration: latestMeetingInfo?.duration || null,
      actualDurationSeconds: meetingElapsedRef.current,
      elapsedLabel: formatElapsedLabel(meetingElapsedRef.current),
    };
    try {
      sessionStorage.setItem("meetingEndInfo", JSON.stringify(endInfo));
    } catch (e) {
      console.warn("Failed to persist meeting end info:", e);
    }
    cleanupMeetingData();
    await finalizeLeaveSession();
    if (!isHostUser) {
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    if (isHostUser) {
      navigate(`/meeting/${meetingCode}/end`, {
        state: { endInfo },
      });
    } else {
      navigate("/summary", {
        state: { roomId: meetingId || meetingCode },
      });
    }
  }, [
    cleanupMeetingData,
    finalizeLeaveSession,
    navigate,
    meetingId,
    meetingCode,
    isHostUser,
    showToast,
    title,
    effectiveMeetingId,
  ]);

  const meetingWsAuthToken = getAccessToken() || null;

  const isMeetingWsEnabled = useMemo(() => {
    return Boolean(wsBaseUrl && effectiveMeetingId && meetingWsAuthToken);
  }, [wsBaseUrl, effectiveMeetingId, meetingWsAuthToken]);

  useEffect(() => {
    console.log(
      "[MeetingRoom] WS auth token present:",
      Boolean(meetingWsAuthToken),
      {
        meetingId: effectiveMeetingId,
        hasMeetingToken: Boolean(effectiveMeetingToken),
        hasAccessToken: Boolean(getAccessToken()),
        isMeetingWsEnabled,
      },
    );
  }, [
    meetingWsAuthToken,
    effectiveMeetingId,
    effectiveMeetingToken,
    isMeetingWsEnabled,
  ]);

  const {
    isConnected: isMeetingWsConnected,
    error: meetingWsError,
    queueUsers,
    agendas,
    sttItems,
    meetingInfo,
    enqueue,
    getQueue,
    dequeue,
    agendaSync,
    agendaAdd,
    agendaUpdate,
    agendaRemove,
    agendaCheck,
    agendaReorder,
    timer,
    offAgenda,
    timerStart,
    timerSync,
    timerEnd,
    endMeeting,
    meetingInfoSync,
  } = useMeetingSocket({
    wsBaseUrl,
    joinCode: meetingCode,
    meetingId: effectiveMeetingId, // POST 응답으로 받은 meetingId 사용
    enabled: isMeetingWsEnabled,
    onMeetingEnd: handleMeetingEnd,
    authTokenOverride: meetingWsAuthToken,
  });

  useEffect(() => {
    if (!isMeetingWsConnected) return;
    getQueue?.();
    agendaSync?.();
    timerSync?.();
    meetingInfoSync?.();
  }, [isMeetingWsConnected, getQueue, agendaSync, timerSync, meetingInfoSync]);

  useEffect(() => {
    meetingInfoRef.current = meetingInfo;
  }, [meetingInfo]);

  useEffect(() => {
    meetingElapsedRef.current = meetingElapsedSeconds;
  }, [meetingElapsedSeconds]);

  // ✅ AI 전사 연결 상태 로깅 (에러 발생 시에만)
  useEffect(() => {
    if (aiError) {
      console.log("[MeetingRoom] AI Transcription Error:", {
        enabled: isAiTranscriptionEnabled,
        connected: isAiConnected,
        audioTrack: !!localAudioTrack,
        userId: userId || localUserId,
        meetingId: effectiveMeetingId,
        meetingCode,
        error: aiError,
      });
    }
  }, [
    aiError,
    isAiTranscriptionEnabled,
    isAiConnected,
    localAudioTrack,
    localUserId,
    userId,
    effectiveMeetingId,
    meetingCode,
  ]);

  // ✅ 마이크 캘리브레이션 상태 추적 (보정 중에는 마이크 버튼 비활성화)
  useEffect(() => {
    // AI 연결 여부와 관계없이, 마이크가 켜져 있으면 체크 시작
    if (!mediaDevice.audioEnabled) {
      setIsMicCalibrating(false);
      return;
    }

    const checkCalibration = () => {
      const processor = getProcessor?.();
      const isCalibrating = processor?.isCalibrationInProgress?.() ?? false;

      // 디버그 로그 (처음 감지 시에만)
      if (isCalibrating && !isMicCalibrating) {
        console.log(
          "[MeetingRoom] 🎤 Calibration started, disabling mic button",
        );
        // 디버그용 토스트 - 확인 후 제거
        showToast("🎤 마이크 감도 보정 중...", "info");
      } else if (!isCalibrating && isMicCalibrating) {
        console.log("[MeetingRoom] 🎤 Calibration ended, enabling mic button");
        const newThreshold = processor?.getVadThreshold?.() ?? 30;
        // 비디오 테두리 임계값도 VAD와 동기화
        setSpeakingThreshold?.(newThreshold);
        showToast(`✅ 마이크 보정 완료 (임계값: ${newThreshold})`, "success");
      }

      setIsMicCalibrating(isCalibrating);
    };

    // 초기 체크
    checkCalibration();

    // 주기적 체크 (50ms - 더 빠르게)
    const interval = setInterval(checkCalibration, 50);

    return () => clearInterval(interval);
  }, [
    mediaDevice.audioEnabled,
    getProcessor,
    isMicCalibrating,
    showToast,
    setSpeakingThreshold,
  ]);

  useEffect(() => {
    if (!meetingWsError) return;
    const message =
      meetingWsError?.message || "미팅 WebSocket 오류가 발생했습니다.";
    if (message.includes("타이머가 존재하지 않습니다")) {
      return;
    }
    showToast(`Meeting WS Error: ${message}`, "warning");
  }, [meetingWsError, showToast]);

  useEffect(() => {
    if (!aiError) return;
    const message = aiError?.message || "AI 전사 연결 오류가 발생했습니다.";
    showToast(`AI 전사 오류: ${message}`, "warning");
  }, [aiError, showToast]);

  useEffect(() => {
    if (!offAgenda?.eventId) return;
    setOffAgendaActive(true);
    if (offAgendaTimerRef.current) {
      clearTimeout(offAgendaTimerRef.current);
    }
    offAgendaTimerRef.current = setTimeout(() => {
      setOffAgendaActive(false);
      offAgendaTimerRef.current = null;
    }, OFF_AGENDA_GLOW_MS);
  }, [offAgenda?.eventId, OFF_AGENDA_GLOW_MS]);

  useEffect(() => {
    return () => {
      if (offAgendaTimerRef.current) {
        clearTimeout(offAgendaTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof timer?.remainingSeconds === "number") {
      setTimerSeconds(timer.remainingSeconds);
    }
    if (typeof timer?.durationSeconds === "number") {
      setInitialTimerSeconds(timer.durationSeconds);
    }
  }, [timer?.remainingSeconds, timer?.durationSeconds]);

  useEffect(() => {
    const eventId = timer?.eventId;
    const eventType = timer?.eventType;
    const durationSeconds = timer?.durationSeconds || 0;
    if (!eventId) return;

    if (eventType === MEETING_EVENT.TIMER_START) {
      timerCloseRequestedRef.current = false;
      userMinimizedTimerRef.current = false; // 새 타이머 시작 시 리셋
      setIsTimerVisible(true);
      setIsTimerMinimized(false);
    } else if (eventType === MEETING_EVENT.TIMER_SYNC) {
      // 사용자가 직접 최소화한 경우 펼침 상태 유지
      if (durationSeconds > 0 && timer?.active && timer?.remainingSeconds > 0) {
        setIsTimerVisible(true);
        // 주의: isTimerMinimized는 건드리지 않음 - 사용자가 최소화했다면 유지
      }
    } else if (eventType === MEETING_EVENT.TIMER_END) {
      setTimerSeconds(0);
      // 호스트가 명시적으로 종료(X 버튼)한 경우에만 숨김
      if (timerCloseRequestedRef.current) {
        setIsTimerVisible(false);
      } else {
        // 시간이 자연스럽게 종료된 경우 - 타이머는 유지하고 펼침 (사용자 최소화 해제)
        userMinimizedTimerRef.current = false;
        setIsTimerMinimized(false);
      }
      timerCloseRequestedRef.current = false;
    }
  }, [
    timer?.eventId,
    timer?.eventType,
    timer?.durationSeconds,
    timer?.active,
    timer?.remainingSeconds,
  ]);

  // 0초가 되어도 타이머를 숨기지 않음 - 호스트가 X 버튼으로 직접 종료해야 함
  // 대신 최소화 상태에서 0초가 되면 자동으로 펼침 (단, 사용자가 직접 최소화한 경우는 유지)
  useEffect(() => {
    if (timer?.remainingSeconds === 0 && !timer?.active && isTimerMinimized) {
      // 최소화 상태에서 0초가 되면 펼침 (사용자가 직접 최소화한 경우는 제외)
      if (!userMinimizedTimerRef.current) {
        setIsTimerMinimized(false);
      }
    }
  }, [timer?.remainingSeconds, timer?.active, isTimerMinimized]);

  /**
   */
  const handleLeave = useCallback(async () => {
    cleanupMeetingData();
    await finalizeLeaveSession();
    navigate(`/meeting/${meetingCode}/end`, {
      state: { leftBySelf: true },
    });
  }, [cleanupMeetingData, finalizeLeaveSession, navigate, meetingCode]);

  const handleEndMeeting = useCallback(() => {
    if (!isMeetingWsConnected) {
      showToast("회의 종료를 위해 회의 연결을 확인해주세요.", "warning");
    }
    const ok = endMeeting?.();
    console.log("[MeetingRoom] Host end meeting clicked", {
      isMeetingWsConnected,
      meetingId: effectiveMeetingId,
      sent: ok,
    });
    if (ok === false) {
      showToast(
        "회의 종료 신호 전송에 실패했습니다. 연결 상태를 확인해주세요.",
        "warning",
      );
    }
  }, [isMeetingWsConnected, endMeeting, showToast, meetingId, meetingCode]);

  const handleLeaveClick = useCallback(async () => {
    if (isHostUser) {
      handleEndMeeting();
      return;
    }
    await handleLeave();
  }, [isHostUser, handleEndMeeting, handleLeave]);

  // Calculate time offset and meeting start time on mount (runs once)
  useEffect(() => {
    // Parse server times - can be either timestamp (number) or time string "HH:mm:ss"
    const parseTime = (timeValue) => {
      if (!timeValue) return null;
      // If already a number (timestamp), return as is
      if (typeof timeValue === "number") return timeValue;

      // Otherwise parse time string
      const today = new Date();
      const [hours, minutes, secondsWithMs] = timeValue.split(":");
      const [seconds, ms = "0"] = secondsWithMs.split(".");
      return new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate(),
        parseInt(hours, 10),
        parseInt(minutes, 10),
        parseInt(seconds, 10),
        parseInt(ms, 10),
      ).getTime();
    };

    // Try to get meeting start time from props first, then from sessionStorage
    const recoveredMeetingStartTime = sessionStorage.getItem("meetingStartTime")
      ? parseInt(sessionStorage.getItem("meetingStartTime"), 10)
      : null;
    const recoveredTimeOffset = sessionStorage.getItem("timeOffset")
      ? parseInt(sessionStorage.getItem("timeOffset"), 10)
      : null;

    const startTime = parseTime(meetingStartTime) || recoveredMeetingStartTime;
    if (!startTime) return;

    meetingStartRef.current = startTime;

    // Use recovered timeOffset if available (from sessionStorage on refresh)
    // Otherwise calculate from serverNow (first join)
    if (recoveredTimeOffset !== null) {
      setTimeOffset(recoveredTimeOffset);
      console.log("⏰ Time sync (recovered):", {
        meetingStartTime: new Date(startTime).toLocaleTimeString(),
        recoveredOffset: recoveredTimeOffset,
        offsetSeconds: (recoveredTimeOffset / 1000).toFixed(2),
      });
    } else if (serverNow) {
      const serverNowMs = parseTime(serverNow);
      const clientNowMs = Date.now();
      const calculatedOffset = serverNowMs - clientNowMs;

      setTimeOffset(calculatedOffset);
      console.log("⏰ Time sync (calculated):", {
        meetingStartTime: new Date(startTime).toLocaleTimeString(),
        serverNow:
          typeof serverNow === "number"
            ? new Date(serverNow).toLocaleTimeString()
            : serverNow,
        clientNow: new Date(clientNowMs).toISOString(),
        offset: calculatedOffset,
        offsetSeconds: (calculatedOffset / 1000).toFixed(2),
      });
    } else {
      console.warn("⚠️ No timeOffset or serverNow available, using 0 offset");
      setTimeOffset(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run only once on mount

  // Meeting elapsed timer (synchronized with server time)
  useEffect(() => {
    if (!sessionState.isConnected || !meetingStartRef.current) return;

    const tick = () => {
      const clientNow = Date.now();
      const serverNow = clientNow + timeOffset;
      const elapsed = Math.floor((serverNow - meetingStartRef.current) / 1000);
      setMeetingElapsedSeconds(Math.max(0, elapsed));
    };

    tick();
    const intervalId = setInterval(tick, 1000);
    return () => clearInterval(intervalId);
  }, [sessionState.isConnected, timeOffset]);

  /**
   */
  const guardMeetingWs = useCallback(() => {
    if (!isMeetingWsConnected) {
      console.warn("[MeetingRoomPage] Meeting WS not connected yet");
      return false;
    }
    return true;
  }, [isMeetingWsConnected]);

  const handleTimerStart = useCallback(
    (seconds) => {
      if (!isHostUser) return;
      if (!guardMeetingWs()) return;

      const ok = timerStart?.(seconds);
      if (ok === false) {
        showToast("타이머 시작 신호 전송에 실패했습니다.", "warning");
        return;
      }
      setIsTimerDialogOpen(false);
    },
    [isHostUser, guardMeetingWs, timerStart, showToast],
  );

  const handleTimerOpen = useCallback(() => {
    if (!isHostUser) return;
    setIsTimerDialogOpen(true);
  }, [isHostUser]);

  // Validate meeting code format (8 characters, not a route keyword)
  useEffect(() => {
    if (
      !meetingCode ||
      meetingCode.length !== 8 ||
      meetingCode === "join" ||
      meetingCode === "end"
    ) {
      console.error("Invalid meeting code:", meetingCode);
      navigate("/join", {
        replace: true,
        state: {
          error: "Invalid meeting code. Please enter a valid 8-character code.",
        },
      });
    }
  }, []); // Run only once on mount

  // OpenVidu session management
  useEffect(() => {
    // Skip if entry validation is still in progress or invalid
    if (isValidEntry !== true) {
      return;
    }

    // Skip if invalid meeting code
    if (
      !meetingCode ||
      meetingCode.length !== 8 ||
      meetingCode === "join" ||
      meetingCode === "end"
    ) {
      return;
    }

    const initSession = async () => {
      try {
        console.log("🔹 [MeetingRoom] initSession called:", {
          meetingCode,
          nickname,
          token: effectiveMeetingToken ? "present" : "missing",
          isHost,
          meetingId: effectiveMeetingId,
          userId,
          videoEnabled,
          audioEnabled,
          recoveredVideoEnabled: sessionStorage.getItem("videoEnabled"),
          recoveredAudioEnabled: sessionStorage.getItem("audioEnabled"),
        });

        // Pass token if available (from meeting creation)
        await joinSession(
          meetingCode,
          nickname,
          videoEnabled,
          audioEnabled,
          effectiveMeetingToken,
          stateVideoDeviceId,
          stateAudioDeviceId,
        );

        // Save initial media settings to sessionStorage for refresh recovery
        sessionStorage.setItem("videoEnabled", videoEnabled.toString());
        sessionStorage.setItem("audioEnabled", audioEnabled.toString());
        console.log("💾 Saved initial media settings:", {
          videoEnabled,
          audioEnabled,
        });
      } catch (error) {
        console.error("Failed to join session:", error);
        // Navigate back to join page on error (include meetingCode for easy rejoin)
        navigate(meetingCode ? `/join/${meetingCode}` : "/join", {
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
  }, [meetingCode, isValidEntry]);

  // Warn user before leaving page
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Load available devices when session connects (so they're ready for settings dialog)
  useEffect(() => {
    const loadDevices = async () => {
      if (sessionState.isConnected) {
        const devices = await getDevices();
        setAvailableDevices(devices);
      }
    };
    loadDevices();
  }, [sessionState.isConnected, getDevices]);

  // Refresh devices when settings dialog opens (in case new devices were connected)
  useEffect(() => {
    const loadDevices = async () => {
      if (deviceSettingsOpen) {
        const devices = await getDevices();
        setAvailableDevices(devices);
      }
    };
    loadDevices();
  }, [deviceSettingsOpen, getDevices]);

  // 장치 연결 해제 감지 및 처리
  useEffect(() => {
    if (!sessionState.isConnected) return;

    const handleDeviceDisconnected = async (deviceType, deviceId) => {
      console.log(
        `[MeetingRoom] Device disconnected: ${deviceType} (${deviceId})`,
      );

      if (deviceType === "audio") {
        showToast(
          "마이크 연결이 해제되었습니다. 다른 장치를 선택해주세요.",
          "warning",
        );
        // 다른 사용 가능한 오디오 장치로 전환 시도
        try {
          const devices = await getDevices();
          const availableAudio = devices.audioDevices?.find(
            (d) => d.deviceId !== deviceId,
          );
          if (availableAudio) {
            await switchAudioDevice(availableAudio.deviceId);
            showToast(
              `오디오가 "${availableAudio.label || "기본 마이크"}"로 전환되었습니다.`,
              "info",
            );
          }
        } catch (error) {
          console.error("[MeetingRoom] Failed to switch audio device:", error);
        }
      } else if (deviceType === "video") {
        showToast(
          "카메라 연결이 해제되었습니다. 다른 장치를 선택해주세요.",
          "warning",
        );
        // 다른 사용 가능한 비디오 장치로 전환 시도
        try {
          const devices = await getDevices();
          const availableVideo = devices.videoDevices?.find(
            (d) => d.deviceId !== deviceId,
          );
          if (availableVideo) {
            await switchVideoDevice(availableVideo.deviceId);
            showToast(
              `카메라가 "${availableVideo.label || "기본 카메라"}"로 전환되었습니다.`,
              "info",
            );
          }
        } catch (error) {
          console.error("[MeetingRoom] Failed to switch video device:", error);
        }
      }

      // 장치 목록 갱신
      const updatedDevices = await getDevices();
      setAvailableDevices(updatedDevices);
    };

    // livekitService에 콜백 등록
    livekitService.setDeviceDisconnectedCallback(handleDeviceDisconnected);

    return () => {
      livekitService.clearDeviceDisconnectedCallback();
    };
  }, [
    sessionState.isConnected,
    getDevices,
    switchAudioDevice,
    switchVideoDevice,
    showToast,
  ]);

  const handleTimerReset = useCallback(() => {
    if (isHostUser) {
      if (!guardMeetingWs()) return;
      timerCloseRequestedRef.current = true;
      const ok = timerEnd?.();
      if (ok === false) {
        showToast("타이머 종료 신호 전송에 실패했습니다.", "warning");
      }
      setIsTimerVisible(false);
      setTimerSeconds(0);
    } else {
      timerCloseRequestedRef.current = true;
      setIsTimerVisible(false);
    }
  }, [isHostUser, guardMeetingWs, timerEnd, showToast]);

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

  const transcriptItems = useMemo(() => {
    return (sttItems || []).map((item, index) => ({
      id: `${item.nickname || "user"}-${item.spokenAt || index}-${index}`,
      speaker: item.nickname || "Unknown",
      text: item.stt || "",
      timestamp: item.spokenAt || "",
      isPartial: false,
    }));
  }, [sttItems]);

  const meetingInfoParticipants = useMemo(() => {
    const list = meetingInfo?.participants;
    if (!Array.isArray(list)) return [];
    return list.map((participant, index) => ({
      id: participant.userId ?? `${participant.nickname || "user"}-${index}`,
      name: participant.nickname || "참가자",
      role:
        participant.participantType || participant.userType || "PARTICIPANT",
      isMicOn: true,
    }));
  }, [meetingInfo]);

  const liveParticipantsForInfo = useMemo(() => {
    return (participants || []).map((participant, index) => ({
      id: participant.id ?? `${participant.name || "user"}-${index}`,
      name:
        participant.name ||
        participant.nickname ||
        participant.userName ||
        "참가자",
      role: participant.isLocal ? "ME" : "PARTICIPANT",
      isMicOn:
        (participant.isMicOn ??
        participant.audioEnabled ??
        participant.audioEnabled === false)
          ? participant.audioEnabled
          : true,
    }));
  }, [participants]);

  const formatScheduleTime = useCallback((value) => {
    if (!value) return "";
    const parsed = Date.parse(value);
    if (Number.isNaN(parsed)) return String(value);
    return new Date(parsed).toLocaleString();
  }, []);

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

  const handleAgendaAdd = useCallback(
    (agendaInput) => {
      if (!isHostUser) return;
      if (!guardMeetingWs()) return;

      const title = String(agendaInput?.title || "새 안건").trim() || "새 안건";
      const rawMinutes = String(agendaInput?.estimatedMinutes ?? "");
      const minutesMatch = rawMinutes.match(/\d+/);
      const estimatedMinutes = minutesMatch ? Number(minutesMatch[0]) : 5;

      agendaAdd?.({
        title,
        sortOrder: (agendas?.length || 0) + 1,
        estimatedMinutes,
      });

      agendaSync?.();
    },
    [isHostUser, guardMeetingWs, agendaAdd, agendaSync, agendas],
  );

  const handleAgendaEdit = useCallback(
    (agenda) => {
      if (!isHostUser) return;
      if (!guardMeetingWs()) return;

      agendaUpdate?.({
        agendaId: agenda.id,
        title: agenda.title,
        estimatedMinutes: agenda.estimatedMinutes ?? 5,
      });

      agendaSync?.();
    },
    [isHostUser, guardMeetingWs, agendaUpdate, agendaSync],
  );

  const handleAgendaToggleCheck = useCallback(
    (agendaId, isChecked) => {
      if (!isHostUser) return;
      if (!guardMeetingWs()) return;

      agendaCheck?.({ agendaId, isChecked });
      agendaSync?.();
    },
    [isHostUser, guardMeetingWs, agendaCheck, agendaSync],
  );

  const handleAgendaRemove = useCallback(
    (agendaId) => {
      if (!isHostUser) return;
      if (!guardMeetingWs()) return;

      agendaRemove?.({ agendaId });
      agendaSync?.();
    },
    [isHostUser, guardMeetingWs, agendaRemove, agendaSync],
  );

  const handleAgendaReorder = useCallback(
    (reorderedAgendas) => {
      if (!isHostUser) return;
      agendaReorder?.(reorderedAgendas);
    },
    [isHostUser, agendaReorder],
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
  }, [guardMeetingWs, isQueueRequested, enqueue, dequeue, getQueue]);

  // Handle media toggle (save to sessionStorage for refresh recovery)
  const handleMicToggle = () => {
    const newState = !mediaDevice.audioEnabled;
    toggleMicrophone(newState);
    sessionStorage.setItem("audioEnabled", newState.toString());
  };

  const handleCameraToggle = () => {
    const newState = !mediaDevice.videoEnabled;
    toggleCamera(newState);
    sessionStorage.setItem("videoEnabled", newState.toString());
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
      console.error("Failed to toggle screen share:", error);
      // Reset state on error
      setIsScreenSharing(false);
      setScreenSharerId(null);
    }
  };

  // 화면 공유 상태 감지 (다른 참가자 또는 본인)
  useEffect(() => {
    // Check if any participant is sharing screen by checking LiveKit participants
    let foundScreenShare = false;

    participants.forEach((participant) => {
      const livekitParticipant = livekitService.getParticipantBySid(
        participant.id,
      );
      if (livekitParticipant && livekitParticipant.videoTrackPublications) {
        // Check if participant has screen share track
        livekitParticipant.videoTrackPublications.forEach((publication) => {
          if (publication.source === "screen_share") {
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

  const handleBlurChange = async (enabled) => {
    try {
      await livekitService.toggleBackgroundBlur(enabled);
      setBlurEnabled(enabled);
      showToast(
        enabled ? "배경 흐림이 적용되었습니다." : "배경 흐림이 해제되었습니다.",
        "success",
      );
    } catch (error) {
      console.error("Failed to toggle background blur:", error);
      setBlurSupported(false);
      showToast(
        "배경 흐림 기능을 사용할 수 없습니다. 브라우저가 지원하지 않을 수 있습니다.",
        "warning",
      );
    }
  };

  const handleMirrorChange = (enabled) => {
    setMirrorEnabled(enabled);
  };

  const handleVirtualBackgroundChange = async (imageUrl) => {
    try {
      await livekitService.setVirtualBackground(imageUrl);
      setVirtualBackground(imageUrl);
      if (imageUrl) {
        setBlurEnabled(false); // Virtual background overrides blur
        showToast("가상 배경이 적용되었습니다.", "success");
      } else {
        showToast("가상 배경이 해제되었습니다.", "success");
      }
    } catch (error) {
      console.error("Failed to set virtual background:", error);
      showToast("가상 배경 적용에 실패했습니다. 다시 시도해주세요.", "warning");
    }
  };

  const handleInviteClick = async () => {
    try {
      const inviteLink = `${window.location.origin}/join?code=${meetingCode}`;
      await navigator.clipboard.writeText(inviteLink);
      showToast("초대 링크가 복사되었습니다.", "success");
    } catch (error) {
      console.error("Failed to copy invite link:", error);
      showToast("초대 링크 복사에 실패했습니다.", "error");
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

  const focusStatus = offAgendaActive ? "off-track" : "focus";
  const offAgendaGlowShadow = `inset 0 0 0 2px ${alpha(
    theme.palette.error.main,
    0.45,
  )}, inset 0 0 55px ${alpha(
    theme.palette.error.main,
    0.35,
  )}, 0 0 24px ${alpha(theme.palette.error.main, 0.25)}`;
  const offAgendaGlowShadowStrong = `inset 0 0 0 2px ${alpha(
    theme.palette.error.main,
    0.6,
  )}, inset 0 0 70px ${alpha(
    theme.palette.error.main,
    0.5,
  )}, 0 0 32px ${alpha(theme.palette.error.main, 0.35)}`;

  const meetingTitle =
    meetingInfo?.title ||
    title ||
    (meetingCode ? `Meeting (${meetingCode})` : "Meeting");
  const scheduleStart = formatScheduleTime(
    meetingInfo?.schedule?.startDateTime,
  );
  const scheduleEnd = formatScheduleTime(
    meetingInfo?.schedule?.estimatedEndDateTime,
  );
  const scheduleDuration = formatScheduleTime(
    meetingInfo?.schedule?.estimatedDuration,
  );
  const participantsForDialog =
    meetingInfoParticipants.length > 0
      ? meetingInfoParticipants
      : liveParticipantsForInfo;

  const meetingDataForDialog = {
    title: meetingTitle,
    meetingId: meetingInfo?.joinCode || meetingCode || effectiveMeetingId,
    startTime: scheduleStart || undefined,
    endTime: scheduleEnd || undefined,
    duration: scheduleDuration || undefined,
    currentAgenda: currentAgendaTitle,
    focusStatus,
    timer: formatTime(timerSeconds),
    totalTime: formatTime(meetingElapsedSeconds),
    participantCount:
      meetingInfoParticipants.length > 0
        ? meetingInfoParticipants.length
        : participants.length,
    agendas: agendasForAgendaPanel,
    participants: participantsForDialog,
    speakQueue: speakQueueForSidePanel,
    transcript: transcriptItems,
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
      {/* 반응형 레이아웃 - 모바일/데스크톱 분기 */}
      {isMobile ? (
        <MobileMeetingLayout
          // ViewingArea props
          currentAgendaTitle={currentAgendaTitle}
          focusStatus={focusStatus}
          formattedTimer={formatTime(timerSeconds)}
          formattedTotalTime={formatTime(meetingElapsedSeconds)}
          participantCount={participants.length}
          onInfoClick={() => setMeetingInfoOpen(true)}
          dockedTimerVisible={isTimerVisible && isTimerMinimized}
          dockedTimerStatus={getTimerStatus()}
          onUndock={() => {
            userMinimizedTimerRef.current = false;
            setIsTimerMinimized(false);
          }}
          // AgendaPanel props
          agendas={agendasForAgendaPanel}
          isAgendaOpen={isAgendaOpen}
          onAgendaToggle={() => setIsAgendaOpen(!isAgendaOpen)}
          onAgendaAdd={handleAgendaAdd}
          onAgendaEdit={handleAgendaEdit}
          onAgendaCheck={handleAgendaToggleCheck}
          onAgendaRemove={handleAgendaRemove}
          onAgendaReorder={handleAgendaReorder}
          canManageAgenda={isHostUser}
          // VideoPanel props
          participants={participants}
          isScreenSharing={isScreenSharing}
          screenSharerId={screenSharerId}
          mirrorEnabled={mirrorEnabled}
          isVideoLoading={!sessionState.isConnected}
          // SidePanel props
          activeRightTab={activeRightTab}
          onRightTabChange={setActiveRightTab}
          isSidePanelOpen={isSidePanelOpen}
          onSidePanelToggle={() => setIsSidePanelOpen(!isSidePanelOpen)}
          transcriptItems={transcriptItems}
          speakQueue={speakQueueForSidePanel}
          // InteractionArea props
          isMicOn={mediaDevice.audioEnabled}
          isCameraOn={mediaDevice.videoEnabled}
          isHandRaised={isQueueRequested}
          isHost={isHostUser}
          onMicToggle={handleMicToggle}
          onCameraToggle={handleCameraToggle}
          onScreenShareToggle={handleScreenShareToggle}
          onSpeakRequest={handleSpeakRequest}
          onLeave={handleLeaveClick}
          onTimerClick={handleTimerOpen}
          onInviteClick={handleInviteClick}
          onSettingsClick={() => setDeviceSettingsOpen(true)}
          micDisabled={!sessionState.isConnected || isMicCalibrating}
          micDisabledReason={!sessionState.isConnected ? "연결 중..." : "보정 중..."}
          cameraDisabled={!sessionState.isConnected}
          cameraDisabledReason="연결 중..."
          screenShareDisabled={!sessionState.isConnected || (isScreenSharing && screenSharerId !== localParticipantId)}
          screenShareDisabledReason={!sessionState.isConnected ? "연결 중..." : "다른 참가자가 화면 공유 중"}
          // Off-agenda glow effect
          offAgendaActive={offAgendaActive}
          offAgendaGlowShadow={offAgendaGlowShadow}
          offAgendaGlowShadowStrong={offAgendaGlowShadowStrong}
        />
      ) : (
        <DesktopMeetingLayout
          // ViewingArea props
          currentAgendaTitle={currentAgendaTitle}
          focusStatus={focusStatus}
          formattedTimer={formatTime(timerSeconds)}
          formattedTotalTime={formatTime(meetingElapsedSeconds)}
          participantCount={participants.length}
          onInfoClick={() => setMeetingInfoOpen(true)}
          dockedTimerVisible={isTimerVisible && isTimerMinimized}
          dockedTimerStatus={getTimerStatus()}
          onUndock={() => {
            userMinimizedTimerRef.current = false;
            setIsTimerMinimized(false);
          }}
          // AgendaPanel props
          agendas={agendasForAgendaPanel}
          isAgendaOpen={isAgendaOpen}
          onAgendaToggle={() => setIsAgendaOpen(!isAgendaOpen)}
          onAgendaAdd={handleAgendaAdd}
          onAgendaEdit={handleAgendaEdit}
          onAgendaCheck={handleAgendaToggleCheck}
          onAgendaRemove={handleAgendaRemove}
          onAgendaReorder={handleAgendaReorder}
          canManageAgenda={isHostUser}
          // VideoPanel props
          participants={participants}
          isScreenSharing={isScreenSharing}
          screenSharerId={screenSharerId}
          mirrorEnabled={mirrorEnabled}
          isVideoLoading={!sessionState.isConnected}
          // SidePanel props
          activeRightTab={activeRightTab}
          onRightTabChange={setActiveRightTab}
          isSidePanelOpen={isSidePanelOpen}
          onSidePanelToggle={() => setIsSidePanelOpen(!isSidePanelOpen)}
          transcriptItems={transcriptItems}
          speakQueue={speakQueueForSidePanel}
          // InteractionArea props
          isMicOn={mediaDevice.audioEnabled}
          isCameraOn={mediaDevice.videoEnabled}
          isHandRaised={isQueueRequested}
          isHost={isHostUser}
          onMicToggle={handleMicToggle}
          onCameraToggle={handleCameraToggle}
          onScreenShareToggle={handleScreenShareToggle}
          onSpeakRequest={handleSpeakRequest}
          onLeave={handleLeaveClick}
          onTimerClick={handleTimerOpen}
          onInviteClick={handleInviteClick}
          onSettingsClick={() => setDeviceSettingsOpen(true)}
          micDisabled={!sessionState.isConnected || isMicCalibrating}
          micDisabledReason={!sessionState.isConnected ? "연결 중..." : "보정 중..."}
          cameraDisabled={!sessionState.isConnected}
          cameraDisabledReason="연결 중..."
          screenShareDisabled={!sessionState.isConnected || (isScreenSharing && screenSharerId !== localParticipantId)}
          screenShareDisabledReason={!sessionState.isConnected ? "연결 중..." : "다른 참가자가 화면 공유 중"}
          // Off-agenda glow effect
          offAgendaActive={offAgendaActive}
          offAgendaGlowShadow={offAgendaGlowShadow}
          offAgendaGlowShadowStrong={offAgendaGlowShadowStrong}
        />
      )}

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
        onExpand={() => {
          userMinimizedTimerRef.current = false;
          setIsTimerMinimized(false);
        }}
        onMinimize={() => {
          userMinimizedTimerRef.current = true;
          setIsTimerMinimized(true);
        }}
        onClose={handleTimerReset}
        canClose={isHostUser}
        autoExpandOnEnd={isHostUser}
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
        blurEnabled={blurEnabled}
        mirrorEnabled={mirrorEnabled}
        onBlurChange={handleBlurChange}
        onMirrorChange={handleMirrorChange}
        blurSupported={blurSupported}
        virtualBackground={virtualBackground}
        onVirtualBackgroundChange={handleVirtualBackgroundChange}
        onRecalibrate={() => {
          const processor = getProcessor?.();
          if (processor?.recalibrate) {
            processor.recalibrate();
            showToast("🎤 마이크 감도 재보정을 시작합니다.", "info");
          }
        }}
        isCalibrating={isMicCalibrating}
        currentVadThreshold={getProcessor?.()?.getVadThreshold?.()}
        getProcessor={getProcessor}
        isVadEnabled={isAiTranscriptionEnabled && isAiConnected}
      />

      <InviteCodeModal
        open={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        joinCode={meetingCode}
        title="회의 초대"
      />

      <Portal>
        <Box
          sx={{
            position: "fixed",
            top: 16,
            right: 16,
            display: "flex",
            flexDirection: "column",
            gap: 1.5,
            width: "min(92vw, 380px)",
            zIndex: 2000,
          }}
        >
          <AnimatePresence mode="popLayout">
            {toasts.map((toast) => {
              const meta =
                toast.severity === "success"
                  ? {
                      label: "성공",
                      color: theme.palette.success.main,
                      icon: <CheckCircle2 size={18} />,
                    }
                  : toast.severity === "error"
                    ? {
                        label: "오류",
                        color: theme.palette.error.main,
                        icon: <XCircle size={18} />,
                      }
                    : toast.severity === "warning"
                      ? {
                          label: "주의",
                          color: theme.palette.warning.main,
                          icon: <AlertTriangle size={18} />,
                        }
                      : {
                          label: "알림",
                          color: theme.palette.info.main,
                          icon: <Info size={18} />,
                        };

              return (
                <motion.div
                  key={toast.id}
                  initial={{ opacity: 0, x: 50, scale: 0.95 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 50, scale: 0.95 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  layout
                >
                  <Box
                    role="status"
                    aria-live="polite"
                    sx={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 1.5,
                      px: 2,
                      py: 1.5,
                      borderRadius: 2,
                      border: `1px solid ${alpha(meta.color, 0.35)}`,
                      bgcolor: theme.palette.background.paper,
                      boxShadow: `0 10px 28px ${alpha(theme.palette.common.black, 0.28)}`,
                      borderLeft: `4px solid ${meta.color}`,
                    }}
                  >
                    <Box sx={{ color: meta.color, mt: 0.2 }}>{meta.icon}</Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography
                        sx={{
                          fontSize: "12px",
                          fontWeight: 700,
                          color: meta.color,
                          letterSpacing: "0.3px",
                          mb: 0.25,
                        }}
                      >
                        {meta.label}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: "14px",
                          lineHeight: 1.4,
                          color: theme.palette.text.primary,
                          wordBreak: "break-word",
                        }}
                      >
                        {toast.message}
                      </Typography>
                    </Box>
                    <IconButton
                      size="small"
                      onClick={() => removeToast(toast.id)}
                      sx={{
                        color: theme.palette.text.secondary,
                        mt: -0.5,
                      }}
                    >
                      <X size={16} />
                    </IconButton>
                  </Box>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </Box>
      </Portal>
    </Box>
  );
};

export default MeetingRoomPage;
