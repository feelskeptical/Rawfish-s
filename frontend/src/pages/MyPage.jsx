import { Box, Container, useTheme } from '@mui/material';
import { motion } from 'framer-motion';
import AppHeader from '../components/common/AppHeader';
import WelcomeSection from '../components/home/WelcomeSection';
import ActionCards from '../components/home/ActionCards';
import RecentMeetings from '../components/home/RecentMeetings';
import { useAuth } from '../hooks/useAuth';
import { useEffect } from 'react';

const MyPage = () => {
  const theme = useTheme();
  const { username, logout, requireAuth } = useAuth();

  useEffect(() => {
    requireAuth('/login');
  }, [requireAuth]);

  const recentMeetings = [
    { id: 'room_1', title: 'MVP 기능 확정 회의', date: '2024-01-19', duration: '1시간 15분', participants: 5 },
    { id: 'room_2', title: 'UI/UX 디자인 검토', date: '2024-01-18', duration: '45분', participants: 3 },
    { id: 'room_3', title: '스프린트 계획 회의', date: '2024-01-17', duration: '2시간', participants: 7 },
    { id: 'room_4', title: '백엔드 API 설계 논의', date: '2024-01-16', duration: '1시간 30분', participants: 4 },
    { id: 'room_5', title: '프론트엔드 코드 리뷰', date: '2024-01-15', duration: '50분', participants: 3 },
    { id: 'room_6', title: '데이터베이스 스키마 검토', date: '2024-01-14', duration: '1시간', participants: 5 },
    { id: 'room_7', title: '보안 취약점 분석', date: '2024-01-13', duration: '1시간 45분', participants: 6 },
    { id: 'room_8', title: '배포 파이프라인 구축', date: '2024-01-12', duration: '2시간 30분', participants: 4 },
    { id: 'room_9', title: '사용자 피드백 분석', date: '2024-01-11', duration: '55분', participants: 8 },
    { id: 'room_10', title: '성능 최적화 논의', date: '2024-01-10', duration: '1시간 20분', participants: 5 },
    { id: 'room_11', title: 'AI 모델 통합 검토', date: '2024-01-09', duration: '1시간 40분', participants: 4 },
    { id: 'room_12', title: '테스트 자동화 계획', date: '2024-01-08', duration: '1시간', participants: 3 },
    { id: 'room_13', title: '모바일 앱 연동 논의', date: '2024-01-07', duration: '1시간 15분', participants: 6 },
    { id: 'room_14', title: '중간 발표 준비', date: '2024-01-06', duration: '2시간', participants: 7 },
    { id: 'room_15', title: '최종 점검 회의', date: '2024-01-05', duration: '3시간', participants: 10 },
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

export default MyPage;
