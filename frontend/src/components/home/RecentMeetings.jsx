import {
  Box,
  Typography,
  Chip,
  useTheme,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { motion } from "framer-motion";
import { Clock } from "lucide-react";
import { useNavigate } from "react-router-dom";

const RecentMeetings = ({ meetings }) => {
  const theme = useTheme();
  const navigate = useNavigate();

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.5 },
    },
  };

  return (
    <motion.div variants={itemVariants}>
      <Box>
        <Typography
          variant="h4"
          sx={{
            mb: 3,
            fontWeight: 600,
            fontSize: { xs: "1.5rem", sm: "2rem" },
          }}
        >
          최근 회의
        </Typography>
        <Box
          sx={{
            borderRadius: 2,
            overflow: "hidden",
            border: `1px solid ${theme.palette.border.primary}`,
          }}
        >
          {meetings.map((meeting, index) => (
            <Box
              key={meeting.id}
              onClick={() => navigate(`/summary/${meeting.id}`)}
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 2,
                px: 2.5,
                py: 1.5,
                cursor: "pointer",
                // 줄무늬 스타일: 대비 강화
                bgcolor: index % 2 === 0 
                  ? "transparent"
                  : alpha(theme.palette.common.white, 0.06),
                transition: "all 0.2s ease",
                "&:hover": {
                  bgcolor: alpha(theme.palette.primary.main, 0.12),
                },
              }}
            >
              <Typography
                variant="body1"
                sx={{
                  fontWeight: 500,
                  fontSize: { xs: "0.9rem", sm: "0.95rem" },
                  flex: 1,
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {meeting.title}
              </Typography>
              <Box
                sx={{
                  display: "flex",
                  gap: 1,
                  flexShrink: 0,
                }}
              >
                {/* 고정 너비 컨테이너로 감싸서 시작 위치 통일, Chip 자체는 탄력적 */}
                <Box sx={{ width: 90 }}>
                  <Chip
                    icon={<Clock size={14} />}
                    label={meeting.duration}
                    size="small"
                    sx={{
                      bgcolor: alpha(theme.palette.primary.main, 0.1),
                      color: theme.palette.primary.main,
                      height: 24,
                      "& .MuiChip-label": { px: 1, fontSize: "0.75rem" },
                    }}
                  />
                </Box>
                <Chip
                  label={`${meeting.participants}명 참가`}
                  size="small"
                  sx={{
                    bgcolor: alpha(theme.palette.text.secondary, 0.1),
                    color: theme.palette.text.secondary,
                    height: 24,
                    "& .MuiChip-label": { px: 1, fontSize: "0.75rem" },
                  }}
                />
              </Box>
              <Typography
                variant="body2"
                sx={{ 
                  color: theme.palette.text.disabled,
                  flexShrink: 0,
                  minWidth: "80px",
                  textAlign: "right",
                  fontSize: "0.8rem",
                }}
              >
                {meeting.date}
              </Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </motion.div>
  );
};

export default RecentMeetings;
