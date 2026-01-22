import { Route, Routes } from "react-router-dom";
import LandingPage from "../pages/LandingPage";
import HomePage from "../pages/HomePage";
import JoinMeetingFlowPage from "../pages/JoinMeetingFlowPage";
import CreateMeetingFlowPage from "../pages/CreateMeetingFlowPage";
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
      <Route path="/join" element={<JoinMeetingFlowPage />} />
      <Route path="/create" element={<CreateMeetingFlowPage />} />
      <Route path="/meeting/:roomId" element={<MeetingRoomPage />} />
      <Route path="/summary" element={<MeetingSummaryPage />} />
    </Routes>
  );
};

export default AppRouter;
