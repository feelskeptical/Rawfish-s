import { OpenVidu } from 'openvidu-browser';

class OpenViduService {
  constructor() {
    this.OV = null;
    this.session = null;
    this.publisher = null;
  }

  /**
   * Initialize OpenVidu instance
   */
  initializeOpenVidu() {
    if (!this.OV) {
      this.OV = new OpenVidu();
    }
    return this.OV;
  }

  /**
   * Connect to OpenVidu session
   * @param {string} token - OpenVidu connection token
   * @param {Object} eventHandlers - Event handler callbacks
   * @returns {Promise<Session>}
   */
  async connectToSession(token, eventHandlers = {}) {
    try {
      if (!this.OV) {
        this.initializeOpenVidu();
      }

      this.session = this.OV.initSession();

      // Register event handlers
      if (eventHandlers.streamCreated) {
        this.session.on('streamCreated', eventHandlers.streamCreated);
      }
      if (eventHandlers.streamDestroyed) {
        this.session.on('streamDestroyed', eventHandlers.streamDestroyed);
      }
      if (eventHandlers.sessionDisconnected) {
        this.session.on('sessionDisconnected', eventHandlers.sessionDisconnected);
      }
      if (eventHandlers.connectionCreated) {
        this.session.on('connectionCreated', eventHandlers.connectionCreated);
      }
      if (eventHandlers.connectionDestroyed) {
        this.session.on('connectionDestroyed', eventHandlers.connectionDestroyed);
      }
      if (eventHandlers.exception) {
        this.session.on('exception', eventHandlers.exception);
      }

      // Connect to session
      await this.session.connect(token);

      return this.session;
    } catch (error) {
      console.error('Error connecting to session:', error);
      throw error;
    }
  }

  /**
   * Initialize local publisher
   * @param {HTMLElement} targetElement - DOM element to attach video
   * @param {Object} properties - Publisher properties
   * @returns {Promise<Publisher>}
   */
  async initPublisher(targetElement, properties = {}) {
    try {
      if (!this.OV) {
        throw new Error('OpenVidu not initialized');
      }

      const defaultProperties = {
        audioSource: undefined, // Default microphone
        videoSource: undefined, // Default camera
        publishAudio: true,
        publishVideo: true,
        resolution: '640x480',
        frameRate: 30,
        insertMode: 'APPEND',
        mirror: true,
      };

      const publisherProperties = { ...defaultProperties, ...properties };

      this.publisher = await this.OV.initPublisherAsync(
        targetElement,
        publisherProperties
      );

      return this.publisher;
    } catch (error) {
      console.error('Error initializing publisher:', error);
      throw error;
    }
  }

  /**
   * Publish local stream to session
   * @param {Publisher} publisher - Publisher instance
   * @returns {Promise<void>}
   */
  async publish(publisher) {
    try {
      if (!this.session) {
        throw new Error('Session not initialized');
      }

      await this.session.publish(publisher || this.publisher);
    } catch (error) {
      console.error('Error publishing stream:', error);
      throw error;
    }
  }

  /**
   * Subscribe to remote stream
   * @param {Stream} stream - Remote stream
   * @param {HTMLElement} targetElement - DOM element to attach video
   * @returns {Subscriber}
   */
  subscribe(stream, targetElement) {
    try {
      if (!this.session) {
        throw new Error('Session not initialized');
      }

      const subscriber = this.session.subscribe(stream, targetElement, {
        insertMode: 'APPEND',
      });

      return subscriber;
    } catch (error) {
      console.error('Error subscribing to stream:', error);
      throw error;
    }
  }

