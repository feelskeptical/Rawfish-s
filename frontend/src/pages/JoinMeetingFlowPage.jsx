import { useState, useEffect, useCallback } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Box,
  Container,
  Card,
  CardContent,
  useTheme,
  Alert,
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
  const { isAuthenticated, username, logout } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mediaLoading, setMediaLoading] = useState(true);

  const [meetingCode, setMeetingCode] = useState(
    searchParams.get("code") || "",
  );
  const [nickname, setNickname] = useState(username || "");
  const [meetingInfo, setMeetingInfo] = useState(null);
  const [meetingInfoLoading, setMeetingInfoLoading] = useState(false);

  const [errors, setErrors] = useState({});

  // Media settings
  const [mediaSettings, setMediaSettings] = useState({
    videoEnabled: true,
    audioEnabled: true,
  });

  // Update nickname when username changes
  useEffect(() => {
    if (username && !nickname) {
      setNickname(username);
    }
  }, [username, nickname]);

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
      setError(
        err.message || "회의를 찾을 수 없습니다. 회의 코드를 확인해주세요.",
      );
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

  const handleMediaChange = useCallback((videoEnabled, audioEnabled) => {
    setMediaSettings({ videoEnabled, audioEnabled });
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
      // POST 요청으로 실제 회의 입장
      const joinResponse = await meetingService.joinMeeting(
        meetingCode,
        nickname,
      );

      // Save nickname to localStorage (for guest users)
      if (!isAuthenticated) {
        localStorage.setItem("guestNickname", nickname);
      }

      // Navigate to meeting room with token, meetingId, userId
      navigate(`/meeting/${meetingCode}`, {
        state: {
          nickname,
          videoEnabled: mediaSettings.videoEnabled,
          audioEnabled: mediaSettings.audioEnabled,
          token: joinResponse.token,
          meetingId: joinResponse.meetingId,
          userId: joinResponse.userId,
        },
      });
    } catch (err) {
      console.error("Join meeting error:", err);
      setError(err.message || "회의 참가에 실패했습니다. 다시 시도해주세요.");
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
          {error && (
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
