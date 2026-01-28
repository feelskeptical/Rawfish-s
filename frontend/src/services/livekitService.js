import {
  Room,
  RoomEvent,
  Track,
  VideoPresets,
  createLocalTracks,
  createLocalVideoTrack,
  createLocalAudioTrack,
} from 'livekit-client';

class LiveKitService {
  constructor() {
    this.room = null;
    this.localVideoTrack = null;
    this.localAudioTrack = null;
    this.participants = new Map(); // Store raw participant instances here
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
      if (!this.room) {
        this.room = new Room({
          adaptiveStream: true,
          dynacast: true,
          videoCaptureDefaults: {
            resolution: VideoPresets.h720.resolution,
          },
        });
      }

      await this.room.connect(url, token, {
        autoSubscribe: true,
      });

      // Track local participant
      if (this.room.localParticipant) {
        this.participants.set(this.room.localParticipant.sid, this.room.localParticipant);
      }

      // Track existing remote participants
      this.room.remoteParticipants.forEach((p) => {
        this.participants.set(p.sid, p);
      });

      console.log('Connected to LiveKit room:', this.room.name);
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
      console.log('🎥 createAndPublishLocalTracks called:', { audioEnabled, videoEnabled, audioDeviceId, videoDeviceId });

      if (!this.room) {
        throw new Error('Room not connected');
      }

      const tracks = [];

      // Create video track
      if (videoEnabled) {
        console.log('📹 Creating video track...');
        try {
          const videoTrack = await createLocalVideoTrack({
            deviceId: videoDeviceId,
            resolution: VideoPresets.h720.resolution,
          });
          this.localVideoTrack = videoTrack;
          tracks.push(videoTrack);
          console.log('✅ Video track created:', videoTrack);
        } catch (videoError) {
          console.error('❌ Failed to create video track:', videoError);
          // Continue without video
        }
      }

      // Create audio track
      if (audioEnabled) {
        console.log('🎤 Creating audio track...');
        try {
          const audioTrack = await createLocalAudioTrack({
            deviceId: audioDeviceId,
          });
          this.localAudioTrack = audioTrack;
          tracks.push(audioTrack);
          console.log('✅ Audio track created:', audioTrack);
        } catch (audioError) {
          console.error('❌ Failed to create audio track:', audioError);
          // Continue without audio
        }
      }

      // Publish tracks
      console.log(`📤 Publishing ${tracks.length} track(s)...`);
      for (const track of tracks) {
        await this.room.localParticipant.publishTrack(track);
        console.log(`✅ Published ${track.kind} track`);
      }

      return {
        audioTrack: this.localAudioTrack,
        videoTrack: this.localVideoTrack,
      };
    } catch (error) {
      console.error('Error creating local tracks:', error);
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
          // Create new audio track
          const audioTrack = await createLocalAudioTrack({
            deviceId: deviceId,
          });
          this.localAudioTrack = audioTrack;
          await this.room.localParticipant.publishTrack(audioTrack);
        } else {
          // Unmute existing track
          await this.localAudioTrack.unmute();
        }
      } else {
        if (this.localAudioTrack) {
          // Mute and stop the track to turn off hardware light
          await this.localAudioTrack.mute();
          this.localAudioTrack.stop();
          await this.room.localParticipant.unpublishTrack(this.localAudioTrack);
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
          // Create new video track
          const videoTrack = await createLocalVideoTrack({
            deviceId: deviceId,
            resolution: VideoPresets.h720.resolution,
          });
          this.localVideoTrack = videoTrack;
          await this.room.localParticipant.publishTrack(videoTrack);
        } else {
          // Unmute existing track
          await this.localVideoTrack.unmute();
        }
      } else {
        if (this.localVideoTrack) {
          // Mute and stop the track to turn off hardware light
          await this.localVideoTrack.mute();
          this.localVideoTrack.stop();
          await this.room.localParticipant.unpublishTrack(this.localVideoTrack);
          this.localVideoTrack = null;
        }
      }
    } catch (error) {
      console.error('Error toggling camera:', error);
      throw error;
    }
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
      if (!this.localVideoTrack) {
        throw new Error('No active video track');
      }

      await this.localVideoTrack.setDeviceId(deviceId);
      console.log('Switched to video device:', deviceId);
    } catch (error) {
      console.error('Error switching video device:', error);
      throw error;
    }
  }

  /**
   * Switch audio device
   * @param {string} deviceId - Device ID to switch to
   */
  async switchAudioDevice(deviceId) {
    try {
      if (!this.localAudioTrack) {
        throw new Error('No active audio track');
      }

      await this.localAudioTrack.setDeviceId(deviceId);
      console.log('Switched to audio device:', deviceId);
    } catch (error) {
      console.error('Error switching audio device:', error);
      throw error;
    }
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
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
      const stream = new MediaStream([mediaStreamTrack]);
      const microphone = audioContext.createMediaStreamSource(stream);
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      analyser.smoothingTimeConstant = 0.8;
      analyser.fftSize = 1024;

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

      // Disconnect room
      if (this.room) {
        await this.room.disconnect();
        this.room = null;
      }

      // Clear participants map
      this.participants.clear();

      console.log('Disconnected from LiveKit room');
    } catch (error) {
      console.error('Error disconnecting:', error);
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
  }
}

// Export singleton instance
export default new LiveKitService();
