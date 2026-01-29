/**
 * Tab synchronization for authentication state
 * Uses BroadcastChannel API for cross-tab communication
 */

const CHANNEL_NAME = 'auth_sync';

let broadcastChannel = null;

// Check if BroadcastChannel is supported
const isBroadcastChannelSupported = typeof BroadcastChannel !== 'undefined';

/**
 * Initialize broadcast channel
 */
export const initAuthSync = () => {
  if (isBroadcastChannelSupported && !broadcastChannel) {
    broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
  }
};

/**
 * Broadcast login event to other tabs
 * @param {string} accessToken - Access token
 * @param {object} user - User data
 */
export const broadcastLogin = (accessToken, user) => {
  if (!broadcastChannel) return;

  broadcastChannel.postMessage({
    type: 'LOGIN',
    payload: { accessToken, user },
  });
};

/**
 * Broadcast logout event to other tabs
 */
export const broadcastLogout = () => {
  if (!broadcastChannel) return;

  broadcastChannel.postMessage({
    type: 'LOGOUT',
  });
};

/**
 * Listen to auth events from other tabs
 * @param {function} onLogin - Callback when login event received
 * @param {function} onLogout - Callback when logout event received
 * @returns {function} Cleanup function
 */
export const listenAuthEvents = (onLogin, onLogout) => {
  if (!broadcastChannel) return () => {};

  const handleMessage = (event) => {
    const { type, payload } = event.data;

    switch (type) {
      case 'LOGIN':
        if (payload && onLogin) {
          onLogin(payload.accessToken, payload.user);
        }
        break;
      case 'LOGOUT':
        if (onLogout) {
          onLogout();
        }
        break;
      default:
        break;
    }
  };

  broadcastChannel.addEventListener('message', handleMessage);

  // Return cleanup function
  return () => {
    broadcastChannel.removeEventListener('message', handleMessage);
  };
};

/**
 * Close broadcast channel
 */
export const closeAuthSync = () => {
  if (broadcastChannel) {
    broadcastChannel.close();
    broadcastChannel = null;
  }
};
