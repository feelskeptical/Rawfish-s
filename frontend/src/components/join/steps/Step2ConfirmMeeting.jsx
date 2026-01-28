import { Box, Typography, useTheme, Card, Skeleton } from '@mui/material';
import { Users } from 'lucide-react';

const Step2ConfirmMeeting = ({ meetingInfo, loading }) => {
  const theme = useTheme();

  if (loading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Skeleton variant="rectangular" height={60} />
        <Skeleton variant="rectangular" height={120} />
        <Skeleton variant="rectangular" height={80} />
      </Box>
    );
  }

  if (!meetingInfo) {
    return (
      <Box sx={{ textAlign: 'center', py: 4 }}>
        <Typography variant="body1" sx={{ color: theme.palette.text.secondary }}>
          회의 정보를 불러오는 중...
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <Box>
        <Typography variant="h4" sx={{ mb: 1.5, fontWeight: 700, fontSize: { xs: '1.75rem', sm: '2.25rem' }, color: theme.palette.text.primary }}>
          회의 정보 확인
        </Typography>
        <Typography variant="body1" sx={{ color: theme.palette.text.secondary, fontSize: '1.05rem' }}>
          참가하실 회의 정보를 확인하세요
        </Typography>
      </Box>

      <Card
        sx={{
          bgcolor: theme.palette.background.elevated,
          border: `1px solid ${theme.palette.border.primary}`,
          borderRadius: 2,
          p: 3,
        }}
      >
        <Typography variant="h6" sx={{ mb: 2, fontWeight: 700 }}>
          {meetingInfo.title || '회의 제목 없음'}
        </Typography>

        {meetingInfo.roomInfo && (
          <Typography
            variant="body2"
            sx={{ mb: 3, color: theme.palette.text.secondary }}
          >
            {meetingInfo.roomInfo}
          </Typography>
        )}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {meetingInfo.hostNickname && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Users size={18} color={theme.palette.text.secondary} />
              <Typography variant="body2" sx={{ color: theme.palette.text.secondary }}>
                호스트: {meetingInfo.hostNickname}
              </Typography>
            </Box>
          )}
        </Box>
      </Card>

      <Typography
        variant="body2"
        sx={{
          color: theme.palette.text.secondary,
          textAlign: 'center',
          px: 2,
        }}
      >
        다음 단계에서 카메라와 마이크를 설정합니다
      </Typography>
    </Box>
  );
};

export default Step2ConfirmMeeting;
