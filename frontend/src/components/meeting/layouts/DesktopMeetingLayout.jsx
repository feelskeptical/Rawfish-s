/**
 * DesktopMeetingLayout - 데스크톱/태블릿용 회의 레이아웃
 *
 * 구조: 상단 ViewingArea + 중앙 (AgendaPanel | VideoPanel | SidePanel) + 하단 InteractionArea
 */
import React from "react";
import { Box } from "@mui/material";
import { alpha } from "@mui/material/styles";

import ViewingArea from "../ViewingArea";
import AgendaPanel from "../AgendaPanel";
import VideoPanel from "../VideoPanel";
import SidePanel from "../SidePanel";
import InteractionArea from "../InteractionArea";

const DesktopMeetingLayout = ({
  // ViewingArea props
  currentAgendaTitle,
  focusStatus,
  formattedTimer,
  formattedTotalTime,
  participantCount,
  onInfoClick,
  dockedTimerVisible,
  dockedTimerStatus,
  onUndock,

  // AgendaPanel props
  agendas,
  isAgendaOpen,
  onAgendaToggle,
  onAgendaAdd,
  onAgendaEdit,
  onAgendaCheck,
  onAgendaRemove,
  onAgendaReorder,
  canManageAgenda,

  // VideoPanel props
  participants,
  isScreenSharing,
  screenSharerId,
  mirrorEnabled,
  isVideoLoading,

  // SidePanel props
  activeRightTab,
  onRightTabChange,
  isSidePanelOpen,
  onSidePanelToggle,
  transcriptItems,
  speakQueue,
  chatMessages,
  onSendChat,

  // InteractionArea props
  isMicOn,
  isCameraOn,
  isHandRaised,
  isHost,
  onMicToggle,
  onCameraToggle,
  onScreenShareToggle,
  onSpeakRequest,
  onLeave,
  onTimerClick,
  onInviteClick,
  onSettingsClick,
  micDisabled,
  micDisabledReason,
  cameraDisabled,
  cameraDisabledReason,
  screenShareDisabled,
  screenShareDisabledReason,

  // Off-agenda glow effect
  offAgendaActive,
  offAgendaGlowShadow,
  offAgendaGlowShadowStrong,
}) => {
  return (
    <>
      {/* Off-agenda 글로우 효과 */}
      <Box
        aria-hidden="true"
        sx={{
          position: "fixed",
          inset: 0,
          pointerEvents: "none",
          zIndex: 1200,
          opacity: offAgendaActive ? 1 : 0,
          transition: "opacity 220ms ease",
          boxShadow: offAgendaGlowShadow,
          animation: offAgendaActive
            ? "offAgendaPulse 2.6s ease-in-out infinite"
            : "none",
          "@keyframes offAgendaPulse": {
            "0%": { boxShadow: offAgendaGlowShadow },
            "50%": { boxShadow: offAgendaGlowShadowStrong },
            "100%": { boxShadow: offAgendaGlowShadow },
          },
        }}
      />

      {/* Viewing Area - 상단 정보 영역 */}
      <Box sx={{ height: "80px", flexShrink: 0 }}>
        <ViewingArea
          currentAgenda={currentAgendaTitle}
          focusStatus={focusStatus}
          timer={formattedTimer}
          totalTime={formattedTotalTime}
          participantCount={participantCount}
          onInfoClick={onInfoClick}
          dockedTimerVisible={dockedTimerVisible}
          dockedTime={formattedTimer}
          dockedTimerStatus={dockedTimerStatus}
          onUndock={onUndock}
        />
      </Box>

      {/* 중앙 영역 - AgendaPanel | VideoPanel | SidePanel */}
      <Box
        sx={{
          flex: 1,
          display: "flex",
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <AgendaPanel
          agendas={agendas}
          isOpen={isAgendaOpen}
          onToggle={onAgendaToggle}
          onAgendaAdd={onAgendaAdd}
          onAgendaEdit={onAgendaEdit}
          onAgendaCheck={onAgendaCheck}
          onAgendaRemove={onAgendaRemove}
          onAgendaReorder={onAgendaReorder}
          canManage={canManageAgenda}
        />

        <VideoPanel
          participants={participants}
          isScreenSharing={isScreenSharing}
          screenSharerId={screenSharerId}
          mirrorEnabled={mirrorEnabled}
          isLoading={isVideoLoading}
        />

        <SidePanel
          activeTab={activeRightTab}
          onTabChange={onRightTabChange}
          isOpen={isSidePanelOpen}
          onToggle={onSidePanelToggle}
          transcript={transcriptItems}
          speakQueue={speakQueue}
          participants={participants}
          chatMessages={chatMessages}
          onSendChat={onSendChat}
        />
      </Box>

      {/* Interaction Area - 하단 컨트롤 영역 */}
      <Box sx={{ height: "88px", flexShrink: 0 }}>
        <InteractionArea
          isMicOn={isMicOn}
          isCameraOn={isCameraOn}
          isScreenSharing={isScreenSharing}
          isHandRaised={isHandRaised}
          isHost={isHost}
          onMicToggle={onMicToggle}
          onCameraToggle={onCameraToggle}
          onScreenShareToggle={onScreenShareToggle}
          onSpeakRequest={onSpeakRequest}
          onLeave={onLeave}
          onTimerClick={onTimerClick}
          onInviteClick={onInviteClick}
          onSettingsClick={onSettingsClick}
          micDisabled={micDisabled}
          micDisabledReason={micDisabledReason}
          cameraDisabled={cameraDisabled}
          cameraDisabledReason={cameraDisabledReason}
          screenShareDisabled={screenShareDisabled}
          screenShareDisabledReason={screenShareDisabledReason}
        />
      </Box>
    </>
  );
};

export default DesktopMeetingLayout;
