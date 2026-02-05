import React from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  Box,
  Stack,
  Typography,
  IconButton,
  Divider,
  Chip,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { X, Users, Clock, Calendar, Hash } from "lucide-react";

const MeetingInfoDialog = ({ open, onClose, meetingData }) => {
  const theme = useTheme();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          bgcolor: theme.palette.background.elevated,
          backgroundImage: "none",
          border: `1px solid ${theme.palette.border.primary}`,
          borderRadius: "16px",
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: `1px solid ${theme.palette.border.primary}`,
          px: 3,
          py: 2.5,
        }}
      >
        <Typography
          sx={{
            fontSize: "20px",
            fontWeight: 700,
            color: "white",
          }}
        >
          회의 정보
        </Typography>
        <IconButton
          onClick={onClose}
          sx={{
            color: theme.palette.text.hint,
            "&:hover": {
              color: theme.palette.primary.main,
              bgcolor: alpha(theme.palette.primary.main, 0.1),
            },
          }}
        >
          <X size={20} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 3 }}>
        <Stack spacing={3}>
          {/* 회의 제목 */}
          <Box>
            <Typography
              sx={{
                fontSize: "13px",
                fontWeight: 600,
                color: theme.palette.text.hint,
                mb: 1,
                textTransform: "uppercase",
                letterSpacing: "0.5px",
              }}
            >
              회의 제목
            </Typography>
            <Typography
              sx={{
                fontSize: "16px",
                fontWeight: 600,
                color: "#e5e7eb",
              }}
            >
              {meetingData.title}
            </Typography>
          </Box>

          <Divider sx={{ bgcolor: theme.palette.border.primary }} />

          {/* 회의 ID */}
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" mb={1}>
              <Hash size={16} color={theme.palette.text.hint} />
              <Typography
                sx={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: theme.palette.text.hint,
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                }}
              >
                회의 코드
              </Typography>
            </Stack>
            <Box
              sx={{
                p: 1.5,
                bgcolor: "rgba(30, 41, 59, 0.3)",
                border: "1px solid rgba(51, 65, 85, 0.3)",
                borderRadius: "8px",
                fontFamily: "monospace",
              }}
            >
              <Typography
                sx={{
                  fontSize: "14px",
                  color: theme.palette.primary.main,
                  letterSpacing: "1px",
                }}
              >
                {meetingData.meetingId || "MTG-2024-001"}
              </Typography>
            </Box>
          </Box>

          <Divider sx={{ bgcolor: theme.palette.border.primary }} />

          {/* 일정 정보 */}
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" mb={1.5}>
              <Calendar size={16} color={theme.palette.text.hint} />
              <Typography
                sx={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: theme.palette.text.hint,
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                }}
              >
                일정
              </Typography>
            </Stack>
            <Stack spacing={1}>
              <Stack direction="row" justifyContent="space-between">
                <Typography
                  sx={{ fontSize: "14px", color: theme.palette.text.disabled }}
                >
                  시작 시간
                </Typography>
                <Typography
                  sx={{ fontSize: "14px", fontWeight: 600, color: "#e5e7eb" }}
                >
                  {meetingData.startTime || "2024.01.19 14:00"}
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography
                  sx={{ fontSize: "14px", color: theme.palette.text.disabled }}
                >
                  예상 종료
                </Typography>
                <Typography
                  sx={{ fontSize: "14px", fontWeight: 600, color: "#e5e7eb" }}
                >
                  {meetingData.endTime || "2024.01.19 15:30"}
                </Typography>
              </Stack>
              <Stack direction="row" justifyContent="space-between">
                <Typography
                  sx={{ fontSize: "14px", color: theme.palette.text.disabled }}
                >
                  예상 소요
                </Typography>
                <Typography
                  sx={{
                    fontSize: "14px",
                    fontWeight: 600,
                    color: theme.palette.primary.main,
                  }}
                >
                  {meetingData.duration || "1시간 30분"}
                </Typography>
              </Stack>
            </Stack>
          </Box>

          <Divider sx={{ bgcolor: theme.palette.border.primary }} />

          {/* 참가자 정보 */}
          <Box>
            <Stack direction="row" spacing={1} alignItems="center" mb={1.5}>
              <Users size={16} color={theme.palette.text.hint} />
              <Typography
                sx={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: theme.palette.text.hint,
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                }}
              >
                참가자
              </Typography>
              <Chip
                label={`${meetingData.participantCount}명`}
                size="small"
                sx={{
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                  color: theme.palette.primary.main,
                  fontSize: "11px",
                  fontWeight: 600,
                  height: "20px",
                }}
              />
            </Stack>
            <Stack spacing={1}>
              {meetingData.participants?.map((participant) => (
                <Box
                  key={participant.id}
                  sx={{
                    p: 1.5,
                    bgcolor: "rgba(30, 41, 59, 0.3)",
                    border: "1px solid rgba(51, 65, 85, 0.3)",
                    borderRadius: "8px",
                  }}
                >
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                  >
                    <Stack>
                      <Typography
                        sx={{
                          fontSize: "14px",
                          fontWeight: 600,
                          color: "#e5e7eb",
                        }}
                      >
                        {participant.name}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: "12px",
                          color: theme.palette.text.hint,
                        }}
                      >
                        {participant.role}
                      </Typography>
                    </Stack>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        bgcolor: participant.isMicOn
                          ? theme.palette.success.main
                          : theme.palette.text.hint,
                      }}
                    />
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Box>

          <Divider sx={{ bgcolor: theme.palette.border.primary }} />

          {/* 안건 수 */}
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography
              sx={{ fontSize: "14px", color: theme.palette.text.disabled }}
            >
              총 안건 수
            </Typography>
            <Typography
              sx={{
                fontSize: "16px",
                fontWeight: 600,
                color: theme.palette.primary.main,
              }}
            >
              {meetingData.agendas?.length || 0}개
            </Typography>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default MeetingInfoDialog;
