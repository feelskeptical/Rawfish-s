import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Box,
  Container,
  Typography,
  Card,
  CardContent,
  Button,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Stack,
  useTheme,
  IconButton,
  LinearProgress,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { motion } from "framer-motion";
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  ArrowRight,
  Settings,
  Check,
  AlertCircle,
} from "lucide-react";
import LoadingButton from "../components/common/LoadingButton";

const MediaSetupPage = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [devices, setDevices] = useState({ video: [], audio: [] });
  const [selectedDevices, setSelectedDevices] = useState({
    video: "",
    audio: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const hasVideoDevices = devices.video.length > 0;
  const hasAudioDevices = devices.audio.length > 0;
  const hasAnyDevices = hasVideoDevices || hasAudioDevices;
  const canJoinMeeting = !permissionDenied && hasAnyDevices;

  // Read meeting context passed via navigation state
  const {
    meetingCode,
    nickname,
    token,
    roomUrl,
    isHost,
    isFirstJoin,
    meetingId,
  } =
    location.state || {};

  console.log("🔍 MediaSetupPage received:", {
    meetingCode,
    meetingId,
    nickname,
    token,
    roomUrl,
    isHost,
    isFirstJoin,
  });

  useEffect(() => {
    initializeMedia();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (
        audioContextRef.current &&
        audioContextRef.current.state !== "closed"
      ) {
        audioContextRef.current.close();
      }
    };
  }, []);

  // Update video element when stream or videoEnabled changes
  useEffect(() => {
    if (stream && videoRef.current && videoEnabled) {
      videoRef.current.srcObject = stream;
    }
  }, [stream, videoEnabled]);

  const enumerateAvailableDevices = async () => {
    const deviceList = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = deviceList.filter(
      (device) => device.kind === "videoinput",
    );
    const audioDevices = deviceList.filter(
      (device) => device.kind === "audioinput",
    );

    setDevices({
      video: videoDevices,
      audio: audioDevices,
    });

    return { videoDevices, audioDevices };
  };

  const initializeMedia = async () => {
    setLoading(true);
    setError("");
    setPermissionDenied(false);

    // Stop any existing tracks and close audio context before re-initializing
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close();
    }

    let mediaStream = null;

    try {
      // LiveKit과 동일한 오디오 설정 사용 (autoGainControl로 볼륨 자동 증폭)
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      const isPermissionError =
        err?.name === "NotAllowedError" ||
        err?.name === "PermissionDeniedError";

      if (isPermissionError) {
        setPermissionDenied(true);
        setVideoEnabled(false);
        setAudioEnabled(false);
        setError(
          "카메라와 마이크 권한이 필요합니다. 브라우저 설정에서 권한을 허용한 뒤 다시 시도해주세요.",
        );
        setLoading(false);
        return;
      }

      // Permission may not be the issue; check device availability and retry with available inputs
      let videoDevices = [];
      let audioDevices = [];
      try {
        const enumerated = await enumerateAvailableDevices();
        videoDevices = enumerated.videoDevices;
        audioDevices = enumerated.audioDevices;
      } catch (enumerateErr) {
        console.error("Device enumeration error:", enumerateErr);
      }

      const hasVideoDevices = videoDevices.length > 0;
      const hasAudioDevices = audioDevices.length > 0;

      if (!hasVideoDevices && !hasAudioDevices) {
        setVideoEnabled(false);
        setAudioEnabled(false);
        setError("카메라 권한이 없습니다. 권한을 확인해주세요.");
        setLoading(false);
        return;
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: hasVideoDevices,
          audio: hasAudioDevices ? {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          } : false,
        });
      } catch (fallbackErr) {
        const isFallbackPermissionError =
          fallbackErr?.name === "NotAllowedError" ||
          fallbackErr?.name === "PermissionDeniedError";

        if (isFallbackPermissionError) {
          setPermissionDenied(true);
          setVideoEnabled(false);
          setAudioEnabled(false);
          setError(
            "카메라와 마이크 권한이 필요합니다. 브라우저 설정에서 권한을 허용한 뒤 다시 시도해주세요.",
          );
        } else {
          console.error("Media fallback error:", fallbackErr);
          setError(
            "미디어 장치를 초기화하는 중 문제가 발생했습니다. 다시 시도해주세요.",
          );
        }
        setLoading(false);
        return;
      }
    }

    try {
      setStream(mediaStream);
      streamRef.current = mediaStream;

      const { videoDevices, audioDevices } = await enumerateAvailableDevices();
      const hasVideoDevices = videoDevices.length > 0;
      const hasAudioDevices = audioDevices.length > 0;

      setVideoEnabled(hasVideoDevices);
      setAudioEnabled(hasAudioDevices);

      const videoTrack = mediaStream.getVideoTracks()[0];
      const audioTrack = mediaStream.getAudioTracks()[0];

      const videoDeviceId = hasVideoDevices
        ? videoTrack?.getSettings?.().deviceId ||
          videoDevices[0]?.deviceId ||
          ""
        : "";
      const audioDeviceId = hasAudioDevices
        ? audioTrack?.getSettings?.().deviceId ||
          audioDevices[0]?.deviceId ||
          ""
        : "";

      setSelectedDevices({
        video: videoDeviceId,
        audio: audioDeviceId,
      });

      if (!hasVideoDevices && !hasAudioDevices) {
        setError(
          "사용 가능한 카메라나 마이크가 없습니다. 장치를 연결한 뒤 다시 시도해주세요.",
        );
      }

      if (hasAudioDevices && audioTrack) {
        setupAudioMonitoring(mediaStream);
      } else {
        setAudioLevel(0);
      }
    } catch (err) {
      console.error("Media initialization error:", err);
      setError(
        "미디어 장치를 초기화하는 중 문제가 발생했습니다. 다시 시도해주세요.",
      );
    } finally {
      setLoading(false);
    }
  };

  const setupAudioMonitoring = (mediaStream) => {
    if (!mediaStream.getAudioTracks().length) {
      setAudioLevel(0);
      return;
    }

    // Close existing context if any
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close();
    }

    const audioContext = new (
      window.AudioContext || window.webkitAudioContext
    )();
    audioContextRef.current = audioContext;

    const analyser = audioContext.createAnalyser();
    const microphone = audioContext.createMediaStreamSource(mediaStream);
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    microphone.connect(analyser);
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;

    const detectAudio = () => {
      if (audioContext.state === "closed") return;

      analyser.getByteFrequencyData(dataArray);
      const sum = dataArray.reduce((a, b) => a + b, 0);
      const average = sum / dataArray.length;
      // MediaStream은 LiveKit보다 레벨이 낮아서 10배 증폭 적용
      setAudioLevel(Math.min(100, Math.round(average * 10)));
      requestAnimationFrame(detectAudio);
    };

    detectAudio();
  };

  const toggleVideo = async () => {
    const newVideoEnabled = !videoEnabled;
    setVideoEnabled(newVideoEnabled);
    await refreshMediaStream(newVideoEnabled, audioEnabled);
  };

  const toggleAudio = async () => {
    const newAudioEnabled = !audioEnabled;
    setAudioEnabled(newAudioEnabled);
    await refreshMediaStream(videoEnabled, newAudioEnabled);
  };

  const refreshMediaStream = async (targetVideoEnabled, targetAudioEnabled) => {
    if (permissionDenied) {
      setError("카메라와 마이크 권한이 필요합니다. 다시 시도해주세요.");
      return;
    }

    const canUseVideo = hasVideoDevices && targetVideoEnabled;
    const canUseAudio = hasAudioDevices && targetAudioEnabled;

    if (targetVideoEnabled && !hasVideoDevices) {
      setVideoEnabled(false);
      setError("사용 가능한 카메라가 없습니다.");
    }
    if (targetAudioEnabled && !hasAudioDevices) {
      setAudioEnabled(false);
      setError("사용 가능한 마이크가 없습니다.");
    }

    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      if (!canUseVideo && !canUseAudio) {
        setStream(null);
        streamRef.current = null;
        setAudioLevel(0);
        return;
      }

      const audioConstraints = canUseAudio
        ? {
            deviceId: selectedDevices.audio ? { exact: selectedDevices.audio } : undefined,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        : false;

      const constraints = {
        video: canUseVideo
          ? selectedDevices.video
            ? { deviceId: { exact: selectedDevices.video } }
            : true
          : false,
        audio: audioConstraints,
      };

      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(newStream);
      streamRef.current = newStream;

      if (canUseAudio) {
        setupAudioMonitoring(newStream);
      } else {
        setAudioLevel(0);
      }
    } catch (err) {
      console.error("Error refreshing media stream:", err);
      const isPermissionError =
        err?.name === "NotAllowedError" ||
        err?.name === "PermissionDeniedError";
      if (isPermissionError) {
        setPermissionDenied(true);
        setVideoEnabled(false);
        setAudioEnabled(false);
        setError(
          "카메라와 마이크 권한이 필요합니다. 브라우저 설정에서 권한을 허용한 뒤 다시 시도해주세요.",
        );
        return;
      }
      setError("장치 상태를 변경하는 중 문제가 발생했습니다.");
    }
  };

  const handleDeviceChange = async (type, deviceId) => {
    if (permissionDenied) {
      setError("카메라와 마이크 권한이 필요합니다. 다시 시도해주세요.");
      return;
    }
    if (type === "video" && !hasVideoDevices) {
      setError("사용 가능한 카메라가 없습니다.");
      return;
    }
    if (type === "audio" && !hasAudioDevices) {
      setError("사용 가능한 마이크가 없습니다.");
      return;
    }

    try {
      const newSelectedDevices = { ...selectedDevices, [type]: deviceId };
      setSelectedDevices(newSelectedDevices);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      const canUseVideo = hasVideoDevices && videoEnabled;
      const canUseAudio = hasAudioDevices && audioEnabled;

      if (!canUseVideo && !canUseAudio) {
        setAudioLevel(0);
        return;
      }

      const audioDeviceId = type === "audio" ? deviceId : newSelectedDevices.audio;
      const audioConstraints = canUseAudio
        ? {
            deviceId: audioDeviceId ? { exact: audioDeviceId } : undefined,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        : false;

      const constraints = {
        video: canUseVideo
          ? type === "video"
            ? { deviceId: { exact: deviceId } }
            : newSelectedDevices.video
              ? { deviceId: { exact: newSelectedDevices.video } }
              : true
          : false,
        audio: audioConstraints,
      };

      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(newStream);
      streamRef.current = newStream;

      if (canUseAudio) {
        setupAudioMonitoring(newStream);
      } else {
        setAudioLevel(0);
      }
    } catch (err) {
      console.error("Device change error:", err);
      const isPermissionError =
        err?.name === "NotAllowedError" ||
        err?.name === "PermissionDeniedError";
      if (isPermissionError) {
        setPermissionDenied(true);
        setVideoEnabled(false);
        setAudioEnabled(false);
        setError(
          "카메라와 마이크 권한이 필요합니다. 브라우저 설정에서 권한을 허용한 뒤 다시 시도해주세요.",
        );
        return;
      }
      setError("장치 변경에 실패했습니다.");
    }
  };

  const handleJoinMeeting = () => {
    if (!canJoinMeeting) {
      setError("미디어 권한 또는 장치 상태를 확인한 뒤 다시 시도해주세요.");
      return;
    }
    if (!meetingCode) {
      navigate("/join");
      return;
    }

    // Save media preferences
    localStorage.setItem(
      "mediaPreferences",
      JSON.stringify({
        videoEnabled,
        audioEnabled,
        devices: selectedDevices,
      }),
    );

    console.log("🔍 MediaSetupPage navigating with:", {
      nickname,
      videoEnabled,
      audioEnabled,
      token,
      roomUrl,
      isHost,
      isFirstJoin,
    });

    // Navigate to meeting room
    navigate(`/meeting/${meetingCode}`, {
      state: {
        nickname,
        videoEnabled,
        audioEnabled,
        token, // LiveKit token passed from the backend
        roomUrl,
        isHost,
        isFirstJoin,
        meetingId,
      },
    });
  };

  if (loading) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: theme.palette.background.default,
        }}
      >
        <Typography>미디어 장치를 설정하는 중...</Typography>
      </Box>
    );
  }

  if (permissionDenied) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: theme.palette.background.default,
          px: 2,
        }}
      >
        <Card
          sx={{
            maxWidth: 520,
            width: "100%",
            bgcolor: theme.palette.background.paper,
            borderRadius: 3,
            border: `1px solid ${theme.palette.border.primary}`,
          }}
        >
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Stack spacing={2.5}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <AlertCircle size={22} color={theme.palette.error.main} />
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  미디어 권한이 필요합니다
                </Typography>
              </Stack>

              <Typography sx={{ color: theme.palette.text.secondary }}>
                카메라와 마이크 권한이 거부되어 미디어 설정을 진행할 수
                없습니다. 브라우저 권한을 허용한 뒤 다시 시도해주세요.
              </Typography>

              <Stack direction="row" spacing={1.5}>
                <Button
                  variant="outlined"
                  fullWidth
                  onClick={() => navigate(-1)}
                >
                  뒤로
                </Button>
                <Button variant="contained" fullWidth onClick={initializeMedia}>
                  다시 시도
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    );
  }

  if (!hasAnyDevices) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: theme.palette.background.default,
          px: 2,
        }}
      >
        <Card
          sx={{
            maxWidth: 520,
            width: "100%",
            bgcolor: theme.palette.background.paper,
            borderRadius: 3,
            border: `1px solid ${theme.palette.border.primary}`,
          }}
        >
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Stack spacing={2.5}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <AlertCircle size={22} color={theme.palette.error.main} />
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  장치를 찾을 수 없습니다
                </Typography>
              </Stack>

              <Typography sx={{ color: theme.palette.text.secondary }}>
                사용 가능한 카메라나 마이크가 없습니다. 장치를 연결한 뒤 다시
                시도해주세요.
              </Typography>

              <Stack direction="row" spacing={1.5}>
                <Button
                  variant="outlined"
                  fullWidth
                  onClick={() => navigate(-1)}
                >
                  뒤로
                </Button>
                <Button variant="contained" fullWidth onClick={initializeMedia}>
                  다시 시도
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        minHeight: "100vh",
        bgcolor: theme.palette.background.default,
        py: { xs: 4, sm: 6, md: 8 },
      }}
    >
      <Container maxWidth="md">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          {/* Header */}
          <Box sx={{ textAlign: "center", mb: 4 }}>
            <Box
              sx={{
                width: 80,
                height: 80,
                borderRadius: 3,
                bgcolor: alpha(theme.palette.primary.main, 0.1),
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                mx: "auto",
                mb: 3,
              }}
            >
              <Settings size={40} color={theme.palette.primary.main} />
            </Box>
            <Typography
              variant="h3"
              sx={{
                mb: 2,
                fontWeight: 700,
                fontSize: { xs: "2rem", sm: "2.5rem" },
              }}
            >
              미디어 설정
            </Typography>
            <Typography
              variant="body1"
              sx={{
                color: theme.palette.text.secondary,
                fontSize: { xs: "0.875rem", sm: "1rem" },
              }}
            >
              회의에 참가하기 전에 카메라와 마이크를 확인해주세요.
            </Typography>
          </Box>

          {error && (
            <Box
              sx={{
                mb: 3,
                p: 2,
                borderRadius: 2,
                bgcolor: alpha(theme.palette.error.main, 0.1),
                border: `1px solid ${theme.palette.error.border}`,
                display: "flex",
                alignItems: "center",
                gap: 1,
              }}
            >
              <AlertCircle size={20} color={theme.palette.error.main} />
              <Typography
                sx={{ color: theme.palette.error.main, fontSize: "0.875rem" }}
              >
                {error}
              </Typography>
            </Box>
          )}

          <Stack spacing={3}>
            {/* Video Preview */}
            <Card
              sx={{
                bgcolor: theme.palette.background.card,
                borderRadius: 3,
                border: `1px solid ${theme.palette.border.primary}`,
              }}
            >
              <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
                <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>
                  <Video
                    size={20}
                    style={{ verticalAlign: "middle", marginRight: 8 }}
                  />
                  비디오 미리보기
                </Typography>

                <Box
                  sx={{
                    position: "relative",
                    aspectRatio: "16/9",
                    borderRadius: 2,
                    overflow: "hidden",
                    bgcolor: theme.palette.background.elevated,
                    mb: 3,
                  }}
                >
                  {videoEnabled ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        transform: "scaleX(-1)", // Mirror effect
                      }}
                    />
                  ) : (
                    <Box
                      sx={{
                        width: "100%",
                        height: "100%",
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 2,
                      }}
                    >
                      <VideoOff size={48} color={theme.palette.text.disabled} />
                      <Typography sx={{ color: theme.palette.text.secondary }}>
                        카메라가 꺼져 있습니다
                      </Typography>
                    </Box>
                  )}
                </Box>

                <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
                  <IconButton
                    disabled={!hasVideoDevices}
                    onClick={toggleVideo}
                    sx={{
                      bgcolor: videoEnabled
                        ? alpha(theme.palette.primary.main, 0.1)
                        : alpha(theme.palette.error.main, 0.1),
                      color: videoEnabled
                        ? theme.palette.primary.main
                        : theme.palette.error.main,
                      "&:hover": {
                        bgcolor: videoEnabled
                          ? alpha(theme.palette.primary.main, 0.2)
                          : alpha(theme.palette.error.main, 0.2),
                      },
                    }}
                  >
                    {videoEnabled ? (
                      <Video size={20} />
                    ) : (
                      <VideoOff size={20} />
                    )}
                  </IconButton>
                  <IconButton
                    disabled={!hasAudioDevices}
                    onClick={toggleAudio}
                    sx={{
                      bgcolor: audioEnabled
                        ? alpha(theme.palette.primary.main, 0.1)
                        : alpha(theme.palette.error.main, 0.1),
                      color: audioEnabled
                        ? theme.palette.primary.main
                        : theme.palette.error.main,
                      "&:hover": {
                        bgcolor: audioEnabled
                          ? alpha(theme.palette.primary.main, 0.2)
                          : alpha(theme.palette.error.main, 0.2),
                      },
                    }}
                  >
                    {audioEnabled ? <Mic size={20} /> : <MicOff size={20} />}
                  </IconButton>
                </Stack>

                {hasVideoDevices ? (
                  <FormControl
                    fullWidth
                    sx={{ mb: 2 }}
                    disabled={!hasVideoDevices}
                  >
                    <InputLabel>카메라 선택</InputLabel>
                    <Select
                      value={selectedDevices.video}
                      onChange={(e) =>
                        handleDeviceChange("video", e.target.value)
                      }
                      label="카메라 선택"
                    >
                      {devices.video.map((device) => (
                        <MenuItem key={device.deviceId} value={device.deviceId}>
                          {device.label ||
                            `카메라 ${device.deviceId.slice(0, 8)}`}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                ) : (
                  <Typography
                    variant="body2"
                    sx={{ mb: 2, color: theme.palette.text.secondary }}
                  >
                    사용 가능한 카메라가 없습니다.
                  </Typography>
                )}

                {hasAudioDevices ? (
                  <FormControl
                    fullWidth
                    sx={{ mb: 2 }}
                    disabled={!hasAudioDevices}
                  >
                    <InputLabel>마이크 선택</InputLabel>
                    <Select
                      value={selectedDevices.audio}
                      onChange={(e) =>
                        handleDeviceChange("audio", e.target.value)
                      }
                      label="마이크 선택"
                    >
                      {devices.audio.map((device) => (
                        <MenuItem key={device.deviceId} value={device.deviceId}>
                          {device.label ||
                            `마이크 ${device.deviceId.slice(0, 8)}`}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                ) : (
                  <Typography
                    variant="body2"
                    sx={{ mb: 2, color: theme.palette.text.secondary }}
                  >
                    사용 가능한 마이크가 없습니다.
                  </Typography>
                )}

                {/* Audio Level Indicator */}
                <Box>
                  <Typography
                    variant="body2"
                    sx={{ mb: 1, color: theme.palette.text.secondary }}
                  >
                    마이크 음량 테스트
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={audioLevel}
                    sx={{
                      height: 8,
                      borderRadius: 1,
                      bgcolor: alpha(theme.palette.success.main, 0.1),
                      "& .MuiLinearProgress-bar": {
                        bgcolor: theme.palette.success.main,
                      },
                    }}
                  />
                </Box>
              </CardContent>
            </Card>

            {/* Action Buttons */}
            <Stack direction="row" spacing={2}>
              <Button
                variant="outlined"
                fullWidth
                onClick={() => navigate(-1)}
                sx={{
                  py: 1.5,
                  borderColor: theme.palette.border.primary,
                  color: theme.palette.text.primary,
                }}
              >
                뒤로
              </Button>
              <LoadingButton
                variant="contained"
                fullWidth
                disabled={!canJoinMeeting}
                onClick={handleJoinMeeting}
                endIcon={<ArrowRight size={20} />}
                sx={{
                  py: 1.5,
                  bgcolor: theme.palette.primary.main,
                  "&:hover": {
                    bgcolor: theme.palette.primary.dark,
                  },
                }}
              >
                회의 참가
              </LoadingButton>
            </Stack>
          </Stack>
        </motion.div>
      </Container>
    </Box>
  );
};

export default MediaSetupPage;
