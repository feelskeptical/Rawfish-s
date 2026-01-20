import { Box, Typography, useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { Plus } from 'lucide-react';

const CreateMeetingHeader = () => {
  const theme = useTheme();

  return (
    <Box sx={{ textAlign: 'center', mb: 4 }}>
      <Box
        sx={{
          width: 80,
          height: 80,
          borderRadius: 3,
          bgcolor: alpha(theme.palette.primary.main, 0.1),
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          mx: 'auto',
          mb: 3,
        }}
      >
        <Plus size={40} color={theme.palette.primary.main} />
      </Box>
      <Typography
        variant="h3"
        sx={{
          mb: 2,
          fontWeight: 700,
          fontSize: { xs: '2rem', sm: '2.5rem' },
        }}
      >
        새 회의 만들기
      </Typography>
      <Typography
        variant="body1"
        sx={{
          color: theme.palette.text.secondary,
          fontSize: { xs: '0.875rem', sm: '1rem' },
        }}
      >
        회의 정보와 안건을 입력하여 새로운 회의를 시작하세요
      </Typography>
    </Box>
  );
};

export default CreateMeetingHeader;
