import { atom } from 'recoil';

// OpenVidu session instance
export const openViduSessionState = atom({
  key: 'openViduSessionState',
  default: null,
});

// Local publisher stream
export const localStreamState = atom({
  key: 'localStreamState',
  default: null,
});

// Remote subscriber streams array
export const remoteStreamsState = atom({
  key: 'remoteStreamsState',
  default: [],
});

// Participants metadata array (includes displayName)
export const participantsState = atom({
  key: 'participantsState',
  default: [],
});

// Meeting session connection state and errors
export const meetingSessionState = atom({
  key: 'meetingSessionState',
  default: {
    isConnected: false,
    isConnecting: false,
    sessionId: null,
    error: null,
  },
});

// Media device state (microphone/camera)
export const mediaDeviceState = atom({
  key: 'mediaDeviceState',
  default: {
    audioEnabled: true,
    videoEnabled: true,
    audioDeviceId: null,
    videoDeviceId: null,
    // Video effects
    blurEnabled: false,
    mirrorEnabled: true, // Default to mirrored (like selfie camera)
  },
});

// Available devices list
export const availableDevicesState = atom({
  key: 'availableDevicesState',
  default: {
    videoDevices: [],
    audioDevices: [],
  },
});

// Chat messages (Data Channel, in-memory only)
export const chatMessagesState = atom({
  key: 'chatMessagesState',
  default: [],
});
