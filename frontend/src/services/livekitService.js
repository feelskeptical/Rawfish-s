import {
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  createLocalTracks,
  createLocalVideoTrack,
  createLocalAudioTrack,
} from 'livekit-client';
import { BackgroundBlur, VirtualBackground } from '@livekit/track-processors';
import { getTurnCredentials } from './turnService';

const DEBUG_MODE = import.meta.env.MODE === 'development' && false; // Set to true to enable debug logs

class LiveKitService {
  constructor() {
    this.room = null;
    this.localVideoTrack = null;
    this.localAudioTrack = null;
    this.localScreenTrack = null; // 화면 공유 트랙
    this.participants = new Map(); // Store raw participant instances here
    this.blurProcessor = null; // Background blur processor
    this.isBlurEnabled = false;
    this.virtualBgProcessor = null; // Virtual background processor
    this.currentVirtualBg = null; // Current virtual background image URL

    // 장치 끊김 감지 콜백
    this.onDeviceDisconnected = null;
    this._deviceChangeHandler = null;
  }

  /**
   * Connect to LiveKit room
   * @param {string} url - LiveKit server URL (ws://...)
   * @param {string} token - LiveKit JWT token
   * @param {Object} options - Connection options
   * @returns {Promise<Room>}
   */
  async connectToRoom(url, token, options = {}) {
    try {
      // Always create a new Room instance to avoid race conditions with disconnect
      // (HMR reload can cause disconnect and connect to race)
      if (this.room) {
        try {
          await this.room.disconnect();
        } catch (e) {
          // Ignore disconnect errors
        }
      }
      this.room = new Room({
        adaptiveStream: true,
        dynacast: true,
        videoCaptureDefaults: {
          resolution: VideoPresets.h720.resolution,
        },
      });

      // Get TURN credentials from Metered.ca
      const iceServers = await getTurnCredentials();

      await this.room.connect(url, token, {
        autoSubscribe: true,
        rtcConfig: {
          iceTransportPolicy: 'relay', // Force TURN usage
          iceServers: iceServers,
        },
      });

      // Track local participant
      if (this.room.localParticipant) {
        this.participants.set(this.room.localParticipant.sid, this.room.localParticipant);
      }

      // Track existing remote participants
      this.room.remoteParticipants.forEach((p) => {
        this.participants.set(p.sid, p);
      });

      if (DEBUG_MODE) console.log('Connected to LiveKit room:', this.room.name);
      return this.room;
    } catch (error) {
      console.error('Error connecting to room:', error);
      throw error;
    }
  }

  /**
   * Get a raw participant instance by SID
   * @param {string} sid - Participant SID
   * @returns {Participant|null}
   */
  getParticipantBySid(sid) {
    return this.participants.get(sid) || null;
  }

