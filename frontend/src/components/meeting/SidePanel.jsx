import React, { useCallback, useEffect, useRef, useState } from "react";
import { List, useDynamicRowHeight } from "react-window";
import {
  Box,
  Stack,
  Typography,
  Avatar,
  IconButton,
  Tooltip,
  Tabs,
  Tab,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import {
  FileText,
  Users as UsersIcon,
  Hand,
  MessageSquare,
  Send,
  PanelRightClose,
  PanelRightOpen,
  Mic,
  MicOff,
  Video,
  VideoOff,
} from "lucide-react";

const SidePanel = ({
  activeTab,
  onTabChange,
  transcript,
  speakQueue,
  participants,
  chatMessages = [],
  onSendChat,
  isOpen,
  onToggle,
  embedded = false, // 바텀시트/모달 내장 모드 (외부 컨테이너 제거)
  hideTitle = false, // 내부 타이틀 숨김 (바텀시트에서 헤더가 이미 있을 때)
}) => {
  const theme = useTheme();
  const scrollRef = useRef(null);
  const autoScrollEnabledRef = useRef(true);

  // 읽지 않은 수 추적 (스크립트 / 채팅)
  const lastSeenTranscriptRef = useRef(transcript.length);
  const lastSeenChatRef = useRef(chatMessages.length);
  const [unreadTranscript, setUnreadTranscript] = useState(0);
  const [unreadChat, setUnreadChat] = useState(0);

  // 현재 보고 있는 탭이면 읽음 처리
  useEffect(() => {
    if (activeTab === "transcript" && isOpen) {
      lastSeenTranscriptRef.current = transcript.length;
      setUnreadTranscript(0);
    } else {
      const newCount = transcript.length - lastSeenTranscriptRef.current;
      setUnreadTranscript(newCount > 0 ? newCount : 0);
    }
  }, [activeTab, isOpen, transcript.length]);

  useEffect(() => {
    if (activeTab === "chat" && isOpen) {
      lastSeenChatRef.current = chatMessages.length;
      setUnreadChat(0);
    } else {
      const newCount = chatMessages.length - lastSeenChatRef.current;
      setUnreadChat(newCount > 0 ? newCount : 0);
    }
  }, [activeTab, isOpen, chatMessages.length]);

  const updateAutoScrollState = useCallback(() => {
    if (activeTab !== "transcript") return;
    const node = scrollRef.current;
    if (!node) return;
    const threshold = 8;
    const isAtBottom =
      node.scrollHeight - node.scrollTop - node.clientHeight <= threshold;
    autoScrollEnabledRef.current = isAtBottom;
  }, [activeTab]);

  useEffect(() => {
    if (!isOpen || activeTab !== "transcript") return;
    if (!autoScrollEnabledRef.current) return;
    const node = scrollRef.current;
    if (!node) return;
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    });
  }, [transcript, activeTab, isOpen]);

  useEffect(() => {
    if (!isOpen || activeTab !== "transcript") return;
    updateAutoScrollState();
  }, [activeTab, isOpen, updateAutoScrollState]);

  // MUI Tabs 마우스 드래그 스크롤
  const tabsRef = useRef(null);
  const tabDragRef = useRef({ isDown: false, startX: 0, scrollLeft: 0, didDrag: false });

  useEffect(() => {
    if (!isOpen) return;
    const tabsEl = tabsRef.current;
    if (!tabsEl) return;
    const scroller = tabsEl.querySelector(".MuiTabs-scroller");
    if (!scroller) return;

    const onMouseDown = (e) => {
      tabDragRef.current = {
        isDown: true,
        startX: e.pageX,
        scrollLeft: scroller.scrollLeft,
        didDrag: false,
      };
    };
    const onMouseUp = () => {
      tabDragRef.current.isDown = false;
    };
    const onMouseLeave = () => {
      tabDragRef.current.isDown = false;
    };
    const onMouseMove = (e) => {
      if (!tabDragRef.current.isDown) return;
      e.preventDefault();
      const walk = e.pageX - tabDragRef.current.startX;
      if (Math.abs(walk) > 5) {
        tabDragRef.current.didDrag = true;
      }
      scroller.scrollLeft = tabDragRef.current.scrollLeft - walk;
    };

    scroller.addEventListener("mousedown", onMouseDown);
    scroller.addEventListener("mouseup", onMouseUp);
    scroller.addEventListener("mouseleave", onMouseLeave);
    scroller.addEventListener("mousemove", onMouseMove);

    return () => {
      scroller.removeEventListener("mousedown", onMouseDown);
      scroller.removeEventListener("mouseup", onMouseUp);
      scroller.removeEventListener("mouseleave", onMouseLeave);
      scroller.removeEventListener("mousemove", onMouseMove);
    };
  }, [isOpen]);

  const handleTabChange = useCallback((_, newValue) => {
    if (tabDragRef.current.didDrag) {
      tabDragRef.current.didDrag = false;
      return;
    }
    onTabChange(newValue);
  }, [onTabChange]);

  // 내장 모드 (바텀시트/모달용) - 탭 컨텐츠만 직접 표시 (스크롤은 외부 컨테이너가 담당)
  if (embedded) {
    return (
      <>
        {activeTab === "transcript" && (
          <TranscriptTab transcript={transcript} hideTitle={hideTitle} embedded />
        )}
        {activeTab === "queue" && (
          <QueueTab speakQueue={speakQueue} hideTitle={hideTitle} />
        )}
        {activeTab === "participants" && (
          <ParticipantsTab participants={participants} hideTitle={hideTitle} />
        )}
        {activeTab === "chat" && (
          <ChatTab chatMessages={chatMessages} onSendChat={onSendChat} hideTitle={hideTitle} embedded />
        )}
      </>
    );
  }

  if (!isOpen) {
    return (
      <Box
        sx={{
          width: "64px",
          bgcolor: theme.palette.background.elevated,
          borderLeft: `1px solid ${theme.palette.border.primary}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          py: 2,
          transition: "width 0.3s ease",
        }}
      >
        <Stack
          onClick={onToggle}
          sx={{
            cursor: "pointer",
            alignItems: "center",
            mb: 3,
            p: 1,
            borderRadius: "12px",
            transition: "all 0.2s",
            "&:hover": {
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              "& .icon": { color: theme.palette.primary.main },
              "& .text": { color: theme.palette.primary.main },
            },
          }}
        >
          <PanelRightOpen
            size={22}
            className="icon"
            style={{
              color: theme.palette.text.disabled,
              transition: "color 0.2s",
            }}
          />
          <Typography
            className="text"
            sx={{
              fontSize: "10px",
              fontWeight: 600,
              color: theme.palette.text.hint,
              mt: 0.5,
              letterSpacing: "0.5px",
              transition: "color 0.2s",
            }}
          >
            열기
          </Typography>
        </Stack>

        <Stack spacing={2}>
          <TabIcon
            icon={<FileText size={22} />}
            label="스크립트"
            isActive={activeTab === "transcript"}
            onClick={() => {
              onTabChange("transcript");
              onToggle();
            }}
            badge={unreadTranscript > 0 ? unreadTranscript : null}
            theme={theme}
          />
          <TabIcon
            icon={<Hand size={22} />}
            label="대기열"
            isActive={activeTab === "queue"}
            onClick={() => {
              onTabChange("queue");
              onToggle();
            }}
            badge={speakQueue.length > 0 ? speakQueue.length : null}
            theme={theme}
          />
          <TabIcon
            icon={<UsersIcon size={22} />}
            label="참가자"
            isActive={activeTab === "participants"}
            onClick={() => {
              onTabChange("participants");
              onToggle();
            }}
            badge={participants.length}
            theme={theme}
          />
          <TabIcon
            icon={<MessageSquare size={22} />}
            label="채팅"
            isActive={activeTab === "chat"}
            onClick={() => {
              onTabChange("chat");
              onToggle();
            }}
            badge={unreadChat > 0 ? unreadChat : null}
            theme={theme}
          />
        </Stack>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: "340px",
        flexShrink: 0,
        bgcolor: theme.palette.background.elevated,
        borderLeft: `1px solid ${theme.palette.border.primary}`,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        transition: "width 0.3s ease",
      }}
    >
      {/* 탭 헤더 */}
      <Box
        sx={{
          bgcolor: theme.palette.background.default,
          borderBottom: `1px solid ${theme.palette.border.primary}`,
          height: "52px",
          display: "flex",
          alignItems: "center",
          overflow: "hidden",
        }}
      >
        <Tabs
          ref={tabsRef}
          value={activeTab}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons={false}
          sx={{
            flex: 1,
            minHeight: 42,
            "& .MuiTabs-scroller": {
              cursor: "grab",
              userSelect: "none",
              "&:active": { cursor: "grabbing" },
              "&::-webkit-scrollbar": { display: "none" },
              scrollbarWidth: "none",
            },
            "& .MuiTabs-indicator": {
              bgcolor: theme.palette.primary.main,
              height: 2,
            },
            "& .MuiTab-root": {
              minHeight: 42,
              minWidth: 0,
              px: 1.5,
              py: 0,
              fontSize: "13px",
              fontWeight: 500,
              color: theme.palette.text.hint,
              textTransform: "none",
              "&.Mui-selected": {
                color: theme.palette.primary.main,
                fontWeight: 600,
              },
              "& .MuiTab-iconWrapper": {
                mr: 0.5,
              },
            },
          }}
        >
          <Tab
            value="transcript"
            icon={<FileText size={16} />}
            iconPosition="start"
            label="스크립트"
          />
          <Tab
            value="queue"
            icon={<Hand size={16} />}
            iconPosition="start"
            label="대기열"
          />
          <Tab
            value="participants"
            icon={<UsersIcon size={16} />}
            iconPosition="start"
            label="참가자"
          />
          <Tab
            value="chat"
            icon={<MessageSquare size={16} />}
            iconPosition="start"
            label="채팅"
          />
        </Tabs>

        {/* 접기 버튼 */}
        <Tooltip title="패널 접기">
          <IconButton
            size="small"
            onClick={onToggle}
            sx={{
              flexShrink: 0,
              mx: 0.5,
              color: theme.palette.text.hint,
              "&:hover": {
                color: "white",
                bgcolor: "rgba(255,255,255,0.05)",
              },
            }}
          >
            <PanelRightClose size={18} />
          </IconButton>
        </Tooltip>
      </Box>

      <Box
        ref={scrollRef}
        onScroll={activeTab !== "transcript" ? updateAutoScrollState : undefined}
        sx={{
          flex: 1,
          overflow: activeTab === "transcript" || activeTab === "chat" ? "hidden" : "auto",
          "&::-webkit-scrollbar": {
            width: "6px",
          },
          "&::-webkit-scrollbar-track": {
            background: "transparent",
          },
          "&::-webkit-scrollbar-thumb": {
            background: "#374151",
            borderRadius: "3px",
          },
        }}
      >
        {activeTab === "transcript" && (
          <TranscriptTab transcript={transcript} />
        )}
        {activeTab === "queue" && <QueueTab speakQueue={speakQueue} />}
        {activeTab === "participants" && (
          <ParticipantsTab participants={participants} />
        )}
        {activeTab === "chat" && (
          <ChatTab chatMessages={chatMessages} onSendChat={onSendChat} />
        )}
      </Box>
    </Box>
  );
};

const TabIcon = ({ icon, label, isActive, onClick, badge, theme }) => (
  <Tooltip title={label} placement="left">
    <Box
      onClick={onClick}
      sx={{
        width: 44,
        height: 44,
        borderRadius: "12px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: isActive ? theme.palette.primary.main : theme.palette.text.hint,
        bgcolor: isActive
          ? alpha(theme.palette.primary.main, 0.1)
          : "transparent",
        cursor: "pointer",
        position: "relative",
        "&:hover": {
          bgcolor: "rgba(255,255,255,0.05)",
          color: isActive
            ? theme.palette.primary.main
            : theme.palette.text.disabled,
        },
      }}
    >
      {icon}
      {badge > 0 && (
        <Box
          sx={{
            position: "absolute",
            top: -4,
            right: -4,
            minWidth: 18,
            height: 18,
            borderRadius: "9px",
            bgcolor: theme.palette.error.main,
            color: "white",
            fontSize: "10px",
            fontWeight: 700,
            lineHeight: "18px",
            textAlign: "center",
            px: 0.4,
            boxSizing: "border-box",
          }}
        >
          {badge > 99 ? "99+" : badge}
        </Box>
      )}
    </Box>
  </Tooltip>
);

// 가상화 리스트의 개별 행 렌더러 (react-window v2 rowComponent)
const TranscriptRow = React.memo(({ index, style, items, theme, ariaAttributes }) => {
  const item = items[index];
  if (!item) return null;

  return (
    <div style={{ ...style, padding: "0 16px 16px" }} {...ariaAttributes}>
      <Box
        sx={{
          p: 1.5,
          bgcolor: item.isPartial
            ? alpha(theme.palette.primary.main, 0.05)
            : "rgba(30, 41, 59, 0.3)",
          borderLeft: item.isPartial
            ? `3px solid ${theme.palette.primary.main}`
            : "none",
          borderRadius: "8px",
        }}
      >
        <Stack direction="row" justifyContent="space-between" mb={0.75}>
          <Typography
            sx={{
              fontSize: "13px",
              fontWeight: 600,
              color: theme.palette.primary.main,
            }}
          >
            {item.speaker}
          </Typography>
          <Typography
            sx={{ fontSize: "11px", color: theme.palette.text.hint }}
          >
            {item.timestamp}
          </Typography>
        </Stack>
        <Typography
          sx={{
            fontSize: "13px",
            lineHeight: 1.6,
            color: item.isPartial ? theme.palette.text.disabled : "#e5e7eb",
            fontStyle: item.isPartial ? "italic" : "normal",
          }}
        >
          {item.text}
        </Typography>
      </Box>
    </div>
  );
});

// 비가상화 개별 항목 (embedded 모드용)
const TranscriptItemSimple = React.memo(({ item, theme }) => (
  <Box
    sx={{
      p: 1.5,
      bgcolor: item.isPartial
        ? alpha(theme.palette.primary.main, 0.05)
        : "rgba(30, 41, 59, 0.3)",
      borderLeft: item.isPartial
        ? `3px solid ${theme.palette.primary.main}`
        : "none",
      borderRadius: "8px",
    }}
  >
    <Stack direction="row" justifyContent="space-between" mb={0.75}>
      <Typography
        sx={{
          fontSize: "13px",
          fontWeight: 600,
          color: theme.palette.primary.main,
        }}
      >
        {item.speaker}
      </Typography>
      <Typography
        sx={{ fontSize: "11px", color: theme.palette.text.hint }}
      >
        {item.timestamp}
      </Typography>
    </Stack>
    <Typography
      sx={{
        fontSize: "13px",
        lineHeight: 1.6,
        color: item.isPartial ? theme.palette.text.disabled : "#e5e7eb",
        fontStyle: item.isPartial ? "italic" : "normal",
      }}
    >
      {item.text}
    </Typography>
  </Box>
));

// 타이틀 헤더 (LIVE 뱃지 포함)
const TranscriptHeader = React.memo(({ theme }) => (
  <Stack
    direction="row"
    justifyContent="space-between"
    alignItems="center"
    sx={{ px: 2, pt: 2, pb: 1 }}
  >
    <Typography
      sx={{ fontSize: "15px", fontWeight: 600, color: "white" }}
    >
      실시간 스크립트
    </Typography>
    <Box
      sx={{
        px: 1.5,
        py: 0.5,
        bgcolor: alpha(theme.palette.error.main, 0.1),
        border: `1px solid ${alpha(theme.palette.error.main, 0.3)}`,
        borderRadius: "12px",
        display: "flex",
        alignItems: "center",
        gap: 0.75,
      }}
    >
      <Box
        sx={{
          width: 6,
          height: 6,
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
          fontSize: "11px",
          fontWeight: 700,
          color: theme.palette.error.main,
        }}
      >
        LIVE
      </Typography>
    </Box>
  </Stack>
));

const TranscriptTab = React.memo(({ transcript, hideTitle = false, embedded = false }) => {
  const theme = useTheme();
  const listRef = useRef(null);
  const autoScrollRef = useRef(true);
  const prevLengthRef = useRef(0);

  // 동적 행 높이 측정 (ResizeObserver로 실제 DOM 높이 자동 감지)
  const rowHeight = useDynamicRowHeight({
    defaultRowHeight: 90,
    key: `transcript-${transcript.length}`,
  });

  // 새 아이템 추가 시 자동 스크롤
  useEffect(() => {
    if (
      transcript.length > prevLengthRef.current &&
      autoScrollRef.current &&
      listRef.current
    ) {
      requestAnimationFrame(() => {
        listRef.current?.scrollToRow({
          align: "end",
          index: transcript.length - 1,
        });
      });
    }
    prevLengthRef.current = transcript.length;
  }, [transcript.length]);

  // 마지막 아이템 가시성으로 자동 스크롤 토글
  const handleRowsRendered = useCallback(
    (visible) => {
      autoScrollRef.current = visible.stopIndex >= transcript.length - 2;
    },
    [transcript.length],
  );

  // 임베디드 모드: 가상화 없이 React.memo만 적용
  if (embedded) {
    return (
      <Box sx={{ p: 2 }}>
        {!hideTitle && <TranscriptHeader theme={theme} />}
        <Stack spacing={2}>
          {transcript.map((item, index) => (
            <TranscriptItemSimple
              key={item.id || index}
              item={item}
              theme={theme}
            />
          ))}
        </Stack>
      </Box>
    );
  }

  // 가상화 모드
  return (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {!hideTitle && <TranscriptHeader theme={theme} />}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          "& > [role='list']": {
            "&::-webkit-scrollbar": { width: "6px" },
            "&::-webkit-scrollbar-track": { background: "transparent" },
            "&::-webkit-scrollbar-thumb": {
              background: "#374151",
              borderRadius: "3px",
            },
          },
        }}
      >
        {transcript.length > 0 && (
          <List
            listRef={listRef}
            rowCount={transcript.length}
            rowHeight={rowHeight}
            rowComponent={TranscriptRow}
            rowProps={{ items: transcript, theme }}
            onRowsRendered={handleRowsRendered}
            overscanCount={5}
          />
        )}
      </Box>
    </Box>
  );
});

const QueueTab = ({ speakQueue, hideTitle = false }) => {
  const theme = useTheme();
  return (
    <Box sx={{ p: 2 }}>
      {!hideTitle && (
        <Typography
          sx={{ fontSize: "15px", fontWeight: 600, color: "white", mb: 2 }}
        >
          발언 대기열
        </Typography>
      )}

      <Box
        sx={{
          p: 2,
          mb: 2.5,
          bgcolor: alpha(theme.palette.primary.main, 0.05),
          border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
          borderRadius: "12px",
        }}
      >
        <Typography
          sx={{
            fontSize: "13px",
            color: theme.palette.text.disabled,
            lineHeight: 1.6,
          }}
        >
          발언을 요청하려면 하단의{" "}
          <strong style={{ color: theme.palette.primary.main }}>
            발언 요청
          </strong>{" "}
          버튼을 클릭하세요.
        </Typography>
      </Box>

      {speakQueue.length === 0 ? (
        <Stack alignItems="center" spacing={2} py={6}>
          <UsersIcon size={48} color={theme.palette.text.hint} />
          <Typography
            sx={{
              fontSize: "14px",
              color: theme.palette.text.hint,
              textAlign: "center",
            }}
          >
            대기 중인 발언이 없습니다
          </Typography>
        </Stack>
      ) : (
        <Stack spacing={1.5}>
          {speakQueue.map((person, index) => {
            const displayOrder = person.order ?? index + 1;
            return (
              <Box
                key={person.id}
                sx={{
                  p: 2,
                  bgcolor: "rgba(30, 41, 59, 0.3)",
                  border: "1px solid rgba(51, 65, 85, 0.3)",
                  borderRadius: "12px",
                }}
              >
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <Avatar
                    sx={{
                      width: 32,
                      height: 32,
                      bgcolor: alpha(theme.palette.primary.main, 0.2),
                      color: theme.palette.primary.main,
                      fontSize: "14px",
                      fontWeight: 700,
                    }}
                  >
                    {displayOrder}
                  </Avatar>
                  <Stack flex={1} spacing={0.5}>
                    <Typography
                      sx={{
                        fontSize: "14px",
                        fontWeight: 600,
                        color: "#e5e7eb",
                      }}
                    >
                      {person.name}
                    </Typography>
                    <Typography
                      sx={{ fontSize: "12px", color: theme.palette.text.hint }}
                    >
                      요청 시간: {person.waitTime}
                    </Typography>
                  </Stack>
                </Stack>
              </Box>
            );
          })}
        </Stack>
      )}
    </Box>
  );
};

const ParticipantsTab = ({ participants, hideTitle = false }) => {
  const theme = useTheme();
  return (
    <Box sx={{ p: 2 }}>
      {!hideTitle && (
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          mb={2}
        >
          <Typography
            sx={{ fontSize: "15px", fontWeight: 600, color: "white" }}
          >
            참가자 목록 ({participants.length})
          </Typography>
        </Stack>
      )}

      <Stack spacing={1}>
        {participants.map((participant) => (
          <Box
            key={participant.id}
            sx={{
              p: 1.5,
              bgcolor: "rgba(30, 41, 59, 0.3)",
              borderRadius: "10px",
              border: participant.isSpeaking
                ? `1px solid ${alpha(theme.palette.primary.main, 0.5)}`
                : "1px solid transparent",
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1.5}>
              <Avatar
                sx={{
                  width: 36,
                  height: 36,
                  bgcolor: participant.isCameraOn
                    ? "transparent"
                    : theme.palette.border.primary,
                  border: "1px solid #374151",
                  background: participant.isCameraOn
                    ? `linear-gradient(135deg, ${theme.palette.primary.main} 0%, #0d9488 100%)`
                    : undefined,
                  fontSize: "14px",
                  fontWeight: 600,
                }}
              >
                {participant.name[0]}
              </Avatar>
              <Stack flex={1} spacing={0}>
                <Typography
                  sx={{ fontSize: "14px", fontWeight: 500, color: "#e5e7eb" }}
                >
                  {participant.name}
                </Typography>
              </Stack>

              <Stack direction="row" spacing={0.5}>
                <Box
                  sx={{
                    p: 0.5,
                    borderRadius: "4px",
                    color: participant.isMicOn
                      ? theme.palette.success.main
                      : theme.palette.error.main,
                    bgcolor: participant.isMicOn
                      ? alpha(theme.palette.success.main, 0.1)
                      : alpha(theme.palette.error.main, 0.1),
                  }}
                >
                  {participant.isMicOn ? (
                    <Mic size={14} />
                  ) : (
                    <MicOff size={14} />
                  )}
                </Box>
                <Box
                  sx={{
                    p: 0.5,
                    borderRadius: "4px",
                    color: participant.isCameraOn
                      ? theme.palette.text.disabled
                      : theme.palette.error.main,
                    bgcolor: participant.isCameraOn
                      ? alpha(theme.palette.text.disabled, 0.1)
                      : alpha(theme.palette.error.main, 0.1),
                  }}
                >
                  {participant.isCameraOn ? (
                    <Video size={14} />
                  ) : (
                    <VideoOff size={14} />
                  )}
                </Box>
              </Stack>
            </Stack>
          </Box>
        ))}
      </Stack>
    </Box>
  );
};

