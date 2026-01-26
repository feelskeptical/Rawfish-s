import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Info } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const GuestNotice = () => {
  const theme = useTheme();
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        p: 2,
        borderRadius: 2,
        bgcolor: alpha(theme.palette.primary.main, 0.05),
        border: `1px solid ${alpha(theme.palette.primary.main, 0.1)}`,
        display: 'flex',
        gap: 1.5,
      }}
    >
      <Info size={20} color={theme.palette.primary.main} style={{ marginTop: 2, flexShrink: 0 }} />
      <Box>
        <Typography
          sx={{
            fontSize: '0.875rem',
            color: theme.palette.text.secondary,
            mb: 0.5,
          }}
        >
          💡 <strong>게스트로 참가하기</strong>
        </Typography>
        <Typography
          sx={{
            fontSize: '0.875rem',
            color: theme.palette.text.secondary,
          }}
        >
          로그인 없이{' '}
          <span
            onClick={() => navigate('/')}
            style={{
              color: theme.palette.primary.main,
              cursor: 'pointer',
              textDecoration: 'underline',
              fontWeight: 600,
            }}
          >
            회의 코드 입력
          </span>
          으로 바로 참가할 수 있습니다.
        </Typography>
      </Box>
    </Box>
  );
};

export default GuestNotice;
