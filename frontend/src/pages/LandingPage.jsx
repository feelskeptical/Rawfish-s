import { Box, useTheme } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import LandingHeader from '../components/landing/LandingHeader';
import HeroSection from '../components/landing/HeroSection';
import FeaturesSection from '../components/landing/FeaturesSection';
import CTASection from '../components/landing/CTASection';
import LandingFooter from '../components/landing/LandingFooter';

const LandingPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [meetingCode, setMeetingCode] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    const user = localStorage.getItem('user');
    if (token && user) {
      setIsAuthenticated(true);
      const parsedUser = JSON.parse(user);
      setUsername(parsedUser.username || parsedUser.name);
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('user');
    setIsAuthenticated(false);
    setUsername('');
  };

  const handleMeetingCodeChange = (e) => {
    setMeetingCode(e.target.value.toUpperCase());
  };

  const handleJoinMeeting = () => {
    if (meetingCode.trim()) {
      navigate(`/join?code=${meetingCode.trim()}`);
    }
  };

  const handleCreateMeeting = () => {
    navigate(isAuthenticated ? '/create' : '/login');
  };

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
        overflow: 'auto',
      }}
    >
      <LandingHeader
        isAuthenticated={isAuthenticated}
        username={username}
        onLogout={handleLogout}
      />

      <HeroSection
        isAuthenticated={isAuthenticated}
        meetingCode={meetingCode}
        onMeetingCodeChange={handleMeetingCodeChange}
        onCreateMeeting={handleCreateMeeting}
        onJoinMeeting={handleJoinMeeting}
      />

      <FeaturesSection />

      <CTASection isAuthenticated={isAuthenticated} />

      <LandingFooter />
    </Box>
  );
};

export default LandingPage;