  /**
   * Create and publish local tracks (audio and video)
   * Always creates tracks but mutes them if disabled (for faster participant detection)
   * @param {boolean} audioEnabled - Enable audio
   * @param {boolean} videoEnabled - Enable video
   * @param {string} audioDeviceId - Audio device ID
   * @param {string} videoDeviceId - Video device ID
   * @returns {Promise<{audioTrack, videoTrack}>}
   */
  async createAndPublishLocalTracks(
    audioEnabled = true,
    videoEnabled = true,
    audioDeviceId = undefined,
    videoDeviceId = undefined
  ) {
    try {
      console.log('🎬 [LiveKitService] createAndPublishLocalTracks called:', {
        audioEnabled,
        videoEnabled,
        audioDeviceId,
        videoDeviceId,
      });

      if (!this.room) {
        throw new Error('Room not connected');
      }

      const tracks = [];

      // 이전에 저장된 효과 상태 저장 (재연결 시 복원용)
      const wasBlurEnabled = this.isBlurEnabled;
      const currentVirtualBg = this.currentVirtualBg;

      // 프로세서 인스턴스 초기화 (새 트랙에서 새로 생성해야 함)
      this.blurProcessor = null;
      this.virtualBgProcessor = null;

      // Always create video track (mute if disabled) for faster participant detection
      try {
        const videoTrack = await createLocalVideoTrack({
          deviceId: videoDeviceId,
          resolution: VideoPresets.h720.resolution,
        });
        this.localVideoTrack = videoTrack;
        tracks.push(videoTrack);

        // 장치 끊김 감지 (카메라)
        if (videoTrack.mediaStreamTrack) {
          videoTrack.mediaStreamTrack.onended = () => {
            console.log('⚠️ Video device disconnected');
            this.onDeviceDisconnected?.('video', videoDeviceId);
          };
        }

        // Mute if video is disabled
        if (!videoEnabled) {
          await videoTrack.mute();
          console.log('📹 Video track created but muted');
        }
      } catch (videoError) {
        console.error('❌ Failed to create video track:', videoError);
        // Continue without video
      }

      // Always create audio track (mute if disabled) for faster participant detection
      try {
        const audioTrack = await createLocalAudioTrack({
          deviceId: audioDeviceId,
          echoCancellation: true,       // 에코 제거
          noiseSuppression: true,       // 노이즈 억제 (Krisp처럼)
          autoGainControl: true,        // 자동 볼륨 조절
        });
        this.localAudioTrack = audioTrack;
        tracks.push(audioTrack);

        // 장치 끊김 감지 (마이크)
        if (audioTrack.mediaStreamTrack) {
          audioTrack.mediaStreamTrack.onended = () => {
            console.log('⚠️ Audio device disconnected');
            this.onDeviceDisconnected?.('audio', audioDeviceId);
          };
        }

        // Mute if audio is disabled
        if (!audioEnabled) {
          await audioTrack.mute();
          console.log('🎤 Audio track created but muted');
        }
      } catch (audioError) {
        console.error('❌ Failed to create audio track:', audioError);
        // Continue without audio
      }

      // Publish tracks
      for (const track of tracks) {
        await this.room.localParticipant.publishTrack(track);
      }

      // 이전에 적용되어 있던 효과 다시 적용 (재연결 시)
      if (this.localVideoTrack && videoEnabled) {
        if (currentVirtualBg) {
          console.log('🔄 Re-applying virtual background after track creation');
          await this.setVirtualBackground(currentVirtualBg);
        } else if (wasBlurEnabled) {
          console.log('🔄 Re-applying blur after track creation');
          await this.toggleBackgroundBlur(true);
        }
      }

      // 실제 사용된 장치 ID 가져오기
      const actualVideoDeviceId = this.localVideoTrack?.mediaStreamTrack?.getSettings?.()?.deviceId || null;
      const actualAudioDeviceId = this.localAudioTrack?.mediaStreamTrack?.getSettings?.()?.deviceId || null;

      console.log('📹 Actual devices used:', { actualVideoDeviceId, actualAudioDeviceId });

      return {
        audioTrack: this.localAudioTrack,
        videoTrack: this.localVideoTrack,
        actualVideoDeviceId,
        actualAudioDeviceId,
      };
    } catch (error) {
      console.error('❌ Error creating local tracks:', error);
      throw error;
    }
  }

  /**
   * Toggle microphone on/off
   * @param {boolean} enabled - Enable/disable microphone
   * @param {string} deviceId - Device ID to use when enabling
   */
  async toggleMicrophone(enabled, deviceId) {
    try {
      if (!this.room) {
        throw new Error('Room not connected');
      }

      if (enabled) {
        if (!this.localAudioTrack) {
          // Create new audio track with noise suppression
          const audioTrack = await createLocalAudioTrack({
            deviceId: deviceId,
            echoCancellation: true,       // 에코 제거
            noiseSuppression: true,       // 노이즈 억제
            autoGainControl: true,        // 자동 볼륨 조절
          });
          this.localAudioTrack = audioTrack;
          await this.room.localParticipant.publishTrack(audioTrack);
        } else {
          // Unmute existing track
          await this.localAudioTrack.unmute();
        }
      } else {
        if (this.localAudioTrack) {
          // mute → unpublish → stop 순서: unpublish 전에 stop하면 ended 트랙을 unpublish하게 됨
          await this.localAudioTrack.mute();
          await this.room.localParticipant.unpublishTrack(this.localAudioTrack);
          this.localAudioTrack.stop();
          this.localAudioTrack = null;
        }
      }
    } catch (error) {
      console.error('Error toggling microphone:', error);
      throw error;
    }
  }

