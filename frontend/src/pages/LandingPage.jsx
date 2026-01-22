import { Box, useTheme } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import AppHeader from "../components/common/AppHeader";
import HeroSection from "../components/landing/HeroSection";
import FeaturesSection from "../components/landing/FeaturesSection";
import CTASection from "../components/landing/CTASection";
import LandingFooter from "../components/landing/LandingFooter";
import { useAuth } from "../hooks/useAuth";

const LandingPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const { isAuthenticated, username, logout } = useAuth();
  const [meetingCode, setMeetingCode] = useState("");

  const handleLogout = () => {
    logout('/');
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
    navigate(isAuthenticated ? "/create" : "/login");
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: theme.palette.background.default,
      }}
    >
      <AppHeader
        isAuthenticated={isAuthenticated}
        username={username}
        onLogout={handleLogout}
        variant="button"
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
