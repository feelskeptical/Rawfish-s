import { Route, Routes } from "react-router-dom";
import LandingPage from "../pages/LandingPage";
import MyPage from "../pages/MyPage";
import JoinMeetingFlowPage from "../pages/JoinMeetingFlowPage";
import CreateMeetingFlowPage from "../pages/CreateMeetingFlowPage";
import MeetingSummaryPage from "../pages/MeetingSummaryPage";
import MeetingRoomPage from "../pages/MeetingRoomPage";
import MeetingEndPage from "../pages/MeetingEndPage";
import LoginPage from "../pages/auth/LoginPage";
import SignupPage from "../pages/auth/SignupPage";
import MediaSetupPage from "../pages/MediaSetupPage";

const AppRouter = () => {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/mypage" element={<MyPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/join" element={<JoinMeetingFlowPage />} />
      <Route path="/join/:code" element={<JoinMeetingFlowPage />} />
      <Route path="/create" element={<CreateMeetingFlowPage />} />
      <Route path="/media-setup" element={<MediaSetupPage />} />
      <Route path="/meeting/:roomId" element={<MeetingRoomPage />} />
      <Route path="/meeting/:roomId/end" element={<MeetingEndPage />} />
      <Route path="/summary" element={<MeetingSummaryPage />} />
      <Route path="/summary/:roomId" element={<MeetingSummaryPage />} />
    </Routes>
  );
};

export default AppRouter;