  /**
   * Toggle camera on/off
   * @param {boolean} enabled - Enable/disable camera
   * @param {string} deviceId - Device ID to use when enabling
   */
  async toggleCamera(enabled, deviceId) {
    try {
      if (!this.room) {
        throw new Error('Room not connected');
      }

      if (enabled) {
        if (!this.localVideoTrack) {
          // 이전에 적용되어 있던 효과 저장
          const wasBlurEnabled = this.isBlurEnabled;
          const currentVirtualBg = this.currentVirtualBg;

          // 프로세서 인스턴스 초기화 (새 트랙에서 새로 생성해야 함)
          this.blurProcessor = null;
          this.virtualBgProcessor = null;

          // Create new video track
          const videoTrack = await createLocalVideoTrack({
            deviceId: deviceId,
            resolution: VideoPresets.h720.resolution,
          });
          this.localVideoTrack = videoTrack;
          await this.room.localParticipant.publishTrack(videoTrack);

          // 이전에 적용되어 있던 효과 다시 적용
          if (currentVirtualBg) {
            console.log('🔄 Re-applying virtual background after camera enable');
            await this.setVirtualBackground(currentVirtualBg);
          } else if (wasBlurEnabled) {
            console.log('🔄 Re-applying blur after camera enable');
            await this.toggleBackgroundBlur(true);
          }
        } else {
          // Unmute existing track
          await this.localVideoTrack.unmute();
        }
      } else {
        if (this.localVideoTrack) {
          // 프로세서 정리 (트랙 종료 전에 정리해야 함)
          if (this.localVideoTrack.getProcessor()) {
            try {
              await this.localVideoTrack.stopProcessor();
            } catch (e) {
              console.log('Processor cleanup warning:', e.message);
            }
          }

          // mute → unpublish → stop 순서: unpublish 전에 stop하면 ended 트랙을 unpublish하게 됨
          await this.localVideoTrack.mute();
          await this.room.localParticipant.unpublishTrack(this.localVideoTrack);
          this.localVideoTrack.stop();
          this.localVideoTrack = null;

          // 프로세서 인스턴스 초기화 (isBlurEnabled, currentVirtualBg는 유지)
          this.blurProcessor = null;
          this.virtualBgProcessor = null;
        }
      }
    } catch (error) {
      console.error('Error toggling camera:', error);
      throw error;
    }
  }

  /**
   * Toggle background blur on/off
   * @param {boolean} enabled - Enable/disable background blur
   * @returns {Promise<boolean>} - Returns true if successful
   */
  async toggleBackgroundBlur(enabled) {
    try {
      if (!this.localVideoTrack) {
        console.log('No video track available for blur');
        this.isBlurEnabled = enabled; // Store for later when track is created
        return false;
      }

      if (enabled) {
        // Create blur processor if not exists
        if (!this.blurProcessor) {
          this.blurProcessor = BackgroundBlur(25); // Blur radius 25 (higher = more blur)
        }

        // Apply processor to video track
        await this.localVideoTrack.setProcessor(this.blurProcessor);
        this.isBlurEnabled = true;
        console.log('✅ Background blur enabled');
      } else {
        // Remove processor from video track
        if (this.localVideoTrack.getProcessor()) {
          await this.localVideoTrack.stopProcessor();
        }
        this.isBlurEnabled = false;
        console.log('✅ Background blur disabled');
      }

      return true;
    } catch (error) {
      console.error('❌ Error toggling background blur:', error);
      // If WebGL is not supported or other error, disable blur
      this.isBlurEnabled = false;
      throw error;
    }
  }

  /**
   * Check if background blur is enabled
   * @returns {boolean}
   */
  isBackgroundBlurEnabled() {
    return this.isBlurEnabled;
  }

