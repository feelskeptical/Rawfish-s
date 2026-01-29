import { Box, TextField, Typography, useTheme, Alert } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { LogIn } from "lucide-react";

const Step1EnterCode = ({ meetingCode, onChange, errors, isLoggedIn }) => {
  const theme = useTheme();

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <Box sx={{ textAlign: "center" }}>
        <Box
          sx={{
            width: 80,
            height: 80,
            borderRadius: 3,
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            mx: "auto",
            mb: 3,
          }}
        >
          <LogIn size={40} color={theme.palette.primary.main} />
        </Box>
        <Typography
          variant="h4"
          sx={{
            mb: 1.5,
            fontWeight: 700,
            fontSize: { xs: "1.75rem", sm: "2.25rem" },
            color: theme.palette.text.primary,
          }}
        >
          회의 코드 입력
        </Typography>
        <Typography
          variant="body1"
          sx={{ color: theme.palette.text.secondary, fontSize: "1.05rem" }}
        >
          참가하실 회의 코드를 입력해주세요
        </Typography>
      </Box>

      <TextField
        fullWidth
        label="회의 코드"
        name="meetingCode"
        value={meetingCode}
        onChange={(e) => {
          const value = e.target.value.toUpperCase();
          if (value.length <= 8) {
            onChange({ target: { name: "meetingCode", value } });
          }
        }}
        placeholder="예: AB12CD34"
        required
        error={!!errors.meetingCode}
        helperText={errors.meetingCode || "8자리 회의 코드를 입력하세요"}
        inputProps={{
          maxLength: 8,
          style: {
            textTransform: "uppercase",
            fontSize: "1.25rem",
            fontWeight: 600,
            textAlign: "center",
            letterSpacing: "0.25em",
          },
        }}
        sx={{
          "& .MuiOutlinedInput-root": {
            bgcolor: theme.palette.background.elevated,
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: theme.palette.primary.light,
            },
          },
        }}
      />

      {!isLoggedIn ? (
        <Alert severity="info" sx={{ mt: 1 }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
            게스트로 참가 중
          </Typography>
          <Typography variant="body2">
            로그인하지 않은 상태입니다. 회의 참가는 가능하지만 일부 기능이 제한될 수 있습니다.
          </Typography>
        </Alert>
      ) : (
        <Alert severity="success" sx={{ mt: 1 }}>
          <Typography variant="body2">
            로그인된 상태로 회의에 참가합니다.
          </Typography>
        </Alert>
      )}
    </Box>
  );
};

export default Step1EnterCode;
