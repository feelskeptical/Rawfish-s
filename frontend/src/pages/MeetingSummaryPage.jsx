import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
  FileText,
  Download,
  Home,
  Clock,
  Users,
  CheckCircle2,
} from "lucide-react";
import { meetingService } from "../services/meetingService";

const MeetingSummaryPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { roomId } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState(null);
  const [currentTab, setCurrentTab] = useState(0);

  useEffect(() => {
    const fetchSummary = async () => {
      try {
        setLoading(true);
        const data = await meetingService.getMeetingSummary(roomId);
        setSummary(data);
      } catch (err) {
        setError(err.message || "회의 요약을 불러오는데 실패했습니다.");
      } finally {
        setLoading(false);
      }
    };

    fetchSummary();
  }, [roomId]);

  const handleTabChange = (event, newValue) => {
    setCurrentTab(newValue);
  };

  const handleDownload = () => {
    // Mock download functionality
    alert("다운로드 기능은 추후 구현될 예정입니다.");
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

  if (loading) {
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
          <Typography variant="h6" sx={{ color: theme.palette.text.secondary }}>
            회의 요약을 불러오는 중...
          </Typography>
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
            }}
          >
            {error}
          </Alert>
          <Box sx={{ textAlign: "center", mt: 3 }}>
            <Button
              variant="contained"
              startIcon={<Home size={20} />}
              onClick={() => navigate("/home")}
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
        minHeight: "100vh",
        bgcolor: theme.palette.background.default,
        py: { xs: 4, sm: 6, md: 8 },
        overflow: "auto",
      }}
    >
      <Container maxWidth="lg">
        <motion.div
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          {/* Header */}
          <motion.div variants={itemVariants}>
            <Box sx={{ mb: 4 }}>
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
                      label={`참가자 ${summary?.agendas?.length || 0}명`}
                      size="small"
                      sx={{
                        bgcolor: alpha(theme.palette.text.secondary, 0.1),
                        color: theme.palette.text.secondary,
                      }}
                    />
                  </Box>
                </Box>
                <Box sx={{ display: "flex", gap: 2 }}>
                  <Button
                    variant="outlined"
                    startIcon={<Download size={20} />}
                    onClick={handleDownload}
                    sx={{
                      borderColor: theme.palette.border.primary,
                      color: theme.palette.text.secondary,
                      "&:hover": {
                        borderColor: theme.palette.primary.main,
                        color: theme.palette.primary.main,
                      },
                    }}
                  >
                    다운로드
                  </Button>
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
                    홈으로
                  </Button>
                </Box>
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
                        {[
                          "AI 요약 기능 및 안건 관리 시스템 우선 개발",
                          "발언 대기열 기능은 다음 스프린트로 연기",
                          "실시간 요약과 회의 종료 후 요약 기능 모두 구현",
                        ].map((item, index) => (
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
                        ))}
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
                                <Chip
                                  icon={<Clock size={14} />}
                                  label={agenda.duration}
                                  size="small"
                                  sx={{
                                    bgcolor: alpha(
                                      theme.palette.text.secondary,
                                      0.1,
                                    ),
                                    color: theme.palette.text.secondary,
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
                                {agenda.summary}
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
                              p: 3,
                              borderRadius: 2,
                              bgcolor: theme.palette.background.paper,
                              border: `1px solid ${theme.palette.border.primary}`,
                            }}
                          >
                            <Box
                              sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 2,
                                mb: 1,
                                flexWrap: "wrap",
                              }}
                            >
                              <Typography
                                variant="subtitle1"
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
                                  px: 1.5,
                                  py: 0.5,
                                  borderRadius: 1,
                                }}
                              >
                                {item.time}
                              </Typography>
                            </Box>
                            <Typography
                              variant="body1"
                              sx={{
                                color: theme.palette.text.primary,
                                lineHeight: 1.7,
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