  /**
   * Load image and convert to Base64 Data URL
   * This avoids CORS issues when the library tries to reload the image internally
   * @param {string} url - Image URL
   * @returns {Promise<string>} - Base64 Data URL
   */
  async loadImageAsDataUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        try {
          // Draw image to canvas and convert to Data URL
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          const dataUrl = canvas.toDataURL('image/png');
          console.log('🖼️ Image converted to DataURL:', url, img.width, 'x', img.height);
          resolve(dataUrl);
        } catch (e) {
          console.error('❌ Canvas conversion error:', e);
          reject(new Error(`Failed to convert image: ${url}`));
        }
      };

      img.onerror = (e) => {
        console.error('❌ Image load error:', url, e);
        reject(new Error(`Failed to load image: ${url}`));
      };

      // Convert relative URL to absolute URL
      const absoluteUrl = url.startsWith('http') || url.startsWith('blob:') || url.startsWith('data:')
        ? url
        : `${window.location.origin}${url}`;

      img.src = absoluteUrl;
    });
  }

  /**
   * Set virtual background image
   * @param {string|null} imageUrl - Image URL or null to disable
   * @returns {Promise<boolean>} - Returns true if successful
   */
  async setVirtualBackground(imageUrl) {
    try {
      if (!this.localVideoTrack) {
        console.log('No video track available for virtual background');
        this.currentVirtualBg = imageUrl;
        return false;
      }

      // If disabling virtual background
      if (!imageUrl) {
        if (this.localVideoTrack.getProcessor()) {
          await this.localVideoTrack.stopProcessor();
        }
        this.currentVirtualBg = null;
        this.virtualBgProcessor = null;
        console.log('✅ Virtual background disabled');
        return true;
      }

      console.log('🖼️ Setting virtual background:', imageUrl);

      // Convert image to Base64 Data URL to avoid CORS issues
      const dataUrl = await this.loadImageAsDataUrl(imageUrl);

      // Remove any existing processor first
      if (this.localVideoTrack.getProcessor()) {
        await this.localVideoTrack.stopProcessor();
      }

      // Create virtual background processor with Data URL
      this.virtualBgProcessor = VirtualBackground(dataUrl);

      // Apply virtual background processor
      await this.localVideoTrack.setProcessor(this.virtualBgProcessor);
      this.currentVirtualBg = imageUrl;
      this.isBlurEnabled = false; // Virtual background overrides blur

      console.log('✅ Virtual background applied:', imageUrl);
      return true;
    } catch (error) {
      console.error('❌ Error setting virtual background:', error);
      this.currentVirtualBg = null;
      throw error;
    }
  }

  /**
   * Get current virtual background URL
   * @returns {string|null}
   */
  getCurrentVirtualBackground() {
    return this.currentVirtualBg;
  }

  /**
   * Get current microphone state
   * @returns {boolean}
   */
  isMicrophoneEnabled() {
    return this.localAudioTrack && !this.localAudioTrack.isMuted;
  }

  /**
   * Get current camera state
   * @returns {boolean}
   */
  isCameraEnabled() {
    return this.localVideoTrack && !this.localVideoTrack.isMuted;
  }

  /**
   * Get available media devices
   * @returns {Promise<{videoDevices: Array, audioDevices: Array}>}
   */
  async getDevices() {
    try {
      const devices = await Room.getLocalDevices('videoinput');
      const audioDevices = await Room.getLocalDevices('audioinput');
      const videoDevices = devices;

      return {
        videoDevices: videoDevices.map((device) => ({
          deviceId: device.deviceId,
          label: device.label,
          kind: 'videoinput',
        })),
        audioDevices: audioDevices.map((device) => ({
          deviceId: device.deviceId,
          label: device.label,
          kind: 'audioinput',
        })),
      };
    } catch (error) {
      console.error('Error getting devices:', error);
      throw error;
    }
  }

  /**
   * Switch video device
   * @param {string} deviceId - Device ID to switch to
   */
  async switchVideoDevice(deviceId) {
    try {
      if (!this.localVideoTrack || !this.room) {
        // 트랙이 없으면 deviceId만 저장하고 나중에 카메라 켤 때 사용
        console.log('No active video track, device ID will be used when camera is enabled');
        return;
      }

      // 현재 적용된 효과 저장
      const wasBlurEnabled = this.isBlurEnabled;
      const currentVirtualBg = this.currentVirtualBg;

      // 기존 프로세서 정리 (트랙 전환 전에 정리해야 함)
      if (this.localVideoTrack.getProcessor()) {
        try {
          await this.localVideoTrack.stopProcessor();
        } catch (e) {
          console.log('Processor cleanup warning:', e.message);
        }
      }

      // 프로세서 인스턴스 초기화 (새 트랙에서 새로 생성해야 함)
      this.blurProcessor = null;
      this.virtualBgProcessor = null;

      // 새 트랙 생성
      const newVideoTrack = await createLocalVideoTrack({
        deviceId: deviceId,
        resolution: VideoPresets.h720.resolution,
      });

      // 기존 트랙 unpublish 및 정리
      await this.room.localParticipant.unpublishTrack(this.localVideoTrack);
      this.localVideoTrack.stop();

      // 새 트랙 publish
      this.localVideoTrack = newVideoTrack;
      await this.room.localParticipant.publishTrack(newVideoTrack);

      console.log('✅ Switched to video device:', deviceId);

      // 이전에 적용되어 있던 효과 다시 적용
      if (currentVirtualBg) {
        console.log('🔄 Re-applying virtual background after device switch');
        await this.setVirtualBackground(currentVirtualBg);
      } else if (wasBlurEnabled) {
        console.log('🔄 Re-applying blur after device switch');
        await this.toggleBackgroundBlur(true);
      }
    } catch (error) {
      console.error('❌ Error switching video device:', error);
      throw error;
    }
  }

  /**
   * Switch audio device
   * @param {string} deviceId - Device ID to switch to
   */
  async switchAudioDevice(deviceId) {
    try {
      if (!this.localAudioTrack || !this.room) {
        // 트랙이 없으면 deviceId만 저장하고 나중에 마이크 켤 때 사용
        console.log('No active audio track, device ID will be used when microphone is enabled');
        return;
      }

      // 새 트랙 생성
      const newAudioTrack = await createLocalAudioTrack({
        deviceId: deviceId,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      });

      // 기존 트랙 unpublish 및 정리
      await this.room.localParticipant.unpublishTrack(this.localAudioTrack);
      this.localAudioTrack.stop();

      // 새 트랙 publish
      this.localAudioTrack = newAudioTrack;
      await this.room.localParticipant.publishTrack(newAudioTrack);

      console.log('✅ Switched to audio device:', deviceId);
    } catch (error) {
      console.error('❌ Error switching audio device:', error);
      throw error;
    }
  }

  /**
   * Toggle screen sharing
   * @param {boolean} enabled - Enable/disable screen sharing
   * @returns {Promise<boolean>} - Returns true if successful, false if user cancelled
   */
  async toggleScreenShare(enabled) {
    try {
      if (!this.room) {
        throw new Error('Room not connected');
      }

      if (enabled) {
        try {
          // 화면공유 시작 전 카메라/마이크 상태 저장
          this._preScreenShareState = {
            cameraEnabled: this.room.localParticipant.isCameraEnabled,
            micEnabled: this.room.localParticipant.isMicrophoneEnabled,
          };

          // LiveKit 2.x: Use setScreenShareEnabled method
          const tracks = await this.room.localParticipant.setScreenShareEnabled(true, {
            audio: false, // 시스템 오디오 공유 비활성화 (마이크와 중복되어 하울링 발생 방지)
            resolution: VideoPresets.h1080.resolution, // 1080p 화면 공유
          });

          if (tracks && tracks.length > 0) {
            // Store the screen share track
            this.localScreenTrack = tracks.find(track => track.kind === Track.Kind.Video);

            if (this.localScreenTrack) {
              // Listen for track ended event (user stopped sharing via browser UI)
              this.localScreenTrack.mediaStreamTrack.addEventListener('ended', async () => {
                console.log('Screen share ended by user');
                await this.toggleScreenShare(false);
              });

              // 화면 공유 후 카메라/마이크가 unpublish되었는지 확인하고 다시 publish
              await this.ensureCameraAndMicPublished();

              if (DEBUG_MODE) console.log('✅ Screen sharing started');
              return true;
            }
          }
        } catch (error) {
          // User cancelled screen share dialog
          if (error.name === 'NotAllowedError' || error.name === 'AbortError') {
            console.log('User cancelled screen share');
            return false;
          }
          throw error;
        }
      } else {
        // LiveKit 2.x: Use setScreenShareEnabled(false) to stop
        await this.room.localParticipant.setScreenShareEnabled(false);
        this.localScreenTrack = null;

        // 화면 공유 종료 후 카메라/마이크 복구
        await this.ensureCameraAndMicPublished();

        if (DEBUG_MODE) console.log('✅ Screen sharing stopped');
        return true;
      }
    } catch (error) {
      console.error('❌ Error toggling screen share:', error);
      throw error;
    }
  }

  /**
   * Ensure camera and mic are published (re-publish if needed)
   * Uses LiveKit's built-in setCameraEnabled/setMicrophoneEnabled for proper track lifecycle management
   * Also checks actual MediaStreamTrack state since isCameraEnabled can return true even when track is ended
   * @private
   */
  async ensureCameraAndMicPublished() {
    try {
      if (!this.room) return;

      const localParticipant = this.room.localParticipant;

      console.log('🔍 ensureCameraAndMicPublished called');

      // 화면공유 시작 전 저장된 상태 확인
      const preState = this._preScreenShareState || {
        cameraEnabled: localParticipant.isCameraEnabled,
        micEnabled: localParticipant.isMicrophoneEnabled,
      };

      // 실제 MediaStreamTrack 상태 확인 (isCameraEnabled가 true여도 track이 ended일 수 있음)
      const videoTrackState = this.localVideoTrack?.mediaStreamTrack?.readyState;
      const audioTrackState = this.localAudioTrack?.mediaStreamTrack?.readyState;

      console.log('  - preState.cameraEnabled:', preState.cameraEnabled);
      console.log('  - preState.micEnabled:', preState.micEnabled);
      console.log('  - Video track state:', videoTrackState || 'no track');
      console.log('  - Audio track state:', audioTrackState || 'no track');

      // 화면공유 전 카메라가 켜져 있었고, 트랙이 ended 상태이면 복구
      const needCameraRestore = preState.cameraEnabled && this.localVideoTrack &&
        (videoTrackState === 'ended');

      if (needCameraRestore) {
        console.log('🔄 Camera track needs restore (state:', videoTrackState, ')');

        // 이전에 적용되어 있던 효과 저장
        const wasBlurEnabled = this.isBlurEnabled;
        const currentVirtualBg = this.currentVirtualBg;

        // 기존 트랙이 ended 상태면 먼저 정리
        if (videoTrackState === 'ended') {
          console.log('  - Cleaning up ended camera track');
          try {
            await localParticipant.unpublishTrack(this.localVideoTrack);
          } catch (e) {
            // 이미 unpublish된 경우 무시
            console.log('  - Track already unpublished:', e.message);
          }
          this.localVideoTrack = null;
        }

        // 프로세서 인스턴스 초기화
        this.blurProcessor = null;
        this.virtualBgProcessor = null;

        // 새 카메라 트랙 생성 및 publish
        console.log('  - Creating new camera track');
        const videoTrack = await createLocalVideoTrack({
          resolution: VideoPresets.h720.resolution,
        });
        this.localVideoTrack = videoTrack;
        await localParticipant.publishTrack(videoTrack);
        console.log('✅ Camera restored with new track');

        // 이전에 적용되어 있던 효과 다시 적용
        if (currentVirtualBg) {
          console.log('🔄 Re-applying virtual background after camera restore');
          await this.setVirtualBackground(currentVirtualBg);
        } else if (wasBlurEnabled) {
          console.log('🔄 Re-applying blur after camera restore');
          await this.toggleBackgroundBlur(true);
        }
      }

      // 화면공유 전 마이크가 켜져 있었고, 트랙이 ended 상태이면 복구
      const needMicRestore = preState.micEnabled && this.localAudioTrack &&
        (audioTrackState === 'ended');

      if (needMicRestore) {
        console.log('🔄 Microphone track needs restore (state:', audioTrackState, ')');

        // 기존 트랙이 ended 상태면 먼저 정리
        if (audioTrackState === 'ended') {
          console.log('  - Cleaning up ended audio track');
          try {
            await localParticipant.unpublishTrack(this.localAudioTrack);
          } catch (e) {
            // 이미 unpublish된 경우 무시
            console.log('  - Track already unpublished:', e.message);
          }
          this.localAudioTrack = null;
        }

        // 새 마이크 트랙 생성 및 publish
        console.log('  - Creating new audio track');
        const audioTrack = await createLocalAudioTrack({
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        });
        this.localAudioTrack = audioTrack;
        await localParticipant.publishTrack(audioTrack);
        console.log('✅ Microphone restored with new track');
      }

      if (!needCameraRestore && !needMicRestore) {
        console.log('✅ Camera and microphone are already working properly');
      }

      // 저장된 상태 정리
      this._preScreenShareState = null;
    } catch (error) {
      console.error('❌ Error ensuring camera/mic published:', error);
      this._preScreenShareState = null;
    }
  }

  /**
   * Check if screen sharing is active
   * @returns {boolean}
   */
  isScreenSharing() {
    return this.localScreenTrack !== null;
  }

  /**
   * Monitor audio level of a track
   * @param {Track} track - Audio track to monitor
   * @param {Function} callback - Callback function to receive audio level (0-100)
   * @returns {Function} - Function to stop monitoring
   */
  monitorAudioLevel(track, callback) {
    try {
      if (!track || track.kind !== Track.Kind.Audio) {
        throw new Error('Invalid audio track');
      }

      const mediaStreamTrack = track.mediaStreamTrack;
      if (!mediaStreamTrack) {
        throw new Error('No mediaStreamTrack available');
      }

      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
      const stream = new MediaStream([mediaStreamTrack]);
      const microphone = audioContext.createMediaStreamSource(stream);

      // pcmAudioProcessor와 동일한 설정으로 통일
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      microphone.connect(analyser);

      let animationId;
      const detectVolume = () => {
        analyser.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        const volume = Math.min(100, Math.round(average));

        callback(volume);
        animationId = requestAnimationFrame(detectVolume);
      };

      detectVolume();

      // Return cleanup function
      return () => {
        try {
          if (animationId) {
            cancelAnimationFrame(animationId);
          }
          if (microphone && microphone.disconnect) {
            microphone.disconnect();
          }
          if (audioContext && audioContext.state !== 'closed') {
            audioContext.close();
          }
        } catch (error) {
          console.error('Error cleaning up audio monitoring:', error);
        }
      };
    } catch (error) {
      console.error('Error monitoring audio level:', error);
      return () => {}; // Return noop cleanup function
    }
  }

  /**
   * Send a chat message via Data Channel
   * @param {string} message - Chat message text
   * @param {string} senderName - Sender's display name
   */
  async sendChatMessage(message, senderName) {
    if (!this.room || !this.room.localParticipant) {
      throw new Error('Room not connected');
    }

    const payload = {
      type: 'chat',
      message,
      sender: senderName,
      timestamp: Date.now(),
    };

    const data = new TextEncoder().encode(JSON.stringify(payload));
    await this.room.localParticipant.publishData(data, { reliable: true });
  }

  /**
   * Disconnect from room and cleanup
   */
  async disconnect() {
    try {
      // Stop local tracks
      if (this.localVideoTrack) {
        this.localVideoTrack.stop();
        this.localVideoTrack = null;
      }
      if (this.localAudioTrack) {
        this.localAudioTrack.stop();
        this.localAudioTrack = null;
      }
      if (this.localScreenTrack) {
        this.localScreenTrack.stop();
        this.localScreenTrack = null;
      }

      // Disconnect room
      if (this.room) {
        await this.room.disconnect();
        this.room = null;
      }

      // Clear participants map
      this.participants.clear();

      if (DEBUG_MODE) console.log('Disconnected from LiveKit room');
    } catch (error) {
      console.error('❌ Error disconnecting:', error);
      throw error;
    }
  }

  /**
   * Get current room
   * @returns {Room|null}
   */
  getRoom() {
    return this.room;
  }

  /**
   * Get local participant
   * @returns {LocalParticipant|null}
   */
  getLocalParticipant() {
    return this.room ? this.room.localParticipant : null;
  }

  /**
   * Get local audio track
   * @returns {LocalAudioTrack|null}
   */
  getLocalAudioTrack() {
    return this.localAudioTrack;
  }

  /**
   * Get local video track
   * @returns {LocalVideoTrack|null}
   */
  getLocalVideoTrack() {
    return this.localVideoTrack;
  }

  /**
   * Register room event handlers
   * @param {Object} eventHandlers - Event handler callbacks
   */
  registerEventHandlers(eventHandlers = {}) {
    if (!this.room) {
      throw new Error('Room not initialized');
    }

    if (eventHandlers.participantConnected) {
      this.room.on(RoomEvent.ParticipantConnected, eventHandlers.participantConnected);
    }
    if (eventHandlers.participantDisconnected) {
      this.room.on(RoomEvent.ParticipantDisconnected, eventHandlers.participantDisconnected);
    }
    if (eventHandlers.trackSubscribed) {
      this.room.on(RoomEvent.TrackSubscribed, eventHandlers.trackSubscribed);
    }
    if (eventHandlers.trackUnsubscribed) {
      this.room.on(RoomEvent.TrackUnsubscribed, eventHandlers.trackUnsubscribed);
    }
    if (eventHandlers.disconnected) {
      this.room.on(RoomEvent.Disconnected, eventHandlers.disconnected);
    }
    if (eventHandlers.reconnecting) {
      this.room.on(RoomEvent.Reconnecting, eventHandlers.reconnecting);
    }
    if (eventHandlers.reconnected) {
      this.room.on(RoomEvent.Reconnected, eventHandlers.reconnected);
    }
    if (eventHandlers.localTrackPublished) {
      this.room.on(RoomEvent.LocalTrackPublished, eventHandlers.localTrackPublished);
    }
    if (eventHandlers.localTrackUnpublished) {
      this.room.on(RoomEvent.LocalTrackUnpublished, eventHandlers.localTrackUnpublished);
    }
    if (eventHandlers.trackMuted) {
      this.room.on(RoomEvent.TrackMuted, eventHandlers.trackMuted);
    }
    if (eventHandlers.trackUnmuted) {
      this.room.on(RoomEvent.TrackUnmuted, eventHandlers.trackUnmuted);
    }
    if (eventHandlers.dataReceived) {
      this.room.on(RoomEvent.DataReceived, eventHandlers.dataReceived);
    }
  }

  /**
   * 장치 끊김 감지 콜백 설정
   * @param {Function} callback - (type: 'audio'|'video', deviceId: string) => void
   */
  setDeviceDisconnectedCallback(callback) {
    this.onDeviceDisconnected = callback;

    // devicechange 이벤트 리스너 등록 (장치 목록 변경 감지)
    if (this._deviceChangeHandler) {
      navigator.mediaDevices.removeEventListener('devicechange', this._deviceChangeHandler);
    }

    this._deviceChangeHandler = async () => {
      console.log('🔄 Device list changed');

      // 현재 사용 중인 장치가 여전히 존재하는지 확인
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      const audioDevices = devices.filter(d => d.kind === 'audioinput');

      // 비디오 장치 체크
      if (this.localVideoTrack) {
        const currentVideoId = this.localVideoTrack.mediaStreamTrack?.getSettings?.()?.deviceId;
        if (currentVideoId && !videoDevices.find(d => d.deviceId === currentVideoId)) {
          console.log('⚠️ Current video device no longer available');
          this.onDeviceDisconnected?.('video', currentVideoId);
        }
      }

      // 오디오 장치 체크
      if (this.localAudioTrack) {
        const currentAudioId = this.localAudioTrack.mediaStreamTrack?.getSettings?.()?.deviceId;
        if (currentAudioId && !audioDevices.find(d => d.deviceId === currentAudioId)) {
          console.log('⚠️ Current audio device no longer available');
          this.onDeviceDisconnected?.('audio', currentAudioId);
        }
      }
    };

    navigator.mediaDevices.addEventListener('devicechange', this._deviceChangeHandler);
  }

  /**
   * 장치 끊김 감지 콜백 해제
   */
  clearDeviceDisconnectedCallback() {
    this.onDeviceDisconnected = null;
    if (this._deviceChangeHandler) {
      navigator.mediaDevices.removeEventListener('devicechange', this._deviceChangeHandler);
      this._deviceChangeHandler = null;
    }
  }
}

// Export singleton instance
export default new LiveKitService();
