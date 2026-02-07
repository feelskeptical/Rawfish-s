/**
 * TURN Server Service
 * Self-hosted coturn (pyan.kr)
 */

const ICE_SERVERS = [
  {
    urls: 'stun:158.180.89.153:3478',
  },
  {
    urls: [
      'turn:158.180.89.153:3478',
      'turn:158.180.89.153:3478?transport=tcp',
    ],
    username: 'webrtc',
    credential: '8X4rUUncTTrzkI5KZFYYN+3bICuB3xIz',
  },
  {
    urls: 'turns:turn.pyan.kr:5349',
    username: 'webrtc',
    credential: '8X4rUUncTTrzkI5KZFYYN+3bICuB3xIz',
  },
];

/**
 * TURN 서버 크레덴셜 가져오기
 * @returns {Promise<Array>} ICE servers array
 */
export const getTurnCredentials = async () => {
  return ICE_SERVERS;
};

export default {
  getTurnCredentials,
};
