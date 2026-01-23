// Primary 색상 변경 지점 - 이 값만 수정하면 전체 앱에 반영
const PRIMARY_BASE = "#39C5BB"; // Modern Blue

export const palette = {
  primary: {
    main: PRIMARY_BASE,
    light: "#818CF8",
    dark: "#4F46E5",
    contrastText: "#ffffff",
  },
  success: {
    main: "#10b981",
    light: "rgba(16, 185, 129, 0.1)",
    border: "rgba(16, 185, 129, 0.3)",
  },
  error: {
    main: "#ef4444",
    light: "rgba(239, 68, 68, 0.15)",
    border: "rgba(239, 68, 68, 0.3)",
  },
  warning: {
    main: "#f59e0b",
    light: "rgba(245, 158, 11, 0.1)",
    border: "rgba(245, 158, 11, 0.3)",
  },
  background: {
    default: "#0B0F19",
    paper: "#131820",
    elevated: "#1A1F2E",
    card: "#1A1F2E",
  },
  border: {
    primary: "rgba(255, 255, 255, 0.08)",
    secondary: "rgba(255, 255, 255, 0.05)",
  },
  text: {
    primary: "#F9FAFB",
    secondary: "#D1D5DB",
    disabled: "#6B7280",
    hint: "#9CA3AF",
  },
  status: {
    focus: {
      color: "#10b981",
      bg: "rgba(16, 185, 129, 0.1)",
      border: "rgba(16, 185, 129, 0.3)",
    },
    caution: {
      color: "#f59e0b",
      bg: "rgba(245, 158, 11, 0.1)",
      border: "rgba(245, 158, 11, 0.3)",
    },
    offTrack: {
      color: "#ef4444",
      bg: "rgba(239, 68, 68, 0.1)",
      border: "rgba(239, 68, 68, 0.3)",
    },
  },
};
