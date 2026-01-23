import { useState, useEffect, useRef } from 'react';

export const useMediaSetup = () => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);

  const [stream, setStream] = useState(null);
  const [videoEnabled, setVideoEnabled] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [devices, setDevices] = useState({ video: [], audio: [] });
  const [selectedDevices, setSelectedDevices] = useState({ video: '', audio: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);

  useEffect(() => {
    initializeMedia();
    return () => {
      cleanup();
    };
  }, []);

  useEffect(() => {
    if (stream && videoRef.current && videoEnabled) {
      videoRef.current.srcObject = stream;
    }
  }, [stream, videoEnabled]);

  const cleanup = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
    }
  };

  const initializeMedia = async () => {
    try {
      const deviceList = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = deviceList.filter(device => device.kind === 'videoinput');
      const audioDevices = deviceList.filter(device => device.kind === 'audioinput');

      setDevices({
        video: videoDevices,
        audio: audioDevices,
      });

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      setStream(mediaStream);
      streamRef.current = mediaStream;

      const videoTrack = mediaStream.getVideoTracks()[0];
      const audioTrack = mediaStream.getAudioTracks()[0];
      setSelectedDevices({
        video: videoTrack.getSettings().deviceId,
        audio: audioTrack.getSettings().deviceId,
      });

      setupAudioMonitoring(mediaStream);

      setLoading(false);
    } catch (err) {
      console.error('Media initialization error:', err);
      setError('카메라 또는 마이크에 접근할 수 없습니다. 권한을 확인해주세요.');
      setLoading(false);
    }
  };

  const setupAudioMonitoring = (mediaStream) => {
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close();
    }

    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    audioContextRef.current = audioContext;

    const analyser = audioContext.createAnalyser();
    const microphone = audioContext.createMediaStreamSource(mediaStream);
    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    microphone.connect(analyser);
    analyser.fftSize = 256;

    const detectAudio = () => {
      if (audioContext.state === 'closed') return;

      analyser.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
      setAudioLevel(Math.min(average / 128 * 100, 100));
      requestAnimationFrame(detectAudio);
    };

    detectAudio();
  };

  const refreshMediaStream = async (targetVideoEnabled, targetAudioEnabled) => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      const constraints = {
        video: targetVideoEnabled
          ? (selectedDevices.video ? { deviceId: { exact: selectedDevices.video } } : true)
          : false,
        audio: targetAudioEnabled
          ? (selectedDevices.audio ? { deviceId: { exact: selectedDevices.audio } } : true)
          : false,
      };

      if (!targetVideoEnabled && !targetAudioEnabled) {
        setStream(null);
        streamRef.current = null;
        return;
      }

      const newStream = await navigator.mediaDevices.getUserMedia(constraints);

      setStream(newStream);
      streamRef.current = newStream;

      if (targetAudioEnabled) {
        setupAudioMonitoring(newStream);
      }

    } catch (err) {
      console.error('Error refreshing media stream:', err);
      setError('장치 상태를 변경하는 중 오류가 발생했습니다.');
    }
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

  const handleDeviceChange = async (type, deviceId) => {
    try {
      const newSelectedDevices = { ...selectedDevices, [type]: deviceId };
      setSelectedDevices(newSelectedDevices);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      const constraints = {
        video: videoEnabled
          ? (type === 'video' ? { deviceId: { exact: deviceId } } : (newSelectedDevices.video ? { deviceId: { exact: newSelectedDevices.video } } : true))
          : false,
        audio: audioEnabled
          ? (type === 'audio' ? { deviceId: { exact: deviceId } } : (newSelectedDevices.audio ? { deviceId: { exact: newSelectedDevices.audio } } : true))
          : false,
      };

      if (!videoEnabled && !audioEnabled) {
        return;
      }

      const newStream = await navigator.mediaDevices.getUserMedia(constraints);
      setStream(newStream);
      streamRef.current = newStream;

      if (audioEnabled) {
        setupAudioMonitoring(newStream);
      }
    } catch (err) {
      console.error('Device change error:', err);
      setError('장치 변경에 실패했습니다.');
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
    toggleVideo,
    toggleAudio,
    handleDeviceChange,
    cleanup,
  };
};
