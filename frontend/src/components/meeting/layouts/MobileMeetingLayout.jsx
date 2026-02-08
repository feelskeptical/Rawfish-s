/**
 * MobileMeetingLayout - 모바일용 회의 레이아웃
 *
 * Samsung One UI 디자인 원칙 적용:
 * - 한 손 조작 최적화 (하단 중심 인터랙션)
 * - 48dp 이상 터치 타겟
 * - 바텀 시트 기반 패널
 * - 단일 열 비디오 그리드
 */
import React, { useState, useRef, useEffect, useCallback } from "react";
import { Box, SwipeableDrawer, IconButton, Typography, Chip } from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { ChevronUp, FileText, Users, MessageSquare } from "lucide-react";

import ViewingArea from "../ViewingArea";
import VideoPanel from "../VideoPanel";
import InteractionArea from "../InteractionArea";
import AgendaPanel from "../AgendaPanel";
import SidePanel from "../SidePanel";

const MobileMeetingLayout = ({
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
  const theme = useTheme();

  // 바텀 시트 상태 (One UI: 바텀 시트 기반 네비게이션)
  const [bottomSheetOpen, setBottomSheetOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState("agenda"); // "agenda" | "transcript" | "queue" | "chat"

  // 스크립트 자동 스크롤을 위한 ref
  const sheetContentRef = useRef(null);
  const autoScrollEnabledRef = useRef(true);

  // 스크롤 위치 확인 (맨 아래 근처인지)
  const updateAutoScrollState = useCallback(() => {
    if (activeSheet !== "transcript") return;
    const node = sheetContentRef.current;
    if (!node) return;
    const threshold = 50;
    const isAtBottom = node.scrollHeight - node.scrollTop - node.clientHeight <= threshold;
    autoScrollEnabledRef.current = isAtBottom;
  }, [activeSheet]);

  // 스크립트 변경 시 자동 스크롤
  useEffect(() => {
    if (!bottomSheetOpen || activeSheet !== "transcript") return;
    if (!autoScrollEnabledRef.current) return;
    const node = sheetContentRef.current;
    if (!node) return;

    requestAnimationFrame(() => {
      if (sheetContentRef.current) {
        sheetContentRef.current.scrollTop = sheetContentRef.current.scrollHeight;
      }
    });
  }, [transcriptItems, bottomSheetOpen, activeSheet]);

  // 바텀 시트 열릴 때 자동 스크롤 활성화
  useEffect(() => {
    if (bottomSheetOpen && activeSheet === "transcript") {
      autoScrollEnabledRef.current = true;
      // 약간의 딜레이 후 스크롤 (DOM 업데이트 대기)
      setTimeout(() => {
        if (sheetContentRef.current) {
          sheetContentRef.current.scrollTop = sheetContentRef.current.scrollHeight;
        }
      }, 100);
    }
  }, [bottomSheetOpen, activeSheet]);

  const handleSheetOpen = (sheetType) => {
    setActiveSheet(sheetType);
    setBottomSheetOpen(true);
  };

  const handleSheetClose = () => {
    setBottomSheetOpen(false);
  };

  // 바텀 시트 퀵 액세스 버튼들
  const sheetButtons = [
    { id: "agenda", icon: FileText, label: "안건", count: agendas?.length || 0 },
    { id: "transcript", icon: FileText, label: "스크립트", count: transcriptItems?.length || 0 },
    { id: "queue", icon: Users, label: "발언 대기", count: speakQueue?.length || 0 },
    { id: "chat", icon: MessageSquare, label: "채팅", count: chatMessages?.length || 0 },
  ];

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

      {/* 컴팩트 상단 정보 영역 */}
      <Box
        sx={{
          height: "60px",
          flexShrink: 0,
          px: 1,
        }}
      >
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
          compact // 모바일용 컴팩트 모드
        />
      </Box>

      {/* 비디오 영역 - 전체 화면 활용 */}
      <Box
        sx={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minHeight: 0,
          overflow: "hidden",
          "&::-webkit-scrollbar": { width: "6px" },
          "&::-webkit-scrollbar-track": { background: "transparent" },
          "&::-webkit-scrollbar-thumb": {
            background: "#374151",
            borderRadius: "3px",
          },
        }}
      >
        <VideoPanel
          participants={participants}
          isScreenSharing={isScreenSharing}
          screenSharerId={screenSharerId}
          mirrorEnabled={mirrorEnabled}
          isLoading={isVideoLoading}
        />
      </Box>

      {/* 퀵 액세스 바 (One UI: 하단 중심 인터랙션) */}
      <Box
        sx={{
          height: "48px",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          gap: 0.75,
          px: 1.5,
          overflowX: "auto",
          flexShrink: 0,
          bgcolor: alpha(theme.palette.background.paper, 0.95),
          borderTop: `1px solid ${theme.palette.divider}`,
          "&::-webkit-scrollbar": { height: "0px" },
        }}
      >
        {sheetButtons.map((btn) => (
          <Chip
            key={btn.id}
            icon={<btn.icon size={16} />}
            label={
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                <span>{btn.label}</span>
                {btn.count > 0 && (
                  <Box
                    component="span"
                    sx={{
                      bgcolor: theme.palette.primary.main,
                      color: "white",
                      borderRadius: "10px",
                      px: 0.75,
                      py: 0.1,
                      fontSize: "11px",
                      fontWeight: 600,
                      minWidth: "18px",
                      textAlign: "center",
                    }}
                  >
                    {btn.count}
                  </Box>
                )}
              </Box>
            }
            onClick={() => handleSheetOpen(btn.id)}
            sx={{
              height: "36px",
              flexShrink: 0,
              bgcolor: activeSheet === btn.id && bottomSheetOpen
                ? alpha(theme.palette.primary.main, 0.15)
                : theme.palette.background.card,
              border: `1px solid ${theme.palette.border.primary}`,
              "& .MuiChip-icon": {
                color: theme.palette.text.secondary,
              },
              "&:active": {
                transform: "scale(0.95)",
              },
            }}
          />
        ))}
      </Box>

      {/* Interaction Area - 하단 컨트롤 (One UI: 48dp 터치 타겟) */}
      <Box sx={{ height: "72px", flexShrink: 0 }}>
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
          compact // 모바일용 컴팩트 모드
        />
      </Box>

      {/* 바텀 시트 (One UI: 스와이프 제스처 지원) */}
      <SwipeableDrawer
        anchor="bottom"
        open={bottomSheetOpen}
        onClose={handleSheetClose}
        onOpen={() => {}}
        disableSwipeToOpen
        PaperProps={{
          sx: {
            height: "70vh",
            maxHeight: "70vh",
            borderTopLeftRadius: "16px",
            borderTopRightRadius: "16px",
            bgcolor: theme.palette.background.paper,
            display: "flex",
            flexDirection: "column",
          },
        }}
      >
        {/* 드래그 핸들 */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            pt: 1.5,
            pb: 1,
          }}
        >
          <Box
            sx={{
              width: "40px",
              height: "4px",
              bgcolor: theme.palette.divider,
              borderRadius: "2px",
            }}
          />
        </Box>

        {/* 시트 헤더 */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            px: 2,
            pb: 1,
            borderBottom: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              {activeSheet === "agenda" && "안건 목록"}
              {activeSheet === "transcript" && "실시간 스크립트"}
              {activeSheet === "queue" && "발언 대기열"}
              {activeSheet === "chat" && "채팅"}
            </Typography>
            {/* 스크립트 탭일 때 LIVE 표시 */}
            {activeSheet === "transcript" && (
              <Box
                sx={{
                  px: 1,
                  py: 0.25,
                  bgcolor: alpha(theme.palette.error.main, 0.1),
                  border: `1px solid ${alpha(theme.palette.error.main, 0.3)}`,
                  borderRadius: "8px",
                  display: "flex",
                  alignItems: "center",
                  gap: 0.5,
                }}
              >
                <Box
                  sx={{
                    width: 5,
                    height: 5,
                    borderRadius: "50%",
                    bgcolor: theme.palette.error.main,
                    animation: "pulse 2s ease-in-out infinite",
                    "@keyframes pulse": {
                      "0%, 100%": { opacity: 1 },
                      "50%": { opacity: 0.3 },
                    },
                  }}
                />
                <Typography
                  sx={{
                    fontSize: "10px",
                    fontWeight: 700,
                    color: theme.palette.error.main,
                  }}
                >
                  LIVE
                </Typography>
              </Box>
            )}
          </Box>
          <IconButton onClick={handleSheetClose} size="small">
            <ChevronUp size={20} style={{ transform: "rotate(180deg)" }} />
          </IconButton>
        </Box>

        {/* 시트 컨텐츠 */}
        <Box
          ref={sheetContentRef}
          onScroll={updateAutoScrollState}
          sx={{
            flex: 1,
            overflow: activeSheet === "chat" ? "hidden" : "auto",
            p: activeSheet === "chat" ? 0 : 2,
            display: "flex",
            flexDirection: "column",
            "&::-webkit-scrollbar": { width: "6px" },
            "&::-webkit-scrollbar-track": { background: "transparent" },
            "&::-webkit-scrollbar-thumb": {
              background: "#374151",
              borderRadius: "3px",
            },
          }}
        >
          {activeSheet === "agenda" && (
            <AgendaPanel
              agendas={agendas}
              isOpen={true}
              onToggle={() => {}}
              onAgendaAdd={onAgendaAdd}
              onAgendaEdit={onAgendaEdit}
              onAgendaCheck={onAgendaCheck}
              onAgendaRemove={onAgendaRemove}
              onAgendaReorder={onAgendaReorder}
              canManage={canManageAgenda}
              embedded // 바텀시트 내장 모드
            />
          )}
          {activeSheet === "transcript" && (
            <SidePanel
              activeTab="transcript"
              onTabChange={() => {}}
              isOpen={true}
              onToggle={() => {}}
              transcript={transcriptItems}
              speakQueue={speakQueue}
              participants={participants}
              embedded // 바텀시트 내장 모드
              hideTitle // 헤더에 타이틀이 이미 있음
            />
          )}
          {activeSheet === "queue" && (
            <SidePanel
              activeTab="queue"
              onTabChange={() => {}}
              isOpen={true}
              onToggle={() => {}}
              transcript={transcriptItems}
              speakQueue={speakQueue}
              participants={participants}
              embedded // 바텀시트 내장 모드
              hideTitle // 헤더에 타이틀이 이미 있음
            />
          )}
          {activeSheet === "chat" && (
            <SidePanel
              activeTab="chat"
              onTabChange={() => {}}
              isOpen={true}
              onToggle={() => {}}
              transcript={transcriptItems}
              speakQueue={speakQueue}
              participants={participants}
              chatMessages={chatMessages}
              onSendChat={onSendChat}
              embedded
              hideTitle
            />
          )}
        </Box>
      </SwipeableDrawer>
    </>
  );
};

export default MobileMeetingLayout;
