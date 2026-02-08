import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Button,
  Chip,
  CircularProgress,
  Alert,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
  CheckCircle2,
  Home,
  FileText,
  Clock,
  History,
} from "lucide-react";
import { meetingService } from "../services/meetingService";
import { useAuth } from "../hooks/useAuth";

const MeetingEndPage = () => {
  const theme = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const { roomId } = useParams();
  const leftBySelf = Boolean(location.state?.leftBySelf);
  const endInfo = location.state?.endInfo || null;
  const getStoredEndInfo = (currentRoomId) => {
    try {
      const raw = sessionStorage.getItem("meetingEndInfo");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed) return null;
      const matchesRoom =
        parsed.joinCode === currentRoomId || parsed.meetingId === currentRoomId;
      return matchesRoom ? parsed : null;
    } catch {
      return null;
    }
  };
  const storedEndInfo = getStoredEndInfo(roomId);
  const [loading, setLoading] = useState(
    !leftBySelf && !endInfo && !storedEndInfo,
  );
  const [error, setError] = useState("");
  const [meetingInfo, setMeetingInfo] = useState(
    endInfo || storedEndInfo,
  );
  const { isAuthenticated } = useAuth();

  const parseDateMs = (value) => {
    if (!value) return null;
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  };

  const formatDuration = (ms) => {
    if (!ms || ms <= 0) return "";
    const totalMinutes = Math.round(ms / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0 && minutes > 0) return `${hours}시간 ${minutes}분`;
    if (hours > 0) return `${hours}시간`;
    return `${minutes}분`;
  };

  const formatDurationSeconds = (seconds) => {
    if (!Number.isFinite(seconds) || seconds <= 0) return "";
    const totalSeconds = Math.round(seconds);
    if (totalSeconds < 60) return "1분 미만";
    const totalMinutes = Math.floor(totalSeconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0 && minutes > 0) return `${hours}시간 ${minutes}분`;
    if (hours > 0) return `${hours}시간`;
    return `${totalMinutes}분`;
  };

  const getDurationLabel = (info) => {
    if (info?.elapsedLabel) return info.elapsedLabel;
    const actualSeconds = info?.actualDurationSeconds;
    const actualLabel = formatDurationSeconds(actualSeconds);
    if (actualLabel) return actualLabel;
    if (info?.duration) return info.duration;
    const schedule = info?.schedule;
    const startMs = parseDateMs(schedule?.startDateTime);
    const endMs =
      parseDateMs(schedule?.estimatedEndDateTime) ??
      parseDateMs(schedule?.estimatedDuration);
    if (startMs && endMs && endMs > startMs) {
      return formatDuration(endMs - startMs);
    }
    return "";
  };

  const durationLabel = getDurationLabel(meetingInfo);

  useEffect(() => {
    if (leftBySelf) {
      setLoading(false);
      setError("");
      setMeetingInfo(null);
      return;
    }
    if (endInfo) {
      setLoading(false);
      setError("");
      setMeetingInfo(endInfo);
      sessionStorage.removeItem("meetingEndInfo");
      return;
    }
    if (storedEndInfo) {
      setLoading(false);
      setError("");
      setMeetingInfo(storedEndInfo);
      sessionStorage.removeItem("meetingEndInfo");
      return;
    }
    const fetchMeetingInfo = async () => {
      try {
        setLoading(true);
        const data = await meetingService.getMeetingSummary(roomId);
        setMeetingInfo(data);
      } catch (err) {
        setError(err.message || "회의 정보를 불러오는데 실패했습니다.");
      } finally {
        setLoading(false);
      }
    };

    fetchMeetingInfo();
  }, [roomId, leftBySelf, endInfo]);

  if (leftBySelf) {
    return (
      <Box
        sx={{
          height: "100vh",
          bgcolor: theme.palette.background.default,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: 3,
        }}
      >
        <Container maxWidth="sm">
          <Card
            sx={{
              bgcolor: theme.palette.background.card,
              borderRadius: 3,
              border: `1px solid ${theme.palette.border.primary}`,
            }}
          >
            <CardContent sx={{ p: { xs: 3, sm: 4 }, textAlign: "center" }}>
              <Box
                sx={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  bgcolor: alpha(theme.palette.success.main, 0.1),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  mx: "auto",
                  mb: 2,
                }}
              >
                <CheckCircle2 size={32} color={theme.palette.success.main} />
              </Box>
              <Typography
                variant="h4"
                sx={{
                  mb: 3,
                  fontWeight: 700,
                  fontSize: { xs: "1.5rem", sm: "1.75rem" },
                }}
              >
                회의가 종료되었습니다
              </Typography>
              <Button
                variant="contained"
                startIcon={<Home size={20} />}
                onClick={() => navigate("/")}
                sx={{
                  bgcolor: theme.palette.primary.main,
                  "&:hover": { bgcolor: theme.palette.primary.dark },
                }}
              >
                홈으로 돌아가기
              </Button>
            </CardContent>
          </Card>
        </Container>
      </Box>
    );
  }

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
      },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
      },
    },
  };

  if (loading) {
    return (
      <Box
        sx={{
          height: "100vh",
          bgcolor: theme.palette.background.default,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Box sx={{ textAlign: "center" }}>
          <CircularProgress
            size={60}
            sx={{ color: theme.palette.primary.main, mb: 2 }}
          />
          <Typography variant="h6" sx={{ color: theme.palette.text.secondary }}>
            회의 정보를 불러오는 중...
          </Typography>
        </Box>
      </Box>
    );
  }

  if (error) {
    return (
      <Box
        sx={{
          height: "100vh",
          bgcolor: theme.palette.background.default,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: 3,
        }}
      >
        <Container maxWidth="sm">
          <Alert
            severity="error"
            sx={{
              bgcolor: theme.palette.error.light,
              border: `1px solid ${theme.palette.error.border}`,
            }}
          >
            {error}
          </Alert>
          <Box sx={{ textAlign: "center", mt: 3 }}>
            <Button
              variant="contained"
              startIcon={<Home size={20} />}
              onClick={() => navigate("/")}
              sx={{
                bgcolor: theme.palette.primary.main,
                "&:hover": {
                  bgcolor: theme.palette.primary.dark,
                },
              }}
            >
              홈으로 돌아가기
            </Button>
          </Box>
        </Container>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        height: "100vh",
        bgcolor: theme.palette.background.default,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        p: 2,
        overflow: "hidden",
      }}
    >
      <Container maxWidth="sm">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          {/* 통합 카드 - 헤더 + 액션 */}
          <motion.div variants={itemVariants}>
            <Card
              sx={{
                bgcolor: theme.palette.background.card,
                borderRadius: 3,
                border: `1px solid ${theme.palette.border.primary}`,
              }}
            >
              <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                {/* 헤더 영역 */}
                <Box sx={{ textAlign: "center", mb: 3 }}>
                  <Box
                    sx={{
                      width: 64,
                      height: 64,
                      borderRadius: "50%",
                      bgcolor: alpha(theme.palette.success.main, 0.1),
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      mx: "auto",
                      mb: 2,
                    }}
                  >
                    <CheckCircle2
                      size={32}
                      color={theme.palette.success.main}
                    />
                  </Box>
                  <Typography
                    variant="h4"
                    sx={{
                      mb: 1,
                      fontWeight: 700,
                      fontSize: { xs: "1.5rem", sm: "1.75rem" },
                    }}
                  >
                    회의가 종료되었습니다
                  </Typography>
                  <Typography
                    variant="h6"
                    sx={{
                      mb: 2,
                      fontWeight: 600,
                      color: theme.palette.text.secondary,
                      fontSize: { xs: "1rem", sm: "1.125rem" },
                    }}
                  >
                    <Box
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 1,
                        flexWrap: "wrap",
                        justifyContent: "center",
                      }}
                    >
                      <Box component="span">{meetingInfo?.title || "회의"}</Box>
                      <Chip
                        icon={<Clock size={14} />}
                        label={durationLabel || "시간 정보 없음"}
                        size="small"
                        sx={{
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          color: theme.palette.primary.main,
                        }}
                      />
                    </Box>
                  </Typography>
                </Box>

                {/* 구분선 */}
                <Box
                  sx={{
                    height: 1,
                    bgcolor: theme.palette.border.primary,
                    my: 3,
                  }}
                />

                {/* 액션 버튼 영역 */}
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 1.5,
                  }}
                >
                  {/* 요약 보기 버튼 (메인) */}
                  <Button
                    variant="contained"
                    startIcon={<FileText size={20} />}
                    onClick={() => navigate(`/summary/${meetingInfo?.meetingId || roomId}`)}
                    fullWidth
                    sx={{
                      py: 1.5,
                      bgcolor: theme.palette.primary.main,
                      "&:hover": {
                        bgcolor: theme.palette.primary.dark,
                      },
                    }}
                  >
                    요약 보기
                  </Button>

                  {/* 보조 버튼들 */}
                  <Box
                    sx={{
                      display: "flex",
                      gap: 1.5,
                    }}
                  >
                    {/* 홈으로 가기 버튼 */}
                    <Button
                      variant="outlined"
                      startIcon={<Home size={18} />}
                      onClick={() => navigate("/")}
                      fullWidth
                      sx={{
                        py: 1,
                        borderColor: theme.palette.border.primary,
                        color: theme.palette.text.secondary,
                        "&:hover": {
                          borderColor: theme.palette.primary.main,
                          color: theme.palette.primary.main,
                          bgcolor: alpha(theme.palette.primary.main, 0.05),
                        },
                      }}
                    >
                      홈으로
                    </Button>

                    {/* 히스토리 버튼 */}
                    <Button
                      variant="outlined"
                      startIcon={<History size={18} />}
                      onClick={() => {
                        if (isAuthenticated) {
                          navigate("/mypage");
                        } else {
                          navigate("/login");
                        }
                      }}
                      fullWidth
                      sx={{
                        py: 1,
                        borderColor: theme.palette.border.primary,
                        color: theme.palette.text.secondary,
                        "&:hover": {
                          borderColor: theme.palette.primary.main,
                          color: theme.palette.primary.main,
                          bgcolor: alpha(theme.palette.primary.main, 0.05),
                        },
                      }}
                    >
                      히스토리
                    </Button>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </Container>
    </Box>
  );
};

export default MeetingEndPage;
