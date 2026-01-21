/* eslint-disable no-empty */
/* eslint-disable no-unused-vars */
const streams = new Set(); // MediaStream
const cleanups = new Set(); // () => void | Promise<void>

export const registerMediaStream = (stream) => {
  if (!stream) return;
  streams.add(stream);
  return () => streams.delete(stream);
};

export const registerCleanup = (fn) => {
  if (typeof fn !== "function") return;
  cleanups.add(fn);
  return () => cleanups.delete(fn);
};

const stopStreamTracks = (stream) => {
  try {
    stream.getTracks().forEach((t) => {
      try {
        t.enabled = false;
      } catch (_) {}
      try {
        t.stop();
      } catch (_) {}
    });
  } catch (_) {}
};

const cleanupDOMMedia = () => {
  document.querySelectorAll("video, audio").forEach((el) => {
    try {
      const s = el.srcObject;
      if (s) stopStreamTracks(s);
      el.pause?.();
      el.srcObject = null;
      el.removeAttribute?.("src");
      el.load?.();
    } catch (_) {}
  });
};

export const cleanupAllMeetingMedia = async () => {
  // 1) DOM에 붙은 스트림 정리
  cleanupDOMMedia();

  // 2) 레지스트리에 등록된 스트림 정리 (DOM에 없어도 stop)
  [...streams].forEach((s) => stopStreamTracks(s));
  streams.clear();

  // 3) “세션 disconnect / publisher unpublish / pc close” 같은 정리 콜백 실행
  const fns = [...cleanups];
  cleanups.clear();
  for (const fn of fns) {
    try {
      await fn();
    } catch (_) {}
  }
};
