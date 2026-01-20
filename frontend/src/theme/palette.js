// Primary 색상 변경 지점 - 이 값만 수정하면 전체 앱에 반영
const PRIMARY_BASE = "#ffa1d8"; // Teal

export const palette = {
  primary: {
    main: PRIMARY_BASE,
    light: "#2dd4bf", // Teal-400
    dark: "#0d9488", // Teal-700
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
    default: "#0a0f1a",
    paper: "#060913",
    elevated: "#0f1419",
    card: "#1a1f2e",
  },
  border: {
    primary: "#1f2937",
    secondary: "rgba(51, 65, 85, 0.3)",
  },
  text: {
    primary: "#ffffff",
    secondary: "#e5e7eb",
    disabled: "#9ca3af",
    hint: "#6b7280",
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
