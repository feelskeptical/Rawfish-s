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
            display: "flex",
            flexDirection: "column",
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
                <CardContent sx={{ p: 2.5, "&:last-child": { pb: 2.5 } }}>
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 2,
                    }}
                  >
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 600,
                        fontSize: { xs: "0.95rem", sm: "1.05rem" },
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
                      sx={{ 
                        color: theme.palette.text.disabled,
                        flexShrink: 0,
                        minWidth: "80px",
                        textAlign: "right",
                      }}
                    >
                      {meeting.date}
                    </Typography>
                  </Box>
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
