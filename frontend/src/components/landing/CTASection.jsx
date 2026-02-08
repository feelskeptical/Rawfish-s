import { Box, Container, Typography, Button, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";

const CTASection = ({ isAuthenticated }) => {
  const theme = useTheme();
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        py: { xs: 8, sm: 12, md: 16 },
        bgcolor: alpha(theme.palette.primary.main, 0.03),
        borderTop: `1px solid ${theme.palette.border.primary}`,
        borderBottom: `1px solid ${theme.palette.border.primary}`,
      }}
    >
      <Container maxWidth="lg">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
        >
          <Box sx={{ textAlign: "center" }}>
            <Typography
              variant="h2"
              sx={{
                mb: 2,
                fontWeight: 700,
                fontSize: { xs: "2rem", sm: "2.5rem", md: "3rem" },
              }}
            >
              지금 바로 시작하세요
            </Typography>
            <Typography
              variant="h6"
              sx={{
                mb: 5,
                color: theme.palette.text.secondary,
                fontSize: { xs: "1rem", sm: "1.125rem" },
              }}
            >
              무료로 회의를 생성하고 팀원들을 초대해보세요
            </Typography>

            <Button
              variant="contained"
              size="large"
              endIcon={<ArrowRight size={20} />}
              onClick={() => navigate(isAuthenticated ? "/create" : "/login")}
              sx={{
                py: 2,
                px: 4,
                fontSize: "1.125rem",
                fontWeight: 600,
                bgcolor: theme.palette.primary.main,
                boxShadow: `0 8px 24px ${alpha(theme.palette.primary.main, 0.25)}`,
                "&:hover": {
                  bgcolor: theme.palette.primary.dark,
                  boxShadow: `0 12px 32px ${alpha(theme.palette.primary.dark, 0.35)}`,
                  transform: "translateY(-2px)",
                },
                transition: "all 0.3s ease",
              }}
            >
              무료로 시작하기
            </Button>
          </Box>
        </motion.div>
      </Container>
    </Box>
  );
};

export default CTASection;
