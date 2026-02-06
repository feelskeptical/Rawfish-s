import React from "react";
import { Box, Stack, Typography, Chip, IconButton } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { Clock, Users, Info } from "lucide-react";

const ViewingArea = ({
  currentAgenda,
  focusStatus, // 'focus' | 'caution' | 'off-track'
  timer,
  totalTime,
  participantCount,
  onInfoClick,
  dockedTimerVisible,
  dockedTime,
  dockedTimerStatus = "normal", // 'normal' | 'warning' | 'ended'
  onUndock,
  compact = false, // 모바일용 컴팩트 모드
}) => {
  const theme = useTheme();

  const meetingTimeLabel = totalTime || "00:00";

  const getDockedStyle = () => {
    switch (dockedTimerStatus) {
      case "warning":
        return {
          bgcolor: theme.palette.warning.light,
          border: `1px solid ${alpha(theme.palette.warning.main, 0.5)}`,
          color: theme.palette.warning.main,
        };
      case "ended":
        return {
          bgcolor: theme.palette.error.light,
          border: `1px solid ${alpha(theme.palette.error.main, 0.5)}`,
          color: theme.palette.error.main,
          animation: "pulse-docked 2s infinite",
        };
      default:
        return {
          bgcolor: alpha(theme.palette.primary.main, 0.15),
          border: `1px solid ${alpha(theme.palette.primary.main, 0.5)}`,
          color: theme.palette.primary.main,
        };
    }
  };

  const dockedStyle = getDockedStyle();

  const getFocusConfig = (status) => {
    switch (status) {
      case "focus":
        return {
          icon: "🟢",
          text: "집중",
          color: theme.palette.status.focus.color,
          bgColor: theme.palette.status.focus.bg,
          borderColor: theme.palette.status.focus.border,
        };
      case "caution":
        return {
          icon: "🟡",
          text: "주의",
          color: theme.palette.status.caution.color,
          bgColor: theme.palette.status.caution.bg,
          borderColor: theme.palette.status.caution.border,
        };
      case "off-track":
        return {
          icon: "🔴",
          text: "안건 이탈",
          color: theme.palette.status.offTrack.color,
          bgColor: theme.palette.status.offTrack.bg,
          borderColor: theme.palette.status.offTrack.border,
        };
      default:
        return {
          icon: "⚪",
          text: "대기",
          color: theme.palette.text.hint,
          bgColor: alpha(theme.palette.text.hint, 0.1),
          borderColor: alpha(theme.palette.text.hint, 0.3),
        };
    }
  };

  const focusConfig = getFocusConfig(focusStatus);

  // 컴팩트 모드 (모바일)
  if (compact) {
    return (
      <Box
        sx={{
          height: "100%",
          bgcolor: theme.palette.background.paper,
          borderBottom: `1px solid ${theme.palette.border.primary}`,
          display: "flex",
          alignItems: "center",
          px: 1.5,
          gap: 1,
        }}
      >
        <IconButton
          onClick={onInfoClick}
          size="small"
          sx={{
            width: 32,
            height: 32,
            bgcolor: alpha(theme.palette.text.disabled, 0.1),
            color: theme.palette.text.disabled,
            flexShrink: 0,
          }}
        >
          <Info size={16} />
        </IconButton>

        <Typography
          sx={{
            fontSize: "14px",
            fontWeight: 600,
            color: "white",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            flex: 1,
            minWidth: 0,
          }}
        >
          {currentAgenda}
        </Typography>

        <Chip
          icon={<Clock size={14} color={theme.palette.primary.main} />}
          label={meetingTimeLabel}
          size="small"
          sx={{
            bgcolor: alpha(theme.palette.primary.main, 0.12),
            color: theme.palette.primary.main,
            fontWeight: 700,
            height: "26px",
            flexShrink: 0,
            "& .MuiChip-label": { px: 0.75 },
          }}
        />

        <Chip
          icon={<span style={{ fontSize: "12px" }}>{focusConfig.icon}</span>}
          label={focusConfig.text}
          size="small"
          sx={{
            bgcolor: focusConfig.bgColor,
            color: focusConfig.color,
            fontWeight: 600,
            height: "26px",
            flexShrink: 0,
            "& .MuiChip-label": { px: 0.5 },
          }}
        />

        <Chip
          icon={<Users size={14} color={theme.palette.text.disabled} />}
          label={participantCount}
          size="small"
          sx={{
            bgcolor: alpha(theme.palette.text.disabled, 0.1),
            color: theme.palette.text.disabled,
            height: "26px",
            flexShrink: 0,
            "& .MuiChip-label": { px: 0.5 },
          }}
        />

        {/* 모바일 docked timer */}
        {dockedTimerVisible && (
          <Chip
            icon={<Clock size={14} color={dockedStyle.color} />}
            label={dockedTime}
            onClick={onUndock}
            size="small"
            sx={{
              ...dockedStyle,
              fontWeight: 700,
              fontSize: "12px",
              height: "26px",
              cursor: "pointer",
              flexShrink: 0,
              animation:
                dockedTimerStatus === "ended"
                  ? "pulse-docked 2s infinite"
                  : "fadeIn 0.3s ease",
              "@keyframes fadeIn": {
                from: { opacity: 0, transform: "scale(0.9)" },
                to: { opacity: 1, transform: "scale(1)" },
              },
              "@keyframes pulse-docked": {
                "0%": { boxShadow: `0 0 0 0 ${dockedStyle.color}40` },
                "70%": { boxShadow: `0 0 0 4px ${dockedStyle.color}00` },
                "100%": { boxShadow: `0 0 0 0 ${dockedStyle.color}00` },
              },
              "& .MuiChip-label": { px: 0.5 },
            }}
          />
        )}
      </Box>
    );
  }

  // 일반 모드 (데스크톱)
  return (
    <Box
      sx={{
        height: "100%",
        bgcolor: theme.palette.background.paper,
        borderBottom: `1px solid ${theme.palette.border.primary}`,
        display: "flex",
        alignItems: "center",
        px: 3,
        gap: 2,
      }}
    >
      <IconButton
        onClick={onInfoClick}
        sx={{
          width: 40,
          height: 40,
          bgcolor: alpha(theme.palette.text.disabled, 0.1),
          border: `1px solid ${alpha(theme.palette.text.disabled, 0.2)}`,
          color: theme.palette.text.disabled,
          "&:hover": {
            bgcolor: alpha(theme.palette.text.disabled, 0.2),
            color: theme.palette.primary.main,
          },
        }}
      >
        <Info size={20} />
      </IconButton>

      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ flex: 1, minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: "13px",
            fontWeight: 600,
            color: theme.palette.text.hint,
            textTransform: "uppercase",
            letterSpacing: "0.5px",
            flexShrink: 0,
          }}
        >
          현재 안건
        </Typography>
        <Typography
          sx={{
            fontSize: "18px",
            fontWeight: 700,
            color: "white",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            minWidth: 0,
          }}
        >
          {currentAgenda}
        </Typography>
      </Stack>

      {dockedTimerVisible && (
        <Chip
          icon={<Clock size={16} color={dockedStyle.color} />}
          label={dockedTime}
          onClick={onUndock}
          sx={{
            ...dockedStyle,
            fontWeight: 700,
            fontSize: "14px",
            height: "36px",
            cursor: "pointer",
            px: 1,
            flexShrink: 0,
            animation:
              dockedTimerStatus === "ended"
                ? "pulse-docked 2s infinite"
                : "fadeIn 0.3s ease",
            "@keyframes fadeIn": {
              from: { opacity: 0, transform: "scale(0.9)" },
              to: { opacity: 1, transform: "scale(1)" },
            },
            "@keyframes pulse-docked": {
              "0%": { boxShadow: `0 0 0 0 ${dockedStyle.color}40` },
              "70%": { boxShadow: `0 0 0 6px ${dockedStyle.color}00` },
              "100%": { boxShadow: `0 0 0 0 ${dockedStyle.color}00` },
            },
            "&:hover": {
              filter: "brightness(1.2)",
            },
          }}
        />
      )}

      <Box sx={{ flexShrink: 0 }}>
        <Chip
          icon={<span style={{ fontSize: "16px" }}>{focusConfig.icon}</span>}
          label={focusConfig.text}
          sx={{
            bgcolor: focusConfig.bgColor,
            border: `1px solid ${focusConfig.borderColor}`,
            color: focusConfig.color,
            fontWeight: 600,
            fontSize: "14px",
            height: "36px",
            px: 1,
          }}
        />
      </Box>

      <Stack direction="row" spacing={2} alignItems="center" sx={{ flexShrink: 0 }}>
        <Box
          sx={{
            width: "1px",
            height: "40px",
            bgcolor: theme.palette.border.primary,
          }}
        />

        <Stack direction="row" spacing={1} alignItems="center">
          <Clock size={18} color={theme.palette.text.hint} />
          <Stack>
            <Typography
              sx={{
                fontSize: "11px",
                color: theme.palette.text.hint,
                lineHeight: 1,
              }}
            >
              전체
            </Typography>
            <Typography
              sx={{
                fontSize: "16px",
                fontWeight: 600,
                color: theme.palette.text.disabled,
                fontVariantNumeric: "tabular-nums",
                lineHeight: 1.2,
              }}
            >
              {meetingTimeLabel}
            </Typography>
          </Stack>
        </Stack>
      </Stack>

      <Chip
        icon={<Users size={16} color={theme.palette.text.disabled} />}
        label={`${participantCount}명 참여 중`}
        size="small"
        sx={{
          bgcolor: alpha(theme.palette.text.disabled, 0.1),
          color: theme.palette.text.disabled,
          fontWeight: 500,
          flexShrink: 0,
        }}
      />
    </Box>
  );
};

export default ViewingArea;
