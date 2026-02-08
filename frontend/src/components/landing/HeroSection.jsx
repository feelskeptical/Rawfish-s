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
import { useNavigate } from "react-router-dom";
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
        pt: { xs: 8, sm: 12, md: 16 },
        pb: { xs: 6, sm: 8, md: 12 },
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
          >
            <motion.div variants={itemVariants}>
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
                  background: `linear-gradient(135deg, ${theme.palette.text.primary} 0%, ${theme.palette.text.secondary} 100%)`,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                <span style={{ whiteSpace: "nowrap" }}>회의를 흐트러지지</span>
                <br />
                않게
              </Typography>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Typography
                variant="h6"
                sx={{
                  mb: 5,
                  color: theme.palette.text.secondary,
                  fontSize: { xs: "1rem", sm: "1.125rem" },
                  lineHeight: 1.8,
                }}
              >
                안건 중심으로 진행되는 스마트 화상회의 플랫폼
                <br />
                발언 순서 관리, 실시간 회의록, 자동 요약까지
              </Typography>
            </motion.div>

            <motion.div variants={itemVariants}>
              <Stack spacing={2} sx={{ mb: 5 }}>
                <Button
                  variant="contained"
                  size="large"
                  startIcon={<Plus size={20} />}
                  onClick={onCreateMeeting}
                  sx={{
                    py: 2,
                    fontSize: "1.125rem",
                    fontWeight: 600,
                    bgcolor: theme.palette.primary.main,
                    boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.25)}`,
                    "&:hover": {
                      bgcolor: theme.palette.primary.dark,
                      transform: "translateY(-2px)",
                      boxShadow: `0 12px 32px ${alpha(theme.palette.primary.dark, 0.35)}`,
                    },
                    transition: "all 0.3s ease",
                  }}
                >
                  새 회의 시작
                </Button>

                <Button
                  variant="outlined"
                  size="large"
                  startIcon={<LogIn size={20} />}
                  onClick={() => navigate("/join")}
                  sx={{
                    py: 2,
                    fontSize: "1.125rem",
                    fontWeight: 600,
                    borderColor: theme.palette.border.primary,
                    color: theme.palette.text.primary,
                    "&:hover": {
                      borderColor: theme.palette.primary.main,
                      bgcolor: alpha(theme.palette.primary.main, 0.05),
                    },
                  }}
                >
                  회의 참여
                </Button>
              </Stack>
            </motion.div>

            {!isAuthenticated && (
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
            )}
          </motion.div>

          {/* Right Visual */}
          <HeroVisual />
        </Box>
      </Container>
    </Box>
  );
};

export default HeroSection;
