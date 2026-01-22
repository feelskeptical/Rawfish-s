import { Box, Container, useTheme } from '@mui/material';
import { motion } from 'framer-motion';
import AppHeader from '../components/common/AppHeader';
import WelcomeSection from '../components/home/WelcomeSection';
import ActionCards from '../components/home/ActionCards';
import RecentMeetings from '../components/home/RecentMeetings';
import { useAuth } from '../hooks/useAuth';
import { useEffect } from 'react';

const HomePage = () => {
  const theme = useTheme();
  const { username, logout, requireAuth } = useAuth();

  useEffect(() => {
    requireAuth('/login');
  }, [requireAuth]);

  const recentMeetings = [
    {
      id: 'room_1',
      title: 'MVP 기능 확정 회의',
      date: '2024-01-19',
      duration: '1시간 15분',
      participants: 5,
    },
    {
      id: 'room_2',
      title: 'UI/UX 디자인 검토',
      date: '2024-01-18',
      duration: '45분',
      participants: 3,
    },
    {
      id: 'room_3',
      title: '스프린트 계획 회의',
      date: '2024-01-17',
      duration: '2시간',
      participants: 7,
    },
  ];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1 },
    },
  };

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
          <ActionCards />
          <RecentMeetings meetings={recentMeetings} />
        </motion.div>
      </Container>
    </Box>
  );
};

export default HomePage;
