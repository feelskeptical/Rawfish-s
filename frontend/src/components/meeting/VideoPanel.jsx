import React, { useRef, useEffect } from "react";
import {
  Box,
  Stack,
  Typography,
  Chip,
} from "@mui/material";
import { useTheme, alpha } from "@mui/material/styles";
import { MonitorUp } from "lucide-react";
import ParticipantVideoCard from "./ParticipantVideoCard";
import livekitService from "../../services/livekitService";

const VideoPanel = ({
  participants,
  isScreenSharing = false,
  screenSharerId = null,
  mirrorEnabled = true,
}) => {
  const theme = useTheme();
  const screenVideoRef = useRef(null);

  // 화면 공유 중인 참가자
  const screenSharer = participants.find((p) => p.id === screenSharerId);
  // 나머지 참가자들
  const otherParticipants = participants.filter((p) => p.id !== screenSharerId);

  // 화면 공유 비디오 attach
  useEffect(() => {
    if (!screenVideoRef.current || !screenSharerId) return;

    const livekitParticipant = livekitService.getParticipantBySid(screenSharerId);
    if (!livekitParticipant) return;

    // Find screen share track
    if (livekitParticipant.videoTrackPublications) {
      livekitParticipant.videoTrackPublications.forEach(publication => {
        if (publication.source === 'screen_share' && publication.track) {
          // 이미 attached된 경우 skip
          if (screenVideoRef.current.srcObject) {
            const existingTracks = screenVideoRef.current.srcObject.getTracks();
            if (existingTracks.length > 0 && existingTracks[0].id === publication.track.mediaStreamTrack.id) {
              return;
            }
          }

          publication.track.attach(screenVideoRef.current);
          console.log('✅ Screen share video attached');
        }
      });
    }

    return () => {
      if (screenVideoRef.current && screenVideoRef.current.srcObject) {
        // track.stop()을 호출하지 않고 단순히 detach만 수행
        screenVideoRef.current.srcObject = null;
      }
    };
  }, [screenSharerId]);

  // 화면 공유 모드
  if (isScreenSharing && screenSharer) {
    return (
      <Box
        sx={{
          flex: 1,
          bgcolor: theme.palette.background.default,
          display: "flex",
          gap: 2,
          p: 2,
          overflow: "hidden",
          minWidth: 0,
        }}
      >
        {/* 화면 공유 메인 영역 */}
        <Box
          sx={{
            flex: 1,
            bgcolor: "#000000",
            borderRadius: "16px",
            overflow: "hidden",
            border: `2px solid ${theme.palette.primary.main}`,
            boxShadow: `0 0 32px ${alpha(theme.palette.primary.main, 0.3)}`,
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {/* 실제 화면 공유 비디오 */}
          <video
            ref={screenVideoRef}
            autoPlay
            playsInline
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
            }}
          />

          {/* 공유자 정보 */}
          <Box
            sx={{
              position: "absolute",
              top: 16,
              left: 16,
            }}
          >
            <Chip
              icon={<MonitorUp size={16} />}
              label={`${screenSharer.name} - 화면 공유 중`}
              sx={{
                bgcolor: alpha(theme.palette.primary.main, 0.95),
                color: "white",
                fontWeight: 600,
                fontSize: "14px",
                height: "36px",
                px: 1,
                backdropFilter: "blur(8px)",
              }}
            />
          </Box>
        </Box>

        {/* 참가자 썸네일 사이드바 */}
        <Box
          sx={{
            width: "240px",
            display: "flex",
            flexDirection: "column",
            gap: 1.5,
            overflow: "auto",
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
          {participants.map((participant) => (
            <ParticipantVideoCard
              key={participant.id}
              participant={participant}
              compact
              mirrorEnabled={mirrorEnabled}
            />
          ))}
        </Box>
      </Box>
    );
  }

  // 일반 그리드 모드
  // 참가자 수에 따라 그리드 열 개수 결정
  const getGridColumns = () => {
    if (participants.length === 1) return 1;
    if (participants.length === 2) return 2;
    if (participants.length <= 4) return 2;
    if (participants.length <= 9) return 3;
    return 4;
  };

  const gridColumns = getGridColumns();

  return (
    <Box
      sx={{
        flex: 1,
        bgcolor: theme.palette.background.default,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        minWidth: 0,
      }}
    >
      <Box
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: 2,
          overflow: "auto",
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: `repeat(${gridColumns}, 1fr)`,
            gridAutoRows: "minmax(200px, auto)",
            gap: 2,
            width: participants.length === 1 ? "min(600px, 90%)" : "100%",
            maxWidth: participants.length === 1 ? "600px" : "none",
          }}
        >
          {participants.map((participant) => (
            <ParticipantVideoCard
              key={participant.id}
              participant={participant}
              mirrorEnabled={mirrorEnabled}
            />
          ))}
        </Box>
      </Box>
    </Box>
  );
};

export default VideoPanel;
