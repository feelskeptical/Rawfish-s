import { motion } from "framer-motion";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Alert,
  useTheme,
  Divider,
} from "@mui/material";
import LoadingButton from "../components/common/LoadingButton";
import CreateMeetingHeader from "../components/create/CreateMeetingHeader";
import MeetingBasicInfoForm from "../components/create/MeetingBasicInfoForm";
import AgendaList from "../components/create/AgendaList";
import { meetingService } from "../services/meetingService";

const CreateMeetingPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [meetingData, setMeetingData] = useState({
    title: "",
    description: "",
    agendas: [{ title: "", estimatedTime: "" }],
  });

  const handleTitleChange = (e) => {
    setMeetingData({ ...meetingData, title: e.target.value });
  };

  const handleDescriptionChange = (e) => {
    setMeetingData({ ...meetingData, description: e.target.value });
  };

  const handleAgendaChange = (index, field, value) => {
    const newAgendas = [...meetingData.agendas];
    newAgendas[index][field] = value;
    setMeetingData({ ...meetingData, agendas: newAgendas });
  };

  const handleAddAgenda = () => {
    setMeetingData({
      ...meetingData,
      agendas: [...meetingData.agendas, { title: "", estimatedTime: "" }],
    });
  };

  const handleRemoveAgenda = (index) => {
    if (meetingData.agendas.length > 1) {
      const newAgendas = meetingData.agendas.filter((_, i) => i !== index);
      setMeetingData({ ...meetingData, agendas: newAgendas });
    }
  };

  const handleSetAgendas = (newAgendas) => {
    setMeetingData({
      ...meetingData,
      agendas: newAgendas.map((agenda) => ({
        ...agenda,
        estimatedTime: String(agenda.estimatedTime ?? "").replace(/[^0-9]/g, ""),
      })),
    });
  };

  const handleCreateMeeting = async () => {
    if (!meetingData.title.trim()) {
      setError("회의 제목을 입력해주세요.");
      return;
    }
    if (!String(meetingData.description || "").trim()) {
      setError("회의 설명을 입력해주세요.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const storedUser = localStorage.getItem("user");
      const hostNickname = storedUser
        ? JSON.parse(storedUser).username || "호스트"
        : "호스트";

      const trimmedDescription = String(meetingData.description || "").trim();
      const createPayload = {
        title: meetingData.title.trim(),
        nickname: hostNickname,
        description: trimmedDescription,
      };
      console.log("🔍 [createMeeting] payload:", createPayload);
      const response = await meetingService.createMeeting(createPayload);

      const meetingResponse = response?.data ?? response;
      const { meetingId, joinCode, token, roomUrl } = meetingResponse || {};
      const meetingCode =
        joinCode || meetingResponse?.roomId || response?.roomId;

      // Navigate to media setup first, then to meeting room
      navigate("/media-setup", {
        state: {
          meetingCode,
          meetingId,
          token, // ✅ LiveKit 토큰 전달
          roomUrl,
          nickname: hostNickname,
          isHost: true,
          isFirstJoin: true, // ✅ 호스트 최초 입장 플래그
        },
      });
    } catch (err) {
      const serverMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.response?.data?.detail;
      setError(serverMessage || err.message || "회의 생성에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5 },
    },
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: theme.palette.background.default,
        py: { xs: 4, sm: 6, md: 8 },
      }}
    >
      <Container maxWidth="md">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          <motion.div variants={itemVariants}>
            <CreateMeetingHeader />
          </motion.div>

          <motion.div variants={itemVariants}>
            <Card
              sx={{
                bgcolor: theme.palette.background.card,
                borderRadius: 3,
                border: `1px solid ${theme.palette.border.primary}`,
                mb: 3,
              }}
            >
              <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                {error && (
                  <Alert
                    severity="error"
                    sx={{
                      mb: 3,
                      bgcolor: theme.palette.error.light,
                      border: `1px solid ${theme.palette.error.border}`,
                      "& .MuiAlert-icon": {
                        color: theme.palette.error.main,
                      },
                    }}
                  >
                    {error}
                  </Alert>
                )}

                <MeetingBasicInfoForm
                  title={meetingData.title}
                  description={meetingData.description}
                  onTitleChange={handleTitleChange}
                  onDescriptionChange={handleDescriptionChange}
                />

                <Divider
                  sx={{ my: 3, borderColor: theme.palette.border.primary }}
                />

                <AgendaList
                  agendas={meetingData.agendas}
                  onAgendaChange={handleAgendaChange}
                  onAddAgenda={handleAddAgenda}
                  onRemoveAgenda={handleRemoveAgenda}
                  onSetAgendas={handleSetAgendas}
                />

                <Divider
                  sx={{ my: 3, borderColor: theme.palette.border.primary }}
                />

                <LoadingButton
                  fullWidth
                  variant="contained"
                  size="large"
                  loading={loading}
                  onClick={handleCreateMeeting}
                  sx={{
                    py: 1.5,
                    bgcolor: theme.palette.primary.main,
                    "&:hover": {
                      bgcolor: theme.palette.primary.dark,
                    },
                  }}
                >
                  회의 생성
                </LoadingButton>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div variants={itemVariants}>
            <Box sx={{ textAlign: "center" }}>
              <Typography
                variant="body2"
                sx={{
                  color: theme.palette.text.secondary,
                  cursor: "pointer",
                  "&:hover": {
                    color: theme.palette.primary.main,
                  },
                }}
                onClick={() => navigate("/")}
              >
                홈으로 돌아가기
              </Typography>
            </Box>
          </motion.div>
        </motion.div>
      </Container>
    </Box>
  );
};

export default CreateMeetingPage;
