import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams, useParams } from "react-router-dom";
import {
  Box,
  Container,
  Card,
  CardContent,
  useTheme,
  Alert,
  Typography,
} from "@mui/material";
import { LogIn } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import StepIndicatorHorizontal from "../components/common/StepIndicatorHorizontal";
import Step1EnterCode from "../components/join/steps/Step1EnterCode";
import Step2ConfirmMeeting from "../components/join/steps/Step2ConfirmMeeting";
import Step3MediaSetup from "../components/create/steps/Step3MediaSetup";
import StepActionButtons from "../components/common/StepActionButtons";
import AppHeader from "../components/common/AppHeader";
import { meetingService } from "../services/meetingService";
import { useAuth } from "../hooks/useAuth";
import { clearTokens } from "../utils/authUtils";

const STEPS = [
  {
    id: "enter-code",
    title: "회의 코드",
    description: "참가 코드 입력",
  },
  {
    id: "confirm",
    title: "정보 확인",
    description: "회의 정보 확인",
  },
  {
    id: "media-setup",
    title: "미디어 설정",
    description: "카메라와 마이크 확인",
  },
];

const JoinMeetingFlowPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { code: urlCode } = useParams();
  const { isAuthenticated, username, logout } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mediaLoading, setMediaLoading] = useState(true);

  // Get code from URL path parameter (/join/:code) or query parameter (?code=xxx)
  const [meetingCode, setMeetingCode] = useState(
    urlCode || searchParams.get("code") || "",
  );
  const [nickname, setNickname] = useState(username || "");
  const [meetingInfo, setMeetingInfo] = useState(null);
  const [meetingInfoLoading, setMeetingInfoLoading] = useState(false);

  const [errors, setErrors] = useState({});

  // Media settings (recover from sessionStorage if available)
  const [mediaSettings, setMediaSettings] = useState(() => {
    const savedVideo = sessionStorage.getItem("videoEnabled");
    const savedAudio = sessionStorage.getItem("audioEnabled");
    return {
      videoEnabled: savedVideo !== null ? savedVideo === "true" : true,
      audioEnabled: savedAudio !== null ? savedAudio === "true" : true,
      videoDeviceId: null,
      audioDeviceId: null,
    };
  });

  // Update nickname when username changes
  useEffect(() => {
    if (username) {
      setNickname(username);
      console.log("✅ Logged in user detected:", username);
    } else {
      // Load guest nickname from localStorage if not authenticated
      const guestNickname = localStorage.getItem("guestNickname");
      if (guestNickname && !nickname) {
        setNickname(guestNickname);
      }
      console.log("👤 Guest mode - no username");
    }
  }, [username]); // Remove nickname from dependencies to allow username to override

  // Auto-validate meeting code from URL if present
  useEffect(() => {
    const codeFromUrl = urlCode || searchParams.get("code");
    if (
      codeFromUrl &&
      codeFromUrl.length === 8 &&
      !meetingInfo &&
      !meetingInfoLoading
    ) {
      console.log("🔍 Auto-validating meeting code from URL:", codeFromUrl);
      // Automatically fetch meeting info if valid code is provided in URL
      fetchMeetingInfo(codeFromUrl).then((success) => {
        if (success) {
          console.log("✅ Meeting info loaded, skipping to step 2");
          setCurrentStep(2); // Skip to step 2 if meeting info loaded successfully
        } else {
          console.log("❌ Meeting info load failed, staying on step 1");
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run once on mount

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "meetingCode") {
      setMeetingCode(value);
    } else if (name === "nickname") {
      setNickname(value);
    }

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (error) setError("");
  };

  const validateStep = (step) => {
    const newErrors = {};

    if (step === 1) {
      if (!meetingCode.trim()) {
        newErrors.meetingCode = "회의 코드를 입력해주세요.";
      } else if (meetingCode.length !== 8) {
        newErrors.meetingCode = "8자리 회의 코드를 입력해주세요.";
      }
    } else if (step === 3) {
      if (!nickname.trim()) {
        newErrors.nickname = "닉네임을 입력해주세요.";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const fetchMeetingInfo = async (code) => {
    setMeetingInfoLoading(true);
    setError("");

    try {
      const response = await meetingService.getMeetingInfo(code);
      setMeetingInfo(response);
      return true;
    } catch (err) {
      // Handle different error cases with user-friendly messages
      let errorMessage = "회의를 찾을 수 없습니다. 회의 코드를 확인해주세요.";

      if (err.response?.status === 404) {
        errorMessage =
          "존재하지 않는 회의 코드입니다. 코드를 다시 확인해주세요.";
      } else if (err.response?.status === 401) {
        // 인증 실패 (토큰 만료 등) — 세션 정리 후 재시도 유도
        clearTokens();
        sessionStorage.clear();
        errorMessage = "인증이 만료되었습니다. 다시 시도해주세요.";
      } else if (err.response?.status === 400) {
        errorMessage =
          "잘못된 회의 코드 형식입니다. 8자리 코드를 입력해주세요.";
      } else if (err.message) {
        errorMessage = err.message;
      }

      setError(errorMessage);
      return false;
    } finally {
      setMeetingInfoLoading(false);
    }
  };

  const handleNext = async () => {
    if (!validateStep(currentStep)) {
      return;
    }

    // If step 1, fetch meeting info before moving to step 2
    if (currentStep === 1) {
      const success = await fetchMeetingInfo(meetingCode);
      if (!success) {
        return;
      }
    }

    if (currentStep < STEPS.length) {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
    } else {
      navigate("/");
    }
  };

  const handleMediaChange = useCallback((videoEnabled, audioEnabled, selectedDevices) => {
    setMediaSettings({
      videoEnabled,
      audioEnabled,
      videoDeviceId: selectedDevices?.video || null,
      audioDeviceId: selectedDevices?.audio || null,
    });
  }, []);

  const handleMediaLoadingChange = useCallback((isLoading) => {
    setMediaLoading(isLoading);
  }, []);

  const handleSubmit = async () => {
    if (!validateStep(currentStep)) {
      return;
    }

    setLoading(true);
    setError("");

    try {
      // For guest users, clean up ALL previous meeting data before joining
      if (!isAuthenticated) {
        console.log("🧹 Guest user: cleaning up ALL previous meeting data");
        // Clear sessionStorage
        sessionStorage.removeItem("meetingStartTime");
        sessionStorage.removeItem("timeOffset");
        sessionStorage.removeItem("meetingToken");
        sessionStorage.removeItem("meetingId");
        sessionStorage.removeItem("meetingCode");
        sessionStorage.removeItem("participantType");
        sessionStorage.removeItem("accessToken");
        sessionStorage.removeItem("videoEnabled");
        sessionStorage.removeItem("audioEnabled");
        // Clear localStorage (guest tokens)
        localStorage.removeItem("accessToken");
        // Note: Cookies are handled by the server (httpOnly)
      }

      // POST 요청으로 실제 회의 입장
      const joinResponse = await meetingService.joinMeeting(
        meetingCode,
        nickname,
      );

      // Save nickname to localStorage (for guest users)
      if (!isAuthenticated) {
        localStorage.setItem("guestNickname", nickname);
      }

      console.log("✅ Join response:", {
        meetingId: joinResponse.meetingId,
        userId: joinResponse.userId,
        token: joinResponse.token ? "present" : "missing",
        meetingStartTime: joinResponse.meetingStartTime,
        serverNow: joinResponse.serverNow,
      });

      // Save meeting session to sessionStorage for recovery on refresh
      // Store meetingStartTime and timeOffset (not serverNow, to avoid refresh issues)
      if (joinResponse.meetingStartTime && joinResponse.serverNow) {
        const parseTimeToTimestamp = (timeStr) => {
          const now = new Date();
          const [hours, minutes, secondsWithMs] = timeStr.split(":");
          const [seconds, ms = "0"] = secondsWithMs.split(".");
          return new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
            parseInt(hours, 10),
            parseInt(minutes, 10),
            parseInt(seconds, 10),
            parseInt(ms, 10),
          ).getTime();
        };

        const meetingStartTimestamp = parseTimeToTimestamp(
          joinResponse.meetingStartTime,
        );
        const serverNowTimestamp = parseTimeToTimestamp(joinResponse.serverNow);
        const clientNowMs = Date.now();
        const timeOffset = serverNowTimestamp - clientNowMs;

        sessionStorage.setItem(
          "meetingStartTime",
          meetingStartTimestamp.toString(),
        );
        sessionStorage.setItem("timeOffset", timeOffset.toString());
        sessionStorage.setItem("meetingCode", meetingCode);

        console.log("💾 Saved to sessionStorage:", {
          meetingStartTime: joinResponse.meetingStartTime,
          serverNow: joinResponse.serverNow,
          meetingStartTimestamp: new Date(meetingStartTimestamp).toISOString(),
          timeOffset: `${timeOffset}ms`,
          clientNow: new Date(clientNowMs).toISOString(),
        });
      } else {
        console.warn(
          "⚠️ meetingStartTime or serverNow missing from response, skipping sessionStorage save",
        );
      }

      // Navigate to meeting room with token, meetingId, userId
      navigate(`/meeting/${meetingCode}`, {
        state: {
          nickname,
          videoEnabled: mediaSettings.videoEnabled,
          audioEnabled: mediaSettings.audioEnabled,
          videoDeviceId: mediaSettings.videoDeviceId,
          audioDeviceId: mediaSettings.audioDeviceId,
          token: joinResponse.token,
          meetingId: joinResponse.meetingId,
          userId: joinResponse.userId,
          meetingStartTime: joinResponse.meetingStartTime,
          serverNow: joinResponse.serverNow,
          participantType: joinResponse.participantType,
        },
      });
    } catch (err) {
      console.error("Join meeting error:", err);

      // 백엔드 응답에서 에러 메시지 추출
      const backendMessage = err.response?.data?.message;

      // 404 에러 처리 - 회의가 존재하지 않거나 종료됨
      if (err.response?.status === 404) {
        setError(backendMessage || "회의를 찾을 수 없습니다. 회의가 종료되었거나 잘못된 코드입니다.");
        // 회의 정보 초기화
        setMeetingInfo(null);
        setCurrentStep(1);
        // sessionStorage 정리
        sessionStorage.removeItem("meetingToken");
        sessionStorage.removeItem("meetingId");
        sessionStorage.removeItem("meetingCode");
        sessionStorage.removeItem("participantType");
      } else if (err.response?.status === 401 || err.response?.status === 403) {
        setError(backendMessage || "회의에 참가할 권한이 없습니다.");
      } else if (err.response?.status === 410) {
        // 410 Gone - 회의가 종료됨
        setError(backendMessage || "이 회의는 이미 종료되었습니다.");
        setMeetingInfo(null);
        setCurrentStep(1);
      } else {
        setError(backendMessage || err.message || "회의 참가에 실패했습니다. 다시 시도해주세요.");
      }
    } finally {
      setLoading(false);
    }
  };

  const renderStep = () => {
    const stepVariants = {
      enter: { opacity: 0, x: 20 },
      center: { opacity: 1, x: 0 },
      exit: { opacity: 0, x: -20 },
    };

    switch (currentStep) {
      case 1:
        return (
          <motion.div
            key="step1"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3 }}
          >
            <Step1EnterCode
              meetingCode={meetingCode}
              onChange={handleChange}
              errors={errors}
              isLoggedIn={isAuthenticated}
            />
          </motion.div>
        );
      case 2:
        return (
          <motion.div
            key="step2"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3 }}
          >
            <Step2ConfirmMeeting
              meetingInfo={meetingInfo}
              loading={meetingInfoLoading}
            />
          </motion.div>
        );
      case 3:
        return (
          <motion.div
            key="step3"
            variants={stepVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3 }}
          >
            <Step3MediaSetup
              nickname={nickname}
              onNicknameChange={handleChange}
              errors={errors}
              onMediaChange={handleMediaChange}
              onLoadingChange={handleMediaLoadingChange}
            />
          </motion.div>
        );
      default:
        return null;
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: theme.palette.background.default,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Header */}
      <AppHeader
        isAuthenticated={isAuthenticated}
        username={username}
        onLogout={logout}
        variant="menu"
      />

      {/* Step Indicator */}
      <StepIndicatorHorizontal steps={STEPS} currentStep={currentStep} />

      {/* Main Content */}
      <Box
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pt: { xs: 2, sm: 3, md: 4 },
          pb: { xs: 4, sm: 6, md: 8 },
          px: { xs: 2, sm: 3 },
        }}
      >
        <Container maxWidth="md">
          {error && currentStep === 1 && (
            <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError("")}>
              <Box>
                <Typography variant="body1" sx={{ fontWeight: 600, mb: 0.5 }}>
                  {error}
                </Typography>
                {error.includes("존재하지 않는") && (
                  <Typography variant="body2" sx={{ mt: 1, opacity: 0.9 }}>
                    • 회의 코드가 정확한지 확인해주세요
                    <br />• 회의 주최자에게 올바른 코드를 받았는지 확인해주세요
                  </Typography>
                )}
                {(error.includes("종료된") || error.includes("접근 권한")) && (
                  <Typography variant="body2" sx={{ mt: 1, opacity: 0.9 }}>
                    이 회의는 이미 종료되었거나 접근이 제한되었습니다. 새로운
                    회의에 참가하려면 다른 코드를 입력해주세요.
                  </Typography>
                )}
              </Box>
            </Alert>
          )}

          {error && currentStep !== 1 && (
            <Alert severity="error" sx={{ mb: 3 }}>
              {error}
            </Alert>
          )}

          <Card
            sx={{
              bgcolor: theme.palette.background.paper,
              borderRadius: 4,
              border: `1px solid ${theme.palette.border.primary}`,
              boxShadow:
                "0 1px 3px rgba(0, 0, 0, 0.05), 0 10px 25px rgba(0, 0, 0, 0.05)",
            }}
          >
            <CardContent sx={{ p: { xs: 3, sm: 4, md: 6 } }}>
              <AnimatePresence mode="wait">{renderStep()}</AnimatePresence>

              {/* Action Buttons */}
              <StepActionButtons
                currentStep={currentStep}
                totalSteps={STEPS.length}
                onBack={handleBack}
                onNext={handleNext}
                onSubmit={handleSubmit}
                loading={loading || (currentStep === 3 && mediaLoading)}
                nextLoading={meetingInfoLoading && currentStep === 1}
                submitIcon={LogIn}
                submitLabel="회의 참가"
              />
            </CardContent>
          </Card>
        </Container>
      </Box>
    </Box>
  );
};

export default JoinMeetingFlowPage;
