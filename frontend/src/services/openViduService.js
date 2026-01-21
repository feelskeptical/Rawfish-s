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
   * Toggle audio
   * @param {boolean} enabled - Enable/disable audio
   */
  toggleAudio(enabled) {
    if (this.publisher) {
      this.publisher.publishAudio(enabled);
    }
  }

  /**
   * Toggle video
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

      const devices = await this.OV.getDevices();
      const targetDevice = devices.find(
        (device) => device.kind === 'videoinput' && device.deviceId === deviceId
      );

      if (!targetDevice) {
        throw new Error('Video device not found');
      }

      await this.publisher.replaceTrack(targetDevice);
      console.log('Switched to video device:', targetDevice.label);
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

      const devices = await this.OV.getDevices();
      const targetDevice = devices.find(
        (device) => device.kind === 'audioinput' && device.deviceId === deviceId
      );

      if (!targetDevice) {
        throw new Error('Audio device not found');
      }

      await this.publisher.replaceTrack(targetDevice);
      console.log('Switched to audio device:', targetDevice.label);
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
        if (animationId) {
          cancelAnimationFrame(animationId);
        }
        microphone.disconnect();
        audioContext.close();
      };
    } catch (error) {
      console.error('Error monitoring audio level:', error);
      return () => {}; // Return noop cleanup function
    }
  }
}

// Export singleton instance
export default new OpenViduService();
