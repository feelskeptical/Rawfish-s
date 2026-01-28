import {
  Box,
  Card,
  CardContent,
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
            display: "grid",
            gridTemplateColumns: { xs: "1fr", lg: "repeat(3, 1fr)" },
            gap: 2,
          }}
        >
          {meetings.map((meeting) => (
            <motion.div
              key={meeting.id}
              variants={itemVariants}
              whileHover={{ y: -4 }}
            >
              <Card
                sx={{
                  bgcolor: theme.palette.background.card,
                  borderRadius: 2,
                  border: `1px solid ${theme.palette.border.primary}`,
                  cursor: "pointer",
                  transition: "all 0.3s ease",
                  "&:hover": {
                    borderColor: theme.palette.border.secondary,
                  },
                }}
                onClick={() => navigate(`/summary/${meeting.id}`)}
              >
                <CardContent sx={{ p: 3 }}>
                  <Typography
                    variant="h6"
                    sx={{
                      mb: 2,
                      fontWeight: 600,
                      fontSize: { xs: "1rem", sm: "1.125rem" },
                    }}
                  >
                    {meeting.title}
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 1,
                      mb: 2,
                    }}
                  >
                    <Chip
                      icon={<Clock size={14} />}
                      label={meeting.duration}
                      size="small"
                      sx={{
                        bgcolor: alpha(theme.palette.primary.main, 0.1),
                        color: theme.palette.primary.main,
                      }}
                    />
                    <Chip
                      label={`${meeting.participants}명 참가`}
                      size="small"
                      sx={{
                        bgcolor: alpha(theme.palette.text.secondary, 0.1),
                        color: theme.palette.text.secondary,
                      }}
                    />
                  </Box>
                  <Typography
                    variant="body2"
                    sx={{ color: theme.palette.text.disabled }}
                  >
                    {meeting.date}
                  </Typography>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </Box>
      </Box>
    </motion.div>
  );
};

export default RecentMeetings;
