import { Route, Routes } from "react-router-dom";
import LandingPage from "../pages/LandingPage";
import HomePage from "../pages/HomePage";
import JoinMeetingPage from "../pages/JoinMeetingPage";
import CreateMeetingPage from "../pages/CreateMeetingPage";
import MediaSetupPage from "../pages/MediaSetupPage";
import MeetingSummaryPage from "../pages/MeetingSummaryPage";
import MeetingRoomPage from "../pages/MeetingRoomPage";
import LoginPage from "../pages/auth/LoginPage";
import SignupPage from "../pages/auth/SignupPage";

const AppRouter = () => {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/home" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/join" element={<JoinMeetingPage />} />
      <Route path="/create" element={<CreateMeetingPage />} />
      <Route path="/media-setup" element={<MediaSetupPage />} />
      <Route path="/meeting/:roomId" element={<MeetingRoomPage />} />
      <Route path="/summary/:roomId" element={<MeetingSummaryPage />} />
    </Routes>
  );
};

export default AppRouter;