  /**
   * Toggle audio with specific device handling (stops track to turn off light)
   * @param {boolean} enabled - Enable/disable audio
   * @param {string} deviceId - Device ID to use when enabling
   */
  async toggleAudioWithDevice(enabled, deviceId) {
    if (!this.publisher) return;

    try {
      if (enabled) {
        // Turning ON: Get new track and replace
        const constraints = {
          audio: deviceId ? { deviceId: { exact: deviceId } } : true,
          video: false,
        };
        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        const newTrack = mediaStream.getAudioTracks()[0];

        if (newTrack) {
          await this.publisher.replaceTrack(newTrack);
          this.publisher.publishAudio(true);
        }
      } else {
        // Turning OFF: Publish false then stop track
        this.publisher.publishAudio(false);
        const audioTrack = this.publisher.stream.getMediaStream().getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.stop();
        }
      }
    } catch (error) {
      console.error('Error toggling audio:', error);
      throw error;
    }
  }

  /**
   * Toggle video with specific device handling (stops track to turn off light)
   * @param {boolean} enabled - Enable/disable video
   * @param {string} deviceId - Device ID to use when enabling
   */
  async toggleVideoWithDevice(enabled, deviceId) {
    if (!this.publisher) return;

    try {
      if (enabled) {
        // Turning ON: Get new track and replace
        const constraints = {
          video: deviceId ? { deviceId: { exact: deviceId } } : true,
          audio: false,
        };
        const mediaStream = await navigator.mediaDevices.getUserMedia(constraints);
        const newTrack = mediaStream.getVideoTracks()[0];

        if (newTrack) {
          await this.publisher.replaceTrack(newTrack);
          this.publisher.publishVideo(true);
        }
      } else {
        // Turning OFF: Publish false then stop track
        this.publisher.publishVideo(false);
        const videoTrack = this.publisher.stream.getMediaStream().getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.stop();
        }
      }
    } catch (error) {
      console.error('Error toggling video:', error);
      throw error;
    }
  }

  /**
   * Toggle audio (Legacy: Use toggleAudioWithDevice for hardware control)
   * @param {boolean} enabled - Enable/disable audio
   */
  toggleAudio(enabled) {
    if (this.publisher) {
      this.publisher.publishAudio(enabled);
    }
  }

  /**
   * Toggle video (Legacy: Use toggleVideoWithDevice for hardware control)
   * @param {boolean} enabled - Enable/disable video
   */
  toggleVideo(enabled) {
    if (this.publisher) {
      this.publisher.publishVideo(enabled);
    }
  }

  /**
   * Get current audio state
   * @returns {boolean}
   */
  isAudioEnabled() {
    return this.publisher ? this.publisher.stream.audioActive : false;
  }

  /**
   * Get current video state
   * @returns {boolean}
   */
  isVideoEnabled() {
    return this.publisher ? this.publisher.stream.videoActive : false;
  }

  /**
   * Disconnect from session and cleanup
   */
  disconnect() {
    try {
      // Stop all media tracks from publisher
      if (this.publisher && this.publisher.stream) {
        const mediaStream = this.publisher.stream.getMediaStream();
        if (mediaStream) {
          mediaStream.getTracks().forEach((track) => {
            track.stop();
            console.log('Stopped track:', track.kind);
          });
        }
      }

      // Disconnect session
      if (this.session) {
        this.session.disconnect();
      }

      this.session = null;
      this.publisher = null;
      this.OV = null;
    } catch (error) {
      console.error('Error disconnecting session:', error);
      throw error;
    }
  }

  /**
   * Get current session
   * @returns {Session|null}
   */
  getSession() {
    return this.session;
  }

  /**
   * Get current publisher
   * @returns {Publisher|null}
   */
  getPublisher() {
    return this.publisher;
  }

  /**
   * Get available devices (cameras and microphones)
   * @returns {Promise<{videoDevices: Array, audioDevices: Array}>}
   */
  async getDevices() {
    try {
      if (!this.OV) {
        this.initializeOpenVidu();
      }

      const devices = await this.OV.getDevices();
      const videoDevices = devices.filter((device) => device.kind === 'videoinput');
      const audioDevices = devices.filter((device) => device.kind === 'audioinput');

      return {
        videoDevices,
        audioDevices,
      };
    } catch (error) {
      console.error('Error getting devices:', error);
      throw error;
    }
  }

  /**
   * Switch video device
   * @param {string} deviceId - Device ID to switch to
   * @returns {Promise<void>}
   */
  async switchVideoDevice(deviceId) {
    try {
      if (!this.publisher) {
        throw new Error('Publisher not initialized');
      }

      // getUserMedia로 새 트랙 가져오기
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: deviceId } },
        audio: false,
      });
      const newTrack = mediaStream.getVideoTracks()[0];

      if (!newTrack) {
        throw new Error('Failed to get video track from device');
      }

      await this.publisher.replaceTrack(newTrack);
      console.log('Switched to video device:', newTrack.label);
    } catch (error) {
      console.error('Error switching video device:', error);
      throw error;
    }
  }

  /**
   * Switch audio device
   * @param {string} deviceId - Device ID to switch to
   * @returns {Promise<void>}
   */
  async switchAudioDevice(deviceId) {
    try {
      if (!this.publisher) {
        throw new Error('Publisher not initialized');
      }

      // getUserMedia로 새 트랙 가져오기
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: { deviceId: { exact: deviceId } },
      });
      const newTrack = mediaStream.getAudioTracks()[0];

      if (!newTrack) {
        throw new Error('Failed to get audio track from device');
      }

      await this.publisher.replaceTrack(newTrack);
      console.log('Switched to audio device:', newTrack.label);
    } catch (error) {
      console.error('Error switching audio device:', error);
      throw error;
    }
  }

  /**
   * Get audio level (volume) of a stream
   * @param {StreamManager} streamManager - Stream manager to monitor
   * @param {Function} callback - Callback function to receive audio level (0-100)
   * @returns {Function} - Function to stop monitoring
   */
  monitorAudioLevel(streamManager, callback) {
    try {
      if (!streamManager || !streamManager.stream) {
        throw new Error('Invalid stream manager');
      }

      const stream = streamManager.stream.getMediaStream();
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = audioContext.createAnalyser();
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
}

// Export singleton instance
export default new OpenViduService();
