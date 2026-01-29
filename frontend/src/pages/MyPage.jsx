import { Box, Container, useTheme, CircularProgress, Typography } from '@mui/material';
import { motion } from 'framer-motion';
import AppHeader from '../components/common/AppHeader';
import WelcomeSection from '../components/home/WelcomeSection';

import RecentMeetings from '../components/home/RecentMeetings';
import { useAuth } from '../hooks/useAuth';
import { useEffect, useState } from 'react';
import { meetingService } from '../services/meetingService';

const MyPage = () => {
  const theme = useTheme();
  const { username, logout, requireAuth } = useAuth();
  const [recentMeetings, setRecentMeetings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    requireAuth('/login');
  }, [requireAuth]);

  useEffect(() => {
    const fetchMeetingHistory = async () => {
      try {
        setLoading(true);
        const meetings = await meetingService.getMeetingHistory();
        setRecentMeetings(meetings);
      } catch (error) {
        console.error('회의 히스토리 로딩 실패:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchMeetingHistory();
  }, []);

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: '100vh',
          bgcolor: theme.palette.background.default,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Box sx={{ textAlign: 'center' }}>
          <CircularProgress
            size={60}
            sx={{ color: theme.palette.primary.main, mb: 2 }}
          />
          <Typography variant="h6" sx={{ color: theme.palette.text.secondary }}>
            회의 기록을 불러오는 중...
          </Typography>
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        bgcolor: theme.palette.background.default,
      }}
    >
      <AppHeader
        isAuthenticated={true}
        username={username}
        onLogout={logout}
        variant="menu"
      />

      <Container maxWidth="lg" sx={{ py: { xs: 4, sm: 6, md: 8 } }}>
        <motion.div
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          <WelcomeSection username={username} />

          <RecentMeetings meetings={recentMeetings} />
        </motion.div>
      </Container>
    </Box>
  );
};

export default MyPage;
