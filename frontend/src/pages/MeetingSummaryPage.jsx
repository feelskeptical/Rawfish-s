import { motion } from "framer-motion";
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Button,
  Tabs,
  Tab,
  CircularProgress,
  Alert,
  Chip,
  Divider,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import {
  ArrowLeft,
  FileText,
  Home,
  Clock,
  Users,
  CheckCircle2,
} from "lucide-react";
import { meetingService } from "../services/meetingService";

const POLL_INTERVAL = 5000;
const POLL_TIMEOUT = 120000;

const MeetingSummaryPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const { roomId: routeRoomId } = useParams();
  const resolvedRoomId = routeRoomId || location.state?.roomId;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const [currentTab, setCurrentTab] = useState(0);
  const [preparing, setPreparing] = useState(false);
  const pollIntervalRef = useRef(null);
  const pollTimeoutRef = useRef(null);

  const clearPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    const fetchSummary = async () => {
      try {
        if (!resolvedRoomId) {
          throw new Error("회의 정보를 확인할 수 없습니다.");
        }
        const data = await meetingService.getMeetingSummary(resolvedRoomId);
        if (!mounted) return true;
        setSummary(data);
        setPreparing(false);
        setLoading(false);
        setError("");
        clearPolling();
        return true;
      } catch {
        return false;
      }
    };

    const init = async () => {
      setLoading(true);
      setError("");
      const success = await fetchSummary();
      if (!mounted) return;
      if (success) return;

      // 첫 시도 실패 - 폴링 시작
      setLoading(false);
      setPreparing(true);

      pollIntervalRef.current = setInterval(async () => {
        await fetchSummary();
      }, POLL_INTERVAL);

      pollTimeoutRef.current = setTimeout(() => {
        if (!mounted) return;
        clearPolling();
        setPreparing(false);
        setError("회의 요약 생성에 시간이 걸리고 있습니다. 나중에 다시 시도해주세요.");
      }, POLL_TIMEOUT);
    };

    init();

    return () => {
      mounted = false;
      clearPolling();
    };
  }, [resolvedRoomId, clearPolling]);

  const handleTabChange = (event, newValue) => {
    setCurrentTab(newValue);
  };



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

  if (loading || preparing) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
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
          <Typography variant="h6" sx={{ color: theme.palette.text.primary, mb: 1 }}>
            {preparing ? "회의 요약을 생성하고 있습니다..." : "회의 요약을 불러오는 중..."}
          </Typography>
          {preparing && (
            <Typography variant="body2" sx={{ color: theme.palette.text.secondary }}>
              잠시만 기다려주세요. 자동으로 업데이트됩니다.
            </Typography>
          )}
        </Box>
      </Box>
    );
  }

  if (error) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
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
              mb: 3,
            }}
          >
            {error}
          </Alert>
          <Box sx={{ display: "flex", gap: 2, justifyContent: "center" }}>
            <Button
              variant="outlined"
              size="large"
              startIcon={<ArrowLeft size={18} />}
              onClick={() => navigate(-1)}
              sx={{
                borderColor: theme.palette.border.primary,
                color: theme.palette.text.primary,
                px: 3,
                py: 1.25,
                fontWeight: 600,
                "&:hover": {
                  borderColor: theme.palette.primary.main,
                  bgcolor: alpha(theme.palette.primary.main, 0.08),
                },
              }}
            >
              이전으로
            </Button>
            <Button
              variant="contained"
              size="large"
              startIcon={<Home size={20} />}
              onClick={() => navigate("/")}
              sx={{
                bgcolor: theme.palette.primary.main,
                px: 3,
                py: 1.25,
                fontWeight: 600,
                "&:hover": {
                  bgcolor: theme.palette.primary.dark,
                },
              }}
            >
              홈으로
            </Button>
          </Box>
        </Container>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: theme.palette.background.default,
        py: { xs: 2, sm: 3, md: 4 },
        overflow: "auto",
      }}
    >
      <Container maxWidth="xl">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          {/* Header */}
          <motion.div variants={itemVariants}>
            <Box sx={{ mb: 2 }}>
              {/* Navigation */}
              <Box sx={{ mb: 2 }}>
                <Button
                  variant="text"
                  startIcon={<ArrowLeft size={18} />}
                  onClick={() => navigate(-1)}
                  sx={{
                    color: theme.palette.text.secondary,
                    fontWeight: 500,
                    "&:hover": {
                      bgcolor: alpha(theme.palette.primary.main, 0.08),
                      color: theme.palette.primary.main,
                    },
                  }}
                >
                  이전으로
                </Button>
              </Box>

              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 2,
                  mb: 3,
                  flexWrap: "wrap",
                }}
              >
                <Box
                  sx={{
                    width: 60,
                    height: 60,
                    borderRadius: 2,
                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <FileText size={30} color={theme.palette.primary.main} />
                </Box>
                <Box sx={{ flex: 1, minWidth: 200 }}>
                  <Typography
                    variant="h3"
                    sx={{
                      mb: 1,
                      fontWeight: 700,
                      fontSize: { xs: "1.75rem", sm: "2.5rem" },
                    }}
                  >
                    {summary?.title}
                  </Typography>
                  <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                    <Chip
                      icon={<Clock size={14} />}
                      label={summary?.duration}
                      size="small"
                      sx={{
                        bgcolor: alpha(theme.palette.primary.main, 0.1),
                        color: theme.palette.primary.main,
                      }}
                    />
                    <Chip
                      icon={<Users size={14} />}
                      label={`참가자 ${summary?.participants || 0}명`}
                      size="small"
                      sx={{
                        bgcolor: alpha(theme.palette.text.secondary, 0.1),
                        color: theme.palette.text.secondary,
                      }}
                    />
                  </Box>
                </Box>
                <Button
                  variant="outlined"
                  size="large"
                  startIcon={<Home size={20} />}
                  onClick={() => navigate("/")}
                  sx={{
                    borderColor: theme.palette.border.primary,
                    color: theme.palette.text.primary,
                    px: 3,
                    py: 1.25,
                    fontWeight: 600,
                    fontSize: "0.95rem",
                    "&:hover": {
                      borderColor: theme.palette.primary.main,
                      bgcolor: alpha(theme.palette.primary.main, 0.08),
                    },
                  }}
                >
                  홈으로
                </Button>
              </Box>
            </Box>
          </motion.div>

          {/* Tabs */}
          <motion.div variants={itemVariants}>
            <Card
              sx={{
                bgcolor: theme.palette.background.card,
                borderRadius: 3,
                border: `1px solid ${theme.palette.border.primary}`,
              }}
            >
              <Box
                sx={{
                  borderBottom: `1px solid ${theme.palette.border.primary}`,
                  px: { xs: 2, sm: 3 },
                }}
              >
                <Tabs
                  value={currentTab}
                  onChange={handleTabChange}
                  variant="scrollable"
                  scrollButtons="auto"
                  sx={{
                    "& .MuiTab-root": {
                      color: theme.palette.text.secondary,
                      fontWeight: 600,
                      fontSize: { xs: "0.875rem", sm: "1rem" },
                      textTransform: "none",
                      minWidth: { xs: 100, sm: 120 },
                      "&.Mui-selected": {
                        color: theme.palette.primary.main,
                      },
                    },
                    "& .MuiTabs-indicator": {
                      bgcolor: theme.palette.primary.main,
                    },
                  }}
                >
                  <Tab label="AI 요약" />
                  <Tab label="안건별 정리" />
                  <Tab label="발언 기록" />
                </Tabs>
              </Box>

              <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                {/* Tab 1: AI Summary */}
                {currentTab === 0 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Box>
                      <Typography
                        variant="h5"
                        sx={{
                          mb: 3,
                          fontWeight: 600,
                          fontSize: { xs: "1.25rem", sm: "1.5rem" },
                        }}
                      >
                        회의 요약
                      </Typography>
                      <Box
                        sx={{
                          p: 3,
                          borderRadius: 2,
                          bgcolor: theme.palette.background.paper,
                          border: `1px solid ${theme.palette.border.primary}`,
                          mb: 4,
                        }}
                      >
                        <Typography
                          variant="body1"
                          sx={{
                            lineHeight: 1.8,
                            color: theme.palette.text.primary,
                          }}
                        >
                          {summary?.summary}
                        </Typography>
                      </Box>

                      <Typography
                        variant="h6"
                        sx={{
                          mb: 2,
                          fontWeight: 600,
                          fontSize: { xs: "1.125rem", sm: "1.25rem" },
                        }}
                      >
                        주요 결정사항
                      </Typography>
                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 2,
                        }}
                      >
                        {(summary?.keyDecisions || []).length > 0 ? (
                          (summary?.keyDecisions || []).map((item, index) => (
                            <Box
                              key={index}
                              sx={{
                                display: "flex",
                                alignItems: "flex-start",
                                gap: 2,
                                p: 2,
                                borderRadius: 2,
                                bgcolor: alpha(theme.palette.success.main, 0.05),
                                border: `1px solid ${alpha(
                                  theme.palette.success.main,
                                  0.2,
                                )}`,
                              }}
                            >
                              <CheckCircle2
                                size={20}
                                color={theme.palette.success.main}
                                style={{ flexShrink: 0, marginTop: 2 }}
                              />
                              <Typography
                                variant="body1"
                                sx={{ color: theme.palette.text.primary }}
                              >
                                {item}
                              </Typography>
                            </Box>
                          ))
                        ) : (
                          <Typography
                            variant="body2"
                            sx={{ color: theme.palette.text.secondary, fontStyle: "italic" }}
                          >
                            결정된 사항이 없습니다.
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </motion.div>
                )}

                {/* Tab 2: Agendas */}
                {currentTab === 1 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Box>
                      <Typography
                        variant="h5"
                        sx={{
                          mb: 3,
                          fontWeight: 600,
                          fontSize: { xs: "1.25rem", sm: "1.5rem" },
                        }}
                      >
                        안건별 정리
                      </Typography>
                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 3,
                        }}
                      >
                        {summary?.agendas?.map((agenda, index) => (
                          <Card
                            key={agenda.id}
                            sx={{
                              bgcolor: theme.palette.background.paper,
                              border: `1px solid ${theme.palette.border.primary}`,
                              borderRadius: 2,
                            }}
                          >
                            <CardContent sx={{ p: 3 }}>
                              <Box
                                sx={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 2,
                                  mb: 2,
                                }}
                              >
                                <Chip
                                  label={`안건 ${index + 1}`}
                                  size="small"
                                  sx={{
                                    bgcolor: alpha(
                                      theme.palette.primary.main,
                                      0.1,
                                    ),
                                    color: theme.palette.primary.main,
                                    fontWeight: 600,
                                  }}
                                />
                              </Box>
                              <Typography
                                variant="h6"
                                sx={{
                                  mb: 2,
                                  fontWeight: 600,
                                  fontSize: { xs: "1rem", sm: "1.125rem" },
                                }}
                              >
                                {agenda.title}
                              </Typography>
                              <Typography
                                variant="body1"
                                sx={{
                                  color: theme.palette.text.secondary,
                                  lineHeight: 1.7,
                                }}
                              >
                                {agenda.actionItem || "결정된 사항이 없습니다."}
                              </Typography>
                            </CardContent>
                          </Card>
                        ))}
                      </Box>
                    </Box>
                  </motion.div>
                )}

                {/* Tab 3: Transcript */}
                {currentTab === 2 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Box>
                      <Typography
                        variant="h5"
                        sx={{
                          mb: 3,
                          fontWeight: 600,
                          fontSize: { xs: "1.25rem", sm: "1.5rem" },
                        }}
                      >
                        발언 기록
                      </Typography>
                      <Box
                        sx={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 2,
                        }}
                      >
                        {summary?.transcript?.map((item, index) => (
                          <Box
                            key={index}
                            sx={{
                              py: 1,
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1.5,
                                mb: 0.5,
                              }}
                            >
                              <Typography
                                variant="subtitle2"
                                sx={{
                                  fontWeight: 600,
                                  color: theme.palette.primary.main,
                                }}
                              >
                                {item.speaker}
                              </Typography>
                              <Typography
                                variant="caption"
                                sx={{
                                  color: theme.palette.text.disabled,
                                  bgcolor: alpha(
                                    theme.palette.text.disabled,
                                    0.1,
                                  ),
                                  px: 1,
                                  py: 0.25,
                                  borderRadius: 1,
                                }}
                              >
                                {item.time}
                              </Typography>
                            </Box>
                            <Typography
                              variant="body2"
                              sx={{
                                color: theme.palette.text.primary,
                                lineHeight: 1.6,
                              }}
                            >
                              {item.text}
                            </Typography>
                          </Box>
                        ))}
                      </Box>
                    </Box>
                  </motion.div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        </motion.div>
      </Container>
    </Box>
  );
};

export default MeetingSummaryPage;
