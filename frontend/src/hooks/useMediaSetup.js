import { useState, useEffect, useRef } from "react";

export const useMediaSetup = () => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);

  const [stream, setStream] = useState(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [devices, setDevices] = useState({ video: [], audio: [] });
  const [selectedDevices, setSelectedDevices] = useState({ video: "", audio: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const hasVideoDevices = devices.video.length > 0;
  const hasAudioDevices = devices.audio.length > 0;
  const hasVideoTracks = (stream?.getVideoTracks?.() || []).length > 0;
  const hasAudioTracks = (stream?.getAudioTracks?.() || []).length > 0;

  const hasVideoInput = hasVideoDevices || hasVideoTracks;
  const hasAudioInput = hasAudioDevices || hasAudioTracks;
  const hasAnyDevices = hasVideoInput || hasAudioInput;
  const canUseMedia = !permissionDenied && hasAnyDevices;

  useEffect(() => {
    void initializeMedia();
    return () => {
      cleanup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const attachVideoStream = () => {
    if (!stream || !videoRef.current || !videoEnabled) return;

    const videoEl = videoRef.current;
    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }

    const playPromise = videoEl.play?.();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        // Ignore autoplay errors; user interaction will resolve it.
      });
    }
  };

  useEffect(() => {
    // Re-attach when loading flips to false and the <video> element mounts.
    attachVideoStream();
  }, [stream, videoEnabled, loading]);

  useEffect(() => {
    const handleDeviceChange = () => {
      void enumerateAvailableDevices();
    };

    navigator.mediaDevices?.addEventListener?.("devicechange", handleDeviceChange);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", handleDeviceChange);
    };
  }, []);

  const cleanup = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close();
    }
  };

  const enumerateAvailableDevices = async () => {
    const deviceList = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = deviceList.filter((device) => device.kind === "videoinput");
    const audioDevices = deviceList.filter((device) => device.kind === "audioinput");

    setDevices({
      video: videoDevices,
      audio: audioDevices,
    });

    return { videoDevices, audioDevices };
  };

  const setupAudioMonitoring = (mediaStream) => {
    if (!mediaStream.getAudioTracks().length) {
      setAudioLevel(0);
      return;
    }

    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      audioContextRef.current.close();
    }

    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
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
      const level = Math.min(100, Math.round(average * 10));
      setAudioLevel(level);
      requestAnimationFrame(detectAudio);
    };

    detectAudio();
  };

  const initializeMedia = async () => {
    setLoading(true);
    setError("");
    setPermissionDenied(false);

    cleanup();
    setStream(null);

    let mediaStream = null;

    try {
      // Request permission first so device labels are populated.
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
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";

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

      // Permission may not be the issue; check device availability and retry with available inputs.
      let videoDevices = [];
      let audioDevices = [];
      try {
        const enumerated = await enumerateAvailableDevices();
        videoDevices = enumerated.videoDevices;
        audioDevices = enumerated.audioDevices;
      } catch (enumerateErr) {
        console.error("Device enumeration error:", enumerateErr);
      }

      const hasVideo = videoDevices.length > 0;
      const hasAudio = audioDevices.length > 0;

      if (!hasVideo && !hasAudio) {
        setVideoEnabled(false);
        setAudioEnabled(false);
        setError("사용 가능한 카메라나 마이크가 없습니다. 장치를 연결한 뒤 다시 시도해주세요.");
        setLoading(false);
        return;
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: hasVideo,
          audio: hasAudio ? {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          } : false,
        });
      } catch (fallbackErr) {
        const isFallbackPermissionError =
          fallbackErr?.name === "NotAllowedError" || fallbackErr?.name === "PermissionDeniedError";

        if (isFallbackPermissionError) {
          setPermissionDenied(true);
          setVideoEnabled(false);
          setAudioEnabled(false);
          setError(
            "카메라와 마이크 권한이 필요합니다. 브라우저 설정에서 권한을 허용한 뒤 다시 시도해주세요.",
          );
        } else {
          console.error("Media fallback error:", fallbackErr);
          setError("미디어 장치를 초기화하는 중 문제가 발생했습니다. 다시 시도해주세요.");
        }
        setLoading(false);
        return;
      }
    }

    try {
      setStream(mediaStream);
      streamRef.current = mediaStream;

      // Enumerate devices after permission to ensure labels are available.
      const { videoDevices, audioDevices } = await enumerateAvailableDevices();
      const hasVideo = videoDevices.length > 0 || mediaStream.getVideoTracks().length > 0;
      const hasAudio = audioDevices.length > 0 || mediaStream.getAudioTracks().length > 0;

      setVideoEnabled(hasVideo);
      setAudioEnabled(hasAudio);

      const videoTrack = mediaStream.getVideoTracks()[0];
      const audioTrack = mediaStream.getAudioTracks()[0];

      const videoDeviceId = hasVideo
        ? videoTrack?.getSettings?.().deviceId || videoDevices[0]?.deviceId || ""
        : "";
      const audioDeviceId = hasAudio
        ? audioTrack?.getSettings?.().deviceId || audioDevices[0]?.deviceId || ""
        : "";

      setSelectedDevices({
        video: videoDeviceId,
        audio: audioDeviceId,
      });

      if (hasAudio && audioTrack) {
        setupAudioMonitoring(mediaStream);
      } else {
        setAudioLevel(0);
      }

      if (!hasVideo && !hasAudio) {
        setError("사용 가능한 카메라나 마이크가 없습니다. 장치를 연결한 뒤 다시 시도해주세요.");
      }
    } catch (err) {
      console.error("Media initialization error:", err);
      setError("미디어 장치를 초기화하는 중 문제가 발생했습니다. 다시 시도해주세요.");
    } finally {
      setLoading(false);
    }
  };

  const refreshMediaStream = async (targetVideoEnabled, targetAudioEnabled) => {
    if (permissionDenied) {
      setError("카메라와 마이크 권한이 필요합니다. 다시 시도해주세요.");
      return;
    }

    const canUseVideo = hasVideoInput && targetVideoEnabled;
    const canUseAudio = hasAudioInput && targetAudioEnabled;

    if (targetVideoEnabled && !hasVideoInput) {
      setVideoEnabled(false);
      setError("사용 가능한 카메라가 없습니다.");
    }
    if (targetAudioEnabled && !hasAudioInput) {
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
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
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

  const toggleVideo = async () => {
    const nextVideoEnabled = !videoEnabled;
    setVideoEnabled(nextVideoEnabled);
    await refreshMediaStream(nextVideoEnabled, audioEnabled);
  };

  const toggleAudio = async () => {
    const nextAudioEnabled = !audioEnabled;
    setAudioEnabled(nextAudioEnabled);
    await refreshMediaStream(videoEnabled, nextAudioEnabled);
  };

  const handleDeviceChange = async (type, deviceId) => {
    if (permissionDenied) {
      setError("카메라와 마이크 권한이 필요합니다. 다시 시도해주세요.");
      return;
    }
    if (type === "video" && !hasVideoInput) {
      setError("사용 가능한 카메라가 없습니다.");
      return;
    }
    if (type === "audio" && !hasAudioInput) {
      setError("사용 가능한 마이크가 없습니다.");
      return;
    }

    try {
      const newSelectedDevices = { ...selectedDevices, [type]: deviceId };
      setSelectedDevices(newSelectedDevices);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      const canUseVideo = hasVideoInput && videoEnabled;
      const canUseAudio = hasAudioInput && audioEnabled;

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
        err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError";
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

  return {
    videoRef,
    stream,
    videoEnabled,
    audioEnabled,
    devices,
    selectedDevices,
    loading,
    error,
    audioLevel,
    permissionDenied,
    hasVideoDevices,
    hasAudioDevices,
    hasVideoTracks,
    hasAudioTracks,
    hasVideoInput,
    hasAudioInput,
    hasAnyDevices,
    canUseMedia,
    toggleVideo,
    toggleAudio,
    handleDeviceChange,
    initializeMedia,
    cleanup,
  };
};

