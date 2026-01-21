import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';

const JoinGuestNotice = () => {
  const theme = useTheme();
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        p: 2,
        borderRadius: 2,
        bgcolor: alpha(theme.palette.primary.main, 0.05),
        border: `1px solid ${alpha(theme.palette.primary.main, 0.1)}`,
      }}
    >
      <Typography
        sx={{
          fontSize: '0.875rem',
          color: theme.palette.text.secondary,
          textAlign: 'center',
        }}
      >
        💡 게스트로 참가 중입니다. 회의 기록을 저장하려면{' '}
        <span
          onClick={() => navigate('/login')}
          style={{
            color: theme.palette.primary.main,
            cursor: 'pointer',
            textDecoration: 'underline',
          }}
        >
          로그인
        </span>
        하세요.
      </Typography>
    </Box>
  );
};

export default JoinGuestNotice;
