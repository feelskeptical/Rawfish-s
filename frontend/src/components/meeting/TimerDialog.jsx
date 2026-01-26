/* eslint-disable react-hooks/set-state-in-effect */
import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  Button,
  Typography,
  Stack,
  IconButton,
  Chip,
  TextField,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { X, Play, Clock, Plus, ChevronUp, ChevronDown } from "lucide-react";

const TimerDialog = ({ open, onClose, currentTimer, onStart }) => {
  const theme = useTheme();
  const [minutes, setMinutes] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!open) return;
    setMinutes(Math.floor((currentTimer || 0) / 60));
    setSeconds((currentTimer || 0) % 60);
  }, [open, currentTimer]);

  const handleStart = () => {
    const totalSeconds = Number(minutes) * 60 + Number(seconds);
    if (totalSeconds <= 0) return;
    onStart(totalSeconds);
    onClose();
  };

  const addTime = (addMin) => {
    const totalSeconds = Number(minutes) * 60 + Number(seconds) + addMin * 60;
    setMinutes(Math.floor(totalSeconds / 60));
    setSeconds(totalSeconds % 60);
  };

  const incrementMinutes = () => setMinutes((prev) => Math.min(99, prev + 1));
  const decrementMinutes = () => setMinutes((prev) => Math.max(0, prev - 1));

  const incrementSeconds = () => {
    setSeconds((prev) => {
      if (prev === 59) {
        setMinutes((m) => Math.min(99, m + 1));
        return 0;
      }
      return prev + 1;
    });
  };

  const decrementSeconds = () => {
    setSeconds((prev) => {
      if (prev === 0) {
        setMinutes((m) => {
          if (m <= 0) return 0;
          return m - 1;
        });
        return minutes > 0 ? 59 : 0;
      }
      return prev - 1;
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      PaperProps={{
        sx: {
          bgcolor: theme.palette.background.elevated,
          border: `1px solid ${theme.palette.border.primary}`,
          borderRadius: "24px",
          color: "white",
          backgroundImage: "none",
          boxShadow: "0 24px 48px rgba(0,0,0,0.5)",
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          px: 3,
          pt: 3,
          pb: 1,
        }}
      >
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Clock size={20} color={theme.palette.primary.main} />
          <Typography sx={{ fontWeight: 700, fontSize: "18px" }}>
            타이머 설정
          </Typography>
        </Stack>
        <IconButton
          onClick={onClose}
          sx={{
            color: theme.palette.text.hint,
            "&:hover": { color: "white", bgcolor: "rgba(255,255,255,0.1)" },
          }}
        >
          <X size={20} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ px: 3, pb: 4 }}>
        <Stack spacing={4}>
          <Stack
            direction="row"
            spacing={1}
            justifyContent="center"
            sx={{ mt: 1 }}
          >
            {[1, 5, 10, 30].map((min) => (
              <Chip
                key={min}
                label={`+${min}분`}
                onClick={() => addTime(min)}
                icon={<Plus size={12} />}
                sx={{
                  bgcolor: "rgba(30, 41, 59, 0.5)",
                  color: theme.palette.text.disabled,
                  border: "1px solid rgba(51, 65, 85, 0.5)",
                  fontWeight: 600,
                  "&:hover": {
                    bgcolor: alpha(theme.palette.primary.main, 0.15),
                    color: theme.palette.primary.main,
                    borderColor: alpha(theme.palette.primary.main, 0.3),
                  },
                  "& .MuiChip-icon": { color: "inherit" },
                }}
              />
            ))}
          </Stack>

          <Stack
            direction="row"
            spacing={3}
            justifyContent="center"
            alignItems="center"
          >
            <Stack alignItems="center" spacing={1}>
              <IconButton
                onClick={incrementMinutes}
                sx={{
                  color: theme.palette.primary.main,
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                }}
              >
                <ChevronUp size={24} />
              </IconButton>

              <TextField
                value={minutes}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (Number.isNaN(val)) return setMinutes(0);
                  setMinutes(Math.min(99, Math.max(0, val)));
                }}
                inputProps={{
                  style: {
                    textAlign: "center",
                    fontSize: "48px",
                    fontWeight: 700,
                    fontFamily: "monospace",
                    padding: "16px 8px",
                  },
                  maxLength: 2,
                  inputMode: "numeric",
                }}
                sx={{
                  width: "100px",
                  "& .MuiOutlinedInput-root": {
                    bgcolor: "rgba(30, 41, 59, 0.5)",
                    borderRadius: "16px",
                    "& fieldset": {
                      borderColor: "rgba(51, 65, 85, 0.5)",
                      borderWidth: "2px",
                    },
                    "&.Mui-focused fieldset": {
                      borderColor: theme.palette.primary.main,
                    },
                  },
                  "& .MuiInputBase-input": {
                    color: minutes > 0 ? "white" : "#4b5563",
                  },
                }}
              />

              <IconButton
                onClick={decrementMinutes}
                sx={{
                  color: theme.palette.primary.main,
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                }}
              >
                <ChevronDown size={24} />
              </IconButton>
            </Stack>

            <Typography
              sx={{
                fontSize: "48px",
                color: theme.palette.text.disabled,
                fontWeight: 300,
                pb: 4,
              }}
            >
              :
            </Typography>

            <Stack alignItems="center" spacing={1}>
              <IconButton
                onClick={incrementSeconds}
                sx={{
                  color: theme.palette.primary.main,
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                }}
              >
                <ChevronUp size={24} />
              </IconButton>

              <TextField
                value={seconds}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (Number.isNaN(val)) return setSeconds(0);
                  setSeconds(Math.min(59, Math.max(0, val)));
                }}
                inputProps={{
                  style: {
                    textAlign: "center",
                    fontSize: "48px",
                    fontWeight: 700,
                    fontFamily: "monospace",
                    padding: "16px 8px",
                  },
                  maxLength: 2,
                  inputMode: "numeric",
                }}
                sx={{
                  width: "100px",
                  "& .MuiOutlinedInput-root": {
                    bgcolor: "rgba(30, 41, 59, 0.5)",
                    borderRadius: "16px",
                    "& fieldset": {
                      borderColor: "rgba(51, 65, 85, 0.5)",
                      borderWidth: "2px",
                    },
                    "&.Mui-focused fieldset": {
                      borderColor: theme.palette.primary.main,
                    },
                  },
                  "& .MuiInputBase-input": {
                    color: seconds > 0 || minutes > 0 ? "white" : "#4b5563",
                  },
                }}
              />

              <IconButton
                onClick={decrementSeconds}
                sx={{
                  color: theme.palette.primary.main,
                  bgcolor: alpha(theme.palette.primary.main, 0.1),
                }}
              >
                <ChevronDown size={24} />
              </IconButton>
            </Stack>
          </Stack>

          <Button
            fullWidth
            variant="contained"
            size="large"
            startIcon={<Play size={20} fill="currentColor" />}
            onClick={handleStart}
            disabled={minutes === 0 && seconds === 0}
            sx={{
              height: 56,
              borderRadius: "16px",
              bgcolor: theme.palette.primary.main,
              fontSize: "16px",
              fontWeight: 700,
              textTransform: "none",
              boxShadow: `0 4px 12px ${alpha(theme.palette.primary.main, 0.3)}`,
              "&:hover": {
                bgcolor: theme.palette.primary.dark,
                transform: "translateY(-1px)",
              },
              "&:disabled": {
                bgcolor: theme.palette.border.primary,
                color: theme.palette.text.hint,
              },
            }}
          >
            타이머 시작
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
};

export default TimerDialog;
