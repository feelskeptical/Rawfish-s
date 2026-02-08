import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Container,
  Card,
  CardContent,
  useTheme,
  Alert,
} from "@mui/material";
import { Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import StepIndicatorHorizontal from "../components/common/StepIndicatorHorizontal";
import Step1BasicInfo from "../components/create/steps/Step1BasicInfo";
import Step2Agendas from "../components/create/steps/Step2Agendas";
import Step3MediaSetup from "../components/create/steps/Step3MediaSetup";
import StepActionButtons from "../components/common/StepActionButtons";
import AppHeader from "../components/common/AppHeader";
import { meetingService } from "../services/meetingService";
import { useAuth } from "../hooks/useAuth";

const STEPS = [
  {
    id: "basic-info",
    title: "기본 정보",
    description: "회의 제목과 설명",
  },
  {
    id: "agendas",
    title: "안건 설정",
    description: "회의 안건 추가",
  },
  {
    id: "media-setup",
    title: "미디어 설정",
    description: "카메라와 마이크 확인",
  },
];

const CreateMeetingFlowPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { isAuthenticated, username, logout } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [mediaLoading, setMediaLoading] = useState(true);
  const [mediaStatus, setMediaStatus] = useState({
    permissionDenied: false,
    hasAnyDevices: true,
    canUseMedia: false,
    loading: true,
  });

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    nickname: "",
  });

  const [agendas, setAgendas] = useState([
    { id: Date.now(), title: "", estimatedTime: "" },
  ]);

  const [errors, setErrors] = useState({});

  const [mediaSettings, setMediaSettings] = useState({
    videoEnabled: true,
    audioEnabled: true,
    videoDeviceId: null,
    audioDeviceId: null,
  });

  useEffect(() => {
    const user = localStorage.getItem("user");
    if (!user) return;
    try {
      const parsedUser = JSON.parse(user);
      setFormData((prev) => ({
        ...prev,
        nickname: parsedUser.username || parsedUser.name || "",
      }));
    } catch (e) {
      console.error("Failed to parse user from local storage", e);
    }
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (error) setError("");
  };

  const handleAddAgenda = () => {
    setAgendas((prev) => [
      ...prev,
      { id: Date.now(), title: "", estimatedTime: "" },
    ]);
  };

  const handleUpdateAgenda = (index, field, value) => {
    setAgendas((prev) =>
      prev.map((agenda, i) =>
        i === index ? { ...agenda, [field]: value } : agenda,
      ),
    );
    if (errors.agendas) {
      setErrors((prev) => ({ ...prev, agendas: "" }));
    }
  };

  const handleDeleteAgenda = (index) => {
    setAgendas((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSetAgendas = (newAgendas) => {
    setAgendas(
      newAgendas.map((agenda, index) => ({
        ...agenda,
        id: Date.now() + index,
        estimatedTime: String(agenda.estimatedTime ?? "").replace(
          /[^0-9]/g,
          "",
        ),
      })),
    );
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

  const handleMediaStatusChange = useCallback((status) => {
    setMediaStatus(status);
  }, []);

  const validateStep = (step) => {
    const newErrors = {};

    if (step === 1) {
      if (!formData.title.trim()) {
        newErrors.title = "회의 제목을 입력해주세요.";
      }
      if (!formData.description.trim()) {
        newErrors.description = "회의 설명을 입력해주세요.";
      }
    } else if (step === 3) {
      if (!formData.nickname.trim()) {
        newErrors.nickname = "닉네임을 입력해주세요.";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (!validateStep(currentStep)) {
      return;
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

  const handleSubmit = async () => {
    if (!validateStep(currentStep)) {
      return;
    }

    if (currentStep === 3 && (!mediaStatus.canUseMedia || mediaLoading)) {
      setError("카메라/마이크 권한 또는 장치를 확인한 뒤 다시 시도해주세요.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const trimmedDescription = formData.description.trim();
      const meetingPayload = {
        title: formData.title.trim(),
        nickname: formData.nickname.trim(),
        description: trimmedDescription,
      };
      console.log("🔍 [createMeeting] payload:", meetingPayload);
      const meetingData = await meetingService.createMeeting(meetingPayload);

      const meetingResponse = meetingData?.data ?? meetingData;
      const {
        title,
        meetingId,
        userId,
        joinCode,
        token,
        roomUrl,
        meetingStartTime,
        serverNow,
        participantType,
      } = meetingResponse || {};
      const meetingCode =
        joinCode || meetingResponse?.roomId || meetingData?.roomId;

      console.log("✅ Meeting created:", {
        meetingId,
        userId,
        joinCode,
        token: token ? "present" : "missing",
        meetingCode,
        meetingStartTime,
        serverNow,
      });

      // Save meeting session to sessionStorage for recovery on refresh
      // Store meetingStartTime and timeOffset (not serverNow, to avoid refresh issues)
      if (meetingStartTime && serverNow) {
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

        const meetingStartTimestamp = parseTimeToTimestamp(meetingStartTime);
        const serverNowTimestamp = parseTimeToTimestamp(serverNow);
        const clientNowMs = Date.now();
        const timeOffset = serverNowTimestamp - clientNowMs;

        sessionStorage.setItem(
          "meetingStartTime",
          meetingStartTimestamp.toString(),
        );
        sessionStorage.setItem("timeOffset", timeOffset.toString());
        sessionStorage.setItem("meetingCode", meetingCode);

        console.log("💾 Saved to sessionStorage:", {
          meetingStartTime,
          serverNow,
          meetingStartTimestamp: new Date(meetingStartTimestamp).toISOString(),
          timeOffset: `${timeOffset}ms`,
          clientNow: new Date(clientNowMs).toISOString(),
        });
      } else {
        console.warn(
          "⚠️ meetingStartTime or serverNow missing from response, skipping sessionStorage save",
        );
      }

      const agendaPayload = (agendas || [])
        .map((agenda, index) => {
          const title = String(agenda.title || "").trim();
          if (!title) return null;
          const rawMinutes = String(agenda.estimatedTime || "");
          const minutesMatch = rawMinutes.match(/\d+/);
          const estimatedMinutes = minutesMatch ? Number(minutesMatch[0]) : 5;
          return {
            title,
            sortOrder: index + 1,
            estimatedMinutes,
          };
        })
        .filter(Boolean);

      if (agendaPayload.length > 0) {
        if (!meetingId) {
          setError("회의 ID가 없어 안건을 생성할 수 없습니다.");
          setLoading(false);
          return;
        }
        await meetingService.createAgendas(meetingId, agendaPayload);
      }

      navigate(`/meeting/${meetingCode}`, {
        state: {
          nickname: formData.nickname,
          videoEnabled: mediaSettings.videoEnabled,
          audioEnabled: mediaSettings.audioEnabled,
          videoDeviceId: mediaSettings.videoDeviceId,
          audioDeviceId: mediaSettings.audioDeviceId,
          isHost: true,
          isFirstJoin: true,
          meetingId,
          userId,
          token,
          roomUrl,
          meetingStartTime,
          serverNow,
          participantType,
          title,
        },
      });
    } catch (err) {
      console.error("Create meeting error:", err);
      const serverMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.response?.data?.detail;
      setError(
        serverMessage ||
          err.message ||
          "회의 생성에 실패했습니다. 다시 시도해주세요.",
      );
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
            <Step1BasicInfo
              formData={formData}
              onChange={handleChange}
              errors={errors}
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
            <Step2Agendas
              agendas={agendas}
              onAddAgenda={handleAddAgenda}
              onUpdateAgenda={handleUpdateAgenda}
              onDeleteAgenda={handleDeleteAgenda}
              onSetAgendas={handleSetAgendas}
              errors={errors}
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
              nickname={formData.nickname}
              onNicknameChange={handleChange}
              errors={errors}
              onMediaChange={handleMediaChange}
              onLoadingChange={handleMediaLoadingChange}
              onMediaStatusChange={handleMediaStatusChange}
            />
          </motion.div>
        );
      default:
        return null;
    }
  };

  const submitDisabled =
    currentStep === 3 && (!mediaStatus.canUseMedia || mediaLoading);

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: theme.palette.background.default,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <AppHeader
        isAuthenticated={isAuthenticated}
        username={username}
        onLogout={logout}
        variant="menu"
      />

      <StepIndicatorHorizontal steps={STEPS} currentStep={currentStep} />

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

              <StepActionButtons
                currentStep={currentStep}
                totalSteps={STEPS.length}
                onBack={handleBack}
                onNext={handleNext}
                onSubmit={handleSubmit}
                loading={loading || (currentStep === 3 && mediaLoading)}
                submitDisabled={submitDisabled}
                submitIcon={Check}
                submitLabel="회의 생성"
              />
            </CardContent>
          </Card>
        </Container>
      </Box>
    </Box>
  );
};

export default CreateMeetingFlowPage;
