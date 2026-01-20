import { Box, Typography, TextField, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';

const JoinMeetingForm = ({
  formData,
  onChange,
  codeDisabled,
  nicknameDisabled,
  isLoggedIn,
}) => {
  const theme = useTheme();

  return (
    <>
      {/* Meeting Code Input */}
      <Box>
        <Typography
          sx={{
            mb: 1,
            fontSize: '0.875rem',
            fontWeight: 600,
            color: theme.palette.text.secondary,
          }}
        >
          회의 코드 <span style={{ color: theme.palette.error.main }}>*</span>
        </Typography>
        <TextField
          fullWidth
          name="meetingCode"
          placeholder="예: ABC123"
          value={formData.meetingCode}
          onChange={onChange}
          disabled={codeDisabled}
          inputProps={{
            maxLength: 6,
            style: {
              textTransform: 'uppercase',
              textAlign: 'center',
              fontSize: '1.125rem',
              letterSpacing: '0.1em'
            },
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              bgcolor: theme.palette.background.elevated,
              '&:hover': {
                bgcolor: alpha(theme.palette.background.elevated, 0.8),
              },
              '&.Mui-focused': {
                bgcolor: theme.palette.background.elevated,
              },
              '&.Mui-disabled': {
                bgcolor: alpha(theme.palette.background.elevated, 0.5),
              },
            },
          }}
        />
      </Box>

      {/* Nickname Input */}
      <Box>
        <Typography
          sx={{
            mb: 1,
            fontSize: '0.875rem',
            fontWeight: 600,
            color: theme.palette.text.secondary,
          }}
        >
          닉네임 <span style={{ color: theme.palette.error.main }}>*</span>
        </Typography>
        <TextField
          fullWidth
          name="nickname"
          placeholder="회의에서 사용할 이름을 입력하세요"
          value={formData.nickname}
          onChange={onChange}
          disabled={nicknameDisabled}
          inputProps={{
            maxLength: 20,
          }}
          sx={{
            '& .MuiOutlinedInput-root': {
              bgcolor: theme.palette.background.elevated,
              '&:hover': {
                bgcolor: alpha(theme.palette.background.elevated, 0.8),
              },
              '&.Mui-focused': {
                bgcolor: theme.palette.background.elevated,
              },
              '&.Mui-disabled': {
                bgcolor: alpha(theme.palette.background.elevated, 0.5),
              },
            },
          }}
        />
        {isLoggedIn && (
          <Typography
            sx={{
              mt: 0.5,
              fontSize: '0.75rem',
              color: theme.palette.text.hint,
            }}
          >
            로그인된 사용자는 자동으로 닉네임이 설정됩니다
          </Typography>
        )}
      </Box>
    </>
  );
};

export default JoinMeetingForm;