const ChatTab = ({ chatMessages = [], onSendChat, hideTitle = false, embedded = false }) => {
  const theme = useTheme();
  const [inputValue, setInputValue] = useState("");
  const messagesEndRef = useRef(null);
  const containerRef = useRef(null);
  const autoScrollRef = useRef(true);

  const formatTime = useCallback((timestamp) => {
    const date = new Date(timestamp);
    return `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}`;
  }, []);

  // 자동 스크롤
  useEffect(() => {
    if (autoScrollRef.current && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [chatMessages.length]);

  const handleScroll = useCallback(() => {
    const node = containerRef.current;
    if (!node) return;
    const threshold = 50;
    autoScrollRef.current =
      node.scrollHeight - node.scrollTop - node.clientHeight <= threshold;
  }, []);

  const handleSend = useCallback(() => {
    const text = inputValue.trim();
    if (!text || !onSendChat) return;
    onSendChat(text);
    setInputValue("");
  }, [inputValue, onSendChat]);

  const handleKeyDown = useCallback(
    (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend],
  );

  return (
    <Box
      sx={{
        height: embedded ? "100%" : "100%",
        minHeight: embedded ? "300px" : undefined,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {!hideTitle && (
        <Typography
          sx={{ fontSize: "15px", fontWeight: 600, color: "white", p: 2, pb: 1 }}
        >
          채팅
        </Typography>
      )}

      {/* 메시지 목록 */}
      <Box
        ref={containerRef}
        onScroll={handleScroll}
        sx={{
          flex: 1,
          overflow: "auto",
          px: 2,
          py: 1,
          display: "flex",
          flexDirection: "column",
          gap: 1,
          "&::-webkit-scrollbar": { width: "6px" },
          "&::-webkit-scrollbar-track": { background: "transparent" },
          "&::-webkit-scrollbar-thumb": {
            background: "#374151",
            borderRadius: "3px",
          },
        }}
      >
        {/* 메시지가 적을 때 아래로 밀어주는 spacer */}
        <Box sx={{ flex: 1 }} />
        {chatMessages.length === 0 ? (
          <Stack alignItems="center" spacing={2} py={6} sx={{ flex: "none" }}>
            <MessageSquare size={48} color={theme.palette.text.hint} />
            <Typography
              sx={{
                fontSize: "14px",
                color: theme.palette.text.hint,
                textAlign: "center",
              }}
            >
              채팅 메시지가 없습니다
            </Typography>
          </Stack>
        ) : (
          chatMessages.map((msg) => (
            <Box
              key={msg.id}
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: msg.isLocal ? "flex-end" : "flex-start",
              }}
            >
              <Typography
                sx={{
                  fontSize: "11px",
                  fontWeight: 600,
                  color: msg.isLocal
                    ? theme.palette.primary.main
                    : theme.palette.text.disabled,
                  mb: 0.25,
                }}
              >
                {msg.sender}
              </Typography>
              <Box
                sx={{
                  maxWidth: "85%",
                  px: 1.5,
                  py: 1,
                  borderRadius: msg.isLocal
                    ? "12px 12px 4px 12px"
                    : "12px 12px 12px 4px",
                  bgcolor: msg.isLocal
                    ? alpha(theme.palette.primary.main, 0.2)
                    : "rgba(30, 41, 59, 0.5)",
                  border: `1px solid ${
                    msg.isLocal
                      ? alpha(theme.palette.primary.main, 0.3)
                      : "rgba(51, 65, 85, 0.3)"
                  }`,
                }}
              >
                <Typography
                  sx={{
                    fontSize: "13px",
                    lineHeight: 1.5,
                    color: "#e5e7eb",
                    wordBreak: "break-word",
                  }}
                >
                  {msg.message}
                </Typography>
              </Box>
              <Typography
                sx={{
                  fontSize: "10px",
                  color: theme.palette.text.hint,
                  mt: 0.25,
                }}
              >
                {formatTime(msg.timestamp)}
              </Typography>
            </Box>
          ))
        )}
        <div ref={messagesEndRef} />
      </Box>

      {/* 입력창 */}
      <Box
        sx={{
          p: 1.5,
          borderTop: `1px solid ${theme.palette.border?.primary || theme.palette.divider}`,
          display: "flex",
          gap: 1,
          alignItems: "flex-end",
        }}
      >
        <Box
          component="input"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="메시지 입력..."
          sx={{
            flex: 1,
            bgcolor: "rgba(30, 41, 59, 0.5)",
            border: `1px solid ${theme.palette.border?.primary || theme.palette.divider}`,
            borderRadius: "8px",
            px: 1.5,
            py: 1,
            color: "#e5e7eb",
            fontSize: "13px",
            outline: "none",
            "&:focus": {
              borderColor: theme.palette.primary.main,
            },
            "&::placeholder": {
              color: theme.palette.text.hint,
            },
          }}
        />
        <IconButton
          size="small"
          onClick={handleSend}
          disabled={!inputValue.trim()}
          sx={{
            color: inputValue.trim()
              ? theme.palette.primary.main
              : theme.palette.text.hint,
            bgcolor: inputValue.trim()
              ? alpha(theme.palette.primary.main, 0.1)
              : "transparent",
            "&:hover": {
              bgcolor: alpha(theme.palette.primary.main, 0.2),
            },
            width: 36,
            height: 36,
          }}
        >
          <Send size={18} />
        </IconButton>
      </Box>
    </Box>
  );
};

export default SidePanel;
