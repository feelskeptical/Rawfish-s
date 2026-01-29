/**
 * TURN Server Service
 * Metered.ca TURN 서버 크레덴셜 가져오기
 */

const METERED_API_KEY = '6eb621568655dd7aabadd6bf9b953240bbef';
const METERED_API_URL = `https://pyan.metered.live/api/v1/turn/credentials?apiKey=${METERED_API_KEY}`;

/**
 * Metered.ca에서 TURN 서버 크레덴셜 가져오기
 * @returns {Promise<Array>} ICE servers array
 */
export const getTurnCredentials = async () => {
  try {
    const response = await fetch(METERED_API_URL);

    if (!response.ok) {
      throw new Error('Failed to fetch TURN credentials');
    }

    const iceServers = await response.json();
    console.log('✅ TURN credentials fetched:', iceServers);

    return iceServers;
  } catch (error) {
    console.error('❌ Error fetching TURN credentials:', error);

    // Fallback to static credentials
    return [
      {
        urls: 'stun:stun.l.google.com:19302',
      },
      {
        urls: [
          'turn:a.relay.metered.ca:80',
          'turn:a.relay.metered.ca:80?transport=tcp',
          'turn:a.relay.metered.ca:443',
          'turn:a.relay.metered.ca:443?transport=tcp',
        ],
        username: '9628807c0fc6fd6f191d339b',
        credential: '5zCXJi8qUDbe/IUa',
      },
    ];
  }
};

export default {
  getTurnCredentials,
};
