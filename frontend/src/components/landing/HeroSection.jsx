import {
  Box,
  Typography,
  Button,
  TextField,
  Stack,
  useTheme,
  Container,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { motion } from "framer-motion";
import { Plus, LogIn, Check } from "lucide-react";
import { useNavigate } from 'react-router-dom';
import HeroVisual from "./HeroVisual";

const HeroSection = ({
  isAuthenticated,
  meetingCode,
  onMeetingCodeChange,
  onCreateMeeting,
  onJoinMeeting,
}) => {
  const theme = useTheme();
  const navigate = useNavigate();

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.15, delayChildren: 0.2 },
    },
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 30, scale: 0.95 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.7,
        ease: [0.34, 1.56, 0.64, 1], // Custom easing
      },
    },
  };

  const titleVariants = {
    hidden: { opacity: 0, x: -50, rotate: -2 },
    visible: {
      opacity: 1,
      x: 0,
      rotate: 0,
      transition: {
        duration: 0.8,
        ease: "easeOut",
      },
    },
  };

  const buttonVariants = {
    hidden: { opacity: 0, scale: 0.8 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: {
        duration: 0.6,
        type: "spring",
        stiffness: 100,
        damping: 10,
      },
    },
  };

  return (
    <Box
      sx={{
        pt: { xs: 8, sm: 12, md: 16 },
        pb: { xs: 6, sm: 8, md: 12 },
        position: "relative",
        overflow: "hidden",
        "&::before": {
          content: '""',
          position: "absolute",
          top: "-50%",
          right: "-20%",
          width: "600px",
          height: "600px",
          borderRadius: "50%",
          background: `radial-gradient(circle, ${alpha(theme.palette.primary.main, 0.15)} 0%, transparent 70%)`,
          filter: "blur(80px)",
          pointerEvents: "none",
        },
        "&::after": {
          content: '""',
          position: "absolute",
          bottom: "-30%",
          left: "-15%",
          width: "500px",
          height: "500px",
          borderRadius: "50%",
          background: `radial-gradient(circle, ${alpha(theme.palette.secondary.main, 0.1)} 0%, transparent 70%)`,
          filter: "blur(60px)",
          pointerEvents: "none",
        },
      }}
    >
      <Container maxWidth="lg">
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: { xs: 6, md: 8 },
            alignItems: "center",
          }}
        >
          {/* Left Content */}
          <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
            style={{ position: "relative", zIndex: 1 }}
          >
            <motion.div variants={titleVariants}>
              <Typography
                variant="h1"
                sx={{
                  fontSize: {
                    xs: "2.5rem",
                    sm: "3rem",
                    md: "3.5rem",
                    lg: "4rem",
                  },
                  fontWeight: 800,
                  mb: 3,
                  lineHeight: 1.2,
                  background: `linear-gradient(135deg, ${theme.palette.primary.light} 0%, ${theme.palette.primary.main} 50%, ${theme.palette.secondary.main} 100%)`,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  textShadow: `0 0 40px ${alpha(theme.palette.primary.main, 0.3)}`,
                }}
              >
                회의를 흐트러지지 않게
              </Typography>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Typography
                variant="h6"
                sx={{
                  mb: 2,
                  color: theme.palette.text.secondary,
                  fontSize: { xs: "1rem", sm: "1.125rem" },
                  lineHeight: 1.8,
                }}
              >
                <Box
                  component="span"
                  sx={{
                    fontWeight: 700,
                    background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.light} 100%)`,
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                  }}
                >
                  로피시즈
                </Box>
                는 안건 중심으로 진행되는 스마트 화상회의 플랫폼입니다
                <br />
                발언 순서 관리, 실시간 회의록, 자동 요약까지
              </Typography>
            </motion.div>

            <motion.div variants={buttonVariants}>
              <Stack spacing={2} sx={{ mb: 5 }}>
                <Button
                  variant="contained"
                  size="large"
                  startIcon={<Plus size={22} />}
                  onClick={onCreateMeeting}
                  sx={{
                    py: 2.5,
                    fontSize: "1.25rem",
                    fontWeight: 700,
                    background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.dark} 100%)`,
                    boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.4)}, inset 0 1px 0 ${alpha("#fff", 0.2)}`,
                    position: "relative",
                    overflow: "hidden",
                    "&::before": {
                      content: '""',
                      position: "absolute",
                      top: 0,
                      left: "-100%",
                      width: "100%",
                      height: "100%",
                      background: `linear-gradient(90deg, transparent, ${alpha("#fff", 0.2)}, transparent)`,
                      transition: "left 0.5s ease",
                    },
                    "&:hover": {
                      transform: "translateY(-3px) scale(1.02)",
                      boxShadow: `0 12px 40px ${alpha(theme.palette.primary.main, 0.5)}`,
                      "&::before": {
                        left: "100%",
                      },
                    },
                    transition: "all 0.3s ease",
                  }}
                >
                  새 회의 시작
                </Button>

                <Button
                  variant="outlined"
                  size="large"
                  startIcon={<LogIn size={22} />}
                  onClick={() => navigate('/join')}
                  sx={{
                    py: 2.5,
                    fontSize: "1.25rem",
                    fontWeight: 700,
                    borderWidth: 2,
                    borderColor: alpha(theme.palette.primary.main, 0.5),
                    color: theme.palette.text.primary,
                    backdropFilter: "blur(10px)",
                    bgcolor: alpha(theme.palette.background.paper, 0.5),
                    "&:hover": {
                      borderColor: theme.palette.primary.main,
                      bgcolor: alpha(theme.palette.primary.main, 0.15),
                      transform: "translateY(-2px)",
                      boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.25)}`,
                    },
                    transition: "all 0.3s ease",
                  }}
                >
                  회의 참여
                </Button>
              </Stack>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  color: theme.palette.success.main,
                }}
              >
                <Check size={18} />
                <Typography
                  variant="body2"
                  sx={{
                    fontSize: "0.9375rem",
                    fontWeight: 500,
                  }}
                >
                  로그인 없이도 바로 시작할 수 있습니다
                </Typography>
              </Box>
            </motion.div>
          </motion.div>

          {/* Right Visual */}
          <HeroVisual />
        </Box>
      </Container>
    </Box>
  );
};

export default HeroSection;
