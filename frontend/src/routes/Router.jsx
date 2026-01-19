import { BrowserRouter, Route, Routes } from "react-router-dom";
import HomePage from "../pages/HomePage";
import MeetingRoomPage from "../pages/MeetingRoomPage";

const AppRouter = () => {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/meeting/:roomId" element={<MeetingRoomPage />} />
    </Routes>
  );
};

export default AppRouter;
