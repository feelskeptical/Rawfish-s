import asyncio
import logging
import json
import base64
import time
import copy
import numpy as np
import collections
import os
from contextlib import asynccontextmanager
from typing import Dict, Optional, Tuple

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from starlette.websockets import WebSocketState

from whisperlivekit import (AudioProcessor, TranscriptionEngine,
                            get_inline_ui_html, parse_args)
import redis.asyncio as redis
from redis.asyncio.retry import Retry
from redis.backoff import ExponentialBackoff
from whisperlivekit.stt_stream_publisher import STTStreamPublisher
from whisperlivekit.ffmpeg_manager import FFmpegManager

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

args = parse_args()
transcription_engine = None


# ============================================================
# Redis Manager - 재연결 로직 포함 (#3 이슈 수정)
# ============================================================
class RedisManager:
    """Redis 연결 관리자 - 재연결 로직 포함"""

    def __init__(self):
        self.client: Optional[redis.Redis] = None
        self.is_connected = False
        self._reconnect_task = None
        self._lock = asyncio.Lock()

    async def connect(self, url: str = None, max_retries: int = 5) -> bool:
        """Redis 연결 (재시도 로직 포함)"""
        retry = Retry(ExponentialBackoff(cap=10, base=1), max_retries)

        try:
            if url:
                self.client = redis.from_url(
                    url,
                    decode_responses=True,
                    retry=retry,
                    retry_on_timeout=True,
                    socket_timeout=5.0,
                    socket_connect_timeout=5.0,
                    health_check_interval=30,
                )
            else:
                host = os.getenv("REDIS_HOST", "redis")
                port = int(os.getenv("REDIS_PORT", "6379"))
                self.client = redis.Redis(
                    host=host,
                    port=port,
                    decode_responses=True,
                    retry=retry,
                    retry_on_timeout=True,
                    socket_timeout=5.0,
                    socket_connect_timeout=5.0,
                    health_check_interval=30,
                )

            # 초기 연결 확인
            for attempt in range(max_retries):
                try:
                    await self.client.ping()
                    self.is_connected = True
                    logger.info("Redis connection successful")
                    return True
                except Exception as e:
                    wait_time = min(2 ** attempt, 30)
                    logger.warning(
                        "Redis connection attempt %d failed: %s, retrying in %ds",
                        attempt + 1, e, wait_time
                    )
                    await asyncio.sleep(wait_time)

            logger.error("Redis connection failed after all retries")
            return False

        except Exception as e:
            logger.error("Redis connection error: %s", e)
            return False

    async def ensure_connected(self) -> bool:
        """연결 상태 확인 및 재연결"""
        if not self.is_connected or not self.client:
            return False

        try:
            await self.client.ping()
            return True
        except Exception as e:
            logger.warning("Redis health check failed: %s", e)
            self.is_connected = False

            # 백그라운드 재연결 시작
            async with self._lock:
                if not self._reconnect_task or self._reconnect_task.done():
                    self._reconnect_task = asyncio.create_task(self._reconnect())
            return False

    async def _reconnect(self):
        """백그라운드 재연결"""
        logger.info("Starting Redis reconnection...")
        redis_url = os.getenv("REDIS_URL")
        await self.connect(redis_url)

    async def close(self):
        """연결 종료"""
        if self.client:
            await self.client.close()
            self.is_connected = False
            logger.info("Redis connection closed")


# 전역 Redis 매니저
redis_manager = RedisManager()
ROOM_IDLE_GRACE_SEC = 180.0


# ============================================================
# Mapping Publisher
# ============================================================
class MappingPublisher(STTStreamPublisher):
    def __init__(self, redis_client, meeting_id, room_ref):
        super().__init__(redis_client, meeting_id, "unknown", maxlen=20000)
        self.room_ref = room_ref
        self._speaker_cache_max = 5000

    async def publish(self, response):
        if hasattr(response, "lines") and response.lines:
            base_time = self.room_ref.base_relative_time or 0.0
            original_lines = response.lines
            mapped_lines = []

            for seg in original_lines:
                text = getattr(seg, "text", None)
                if not text:
                    continue

                start = getattr(seg, "start", 0.0)
                end = getattr(seg, "end", 0.0)
                seg_start_cs = int(round(float(start) * 100))

                # 화자 감지 (내부 시간 기준)
                user_id = self.room_ref.seg_speaker_cache.get(seg_start_cs)
                if user_id is None:
                    user_id = self.room_ref.get_speaker_at(start, end, pad_sec=1.0, fallback_sec=3.0)
                    if user_id is not None:
                        self.room_ref.seg_speaker_cache[seg_start_cs] = user_id
                        while len(self.room_ref.seg_speaker_cache) > self._speaker_cache_max:
                            self.room_ref.seg_speaker_cache.popitem(last=False)

                # user_id=None이면 speaker_history 마지막 화자 또는 "unknown" fallback
                if user_id is None:
                    if self.room_ref.speaker_history:
                        user_id = self.room_ref.speaker_history[-1][2]
                    else:
                        user_id = "unknown"

                mapped_seg = copy.copy(seg)
                mapped_seg.speaker = str(user_id)

                # relativeTime 적용 (회의 시작 기준 시간으로 변환)
                mapped_seg.start = start + base_time
                mapped_seg.end = end + base_time
                mapped_lines.append(mapped_seg)

            response.lines = mapped_lines
            try:
                await super().publish(response)
            finally:
                response.lines = original_lines
            return

        await super().publish(response)


# ============================================================
# Meeting Room
# ============================================================
class MeetingRoom:
    def __init__(self, meeting_id, engine, redis_cli):
        self.meeting_id = meeting_id
        self.publisher = MappingPublisher(redis_cli, meeting_id, self)
        self.processor = AudioProcessor(
            stream_publisher=self.publisher,
            transcription_engine=engine,
        )

        self.websockets = set()
        self.audio_buffers = collections.defaultdict(bytearray)
        self.lock = asyncio.Lock()
        self.decoders = {}
        self.decoder_tasks = {}

        self.speaker_history = collections.deque(maxlen=2000)
        self.current_stream_time = 0.0

        # 프론트엔드에서 받은 relativeTime (회의 시작 기준 초)
        self.base_relative_time = None

        self.is_active = True
        self.mixer_task = None
        self.process_task = None
        self.idle_close_task: Optional[asyncio.Task] = None

        # 에너지 임계값 (인스턴스 변수화)
        self.energy_threshold = 300

        # segment start_cs -> stable speaker_id (OrderedDict for O(1) FIFO eviction)
        self.seg_speaker_cache = collections.OrderedDict()
        self._base_time_rebase_threshold_sec = 1.0

        # wall-clock 기반 시간 추적용
        self._mixing_wall_clock_start: Optional[float] = None

        # 화자 안정화: 에너지 누적 윈도우 (지수 감쇠)
        self._energy_accum: Dict[str, float] = {}
        self._energy_decay: float = 0.6  # 이전 에너지의 60% 유지

        # 화자 전환 히스테리시스: 연속 N회 dominant여야 전환
        self._current_dominant: Optional[str] = None
        self._switch_counter: int = 0
        self._switch_threshold: int = 3  # 0.3초 (0.1s * 3) 연속 dominant 필요

    async def start(self):
        generator = await self.processor.create_tasks()
        self.process_task = asyncio.create_task(self.consume_generator(generator))
        self.mixer_task = asyncio.create_task(self.mixing_loop())
        logger.info("Room %s started", self.meeting_id)

    async def consume_generator(self, generator):
        try:
            async for _ in generator:
                pass
        except Exception as e:
            logger.error("Generator drain error: %s", e)

    async def _decoder_reader_loop(self, speaker_id, decoder):
        chunk_bytes = int(16000 * 2 * 0.1)
        try:
            while self.is_active and self.decoders.get(speaker_id) is decoder:
                data = await decoder.read_data(chunk_bytes)
                if not data:
                    await asyncio.sleep(0.01)
                    continue
                logger.info("decoded pcm bytes=%d speaker=%s", len(data), speaker_id)
                async with self.lock:
                    self.audio_buffers[speaker_id].extend(data)
        except Exception as e:
            logger.error("Decoder reader error (speaker=%s): %s", speaker_id, e)

    async def ensure_decoder(self, speaker_id):
        if speaker_id in self.decoders:
            return self.decoders[speaker_id]

        decoder = FFmpegManager(sample_rate=16000, channels=1)
        started = await decoder.start()
        if not started:
            logger.error("FFmpeg start failed for speaker %s", speaker_id)
            return None

        self.decoders[speaker_id] = decoder
        self.decoder_tasks[speaker_id] = asyncio.create_task(self._decoder_reader_loop(speaker_id, decoder))
        return decoder

    async def stop_decoder(self, speaker_id):
        task = self.decoder_tasks.pop(speaker_id, None)
        if task:
            task.cancel()
        decoder = self.decoders.pop(speaker_id, None)
        if decoder:
            await decoder.stop()
        # 연결 해제된 사용자 에너지 정리
        self._energy_accum.pop(speaker_id, None)

    async def mixing_loop(self):
        chunk_sec = 0.1
        chunk_bytes = int(16000 * 2 * chunk_sec)
        chunk_samples = chunk_bytes // 2

        # ai-jun_debug 브랜치 개선: 무음 데이터 미리 생성
        silence_bytes = b'\x00' * chunk_bytes

        # wall-clock 기반 시간 추적 초기화
        self._mixing_wall_clock_start = time.time()

        while self.is_active:
            try:
                mixed_bytes = None
                wait_sec = chunk_sec
                max_energy = 0.0
                dominant_user = None
                mixed_any = False

                async with self.lock:
                    if not self.audio_buffers:
                        # 버퍼가 비어도 시간 축 유지를 위해 무음 처리 + 에너지 감쇠
                        mixed_bytes = silence_bytes
                        max_energy = 0.0
                        for uid in list(self._energy_accum):
                            self._energy_accum[uid] *= self._energy_decay
                            if self._energy_accum[uid] < 1.0:
                                del self._energy_accum[uid]
                    else:
                        max_len = max(len(b) for b in self.audio_buffers.values())
                        if max_len < chunk_bytes:
                            # 버퍼 부족 시에도 무음을 보내 Whisper 타임라인 유지 (drift 방지)
                            mixed_bytes = silence_bytes
                            max_energy = 0.0
                            for uid in list(self._energy_accum):
                                self._energy_accum[uid] *= self._energy_decay
                                if self._energy_accum[uid] < 1.0:
                                    del self._energy_accum[uid]
                        else:
                            mixed_pcm = np.zeros(chunk_samples, dtype=np.int32)

                            # 에너지 감쇠: 이전 프레임 에너지를 decay + 임계값 이하 정리
                            for uid in list(self._energy_accum):
                                self._energy_accum[uid] *= self._energy_decay
                                if self._energy_accum[uid] < 1.0:
                                    del self._energy_accum[uid]

                            for user_id, buf in list(self.audio_buffers.items()):
                                buf_len = len(buf)
                                if buf_len <= 0:
                                    continue
                                if buf_len % 2 != 0:
                                    del buf[-1:]
                                    buf_len -= 1
                                if buf_len < 2:
                                    continue

                                take = min(buf_len, chunk_bytes)
                                if take % 2 != 0:
                                    take -= 1
                                if take <= 0:
                                    continue

                                try:
                                    pcm_data = np.frombuffer(buf[:take], dtype=np.int16)
                                except ValueError:
                                    del buf[:take]
                                    continue

                                mixed_any = True
                                energy = float(np.sum(np.abs(pcm_data)))
                                # 누적 에너지에 현재 에너지 추가
                                self._energy_accum[user_id] = self._energy_accum.get(user_id, 0.0) + energy
                                if energy > max_energy:
                                    max_energy = energy

                                mixed_pcm[:pcm_data.size] += pcm_data
                                del buf[:take]

                            # 누적 에너지 기준으로 dominant user 결정
                            if self._energy_accum:
                                dominant_user = max(self._energy_accum, key=self._energy_accum.get)

                            if mixed_any:
                                mixed_pcm = np.clip(mixed_pcm, -32768, 32767).astype(np.int16)
                                mixed_bytes = mixed_pcm.tobytes()

                # wall-clock elapsed 기반 시간 추적 (drift 방지)
                if mixed_bytes:
                    elapsed = time.time() - self._mixing_wall_clock_start
                    seg_start = self.current_stream_time
                    self.current_stream_time = elapsed
                    seg_end = self.current_stream_time

                    if mixed_any and dominant_user and max_energy > self.energy_threshold:
                        # 화자 전환 히스테리시스: 연속 dominant 횟수로 안정화
                        if dominant_user != self._current_dominant:
                            self._switch_counter += 1
                            if self._switch_counter >= self._switch_threshold:
                                self._current_dominant = dominant_user
                                self._switch_counter = 0
                        else:
                            self._switch_counter = 0

                        stable_speaker = self._current_dominant or dominant_user
                        self.speaker_history.append((seg_start, seg_end, stable_speaker))

                    if max_energy > self.energy_threshold:
                        await self.processor.process_audio(mixed_bytes)
                    else:
                        # 에너지가 낮으면 무음을 전송하여 시간 축 유지
                        await self.processor.process_audio(silence_bytes)
                    wait_sec = chunk_sec

                await asyncio.sleep(wait_sec)
            except Exception as e:
                logger.error("Mixing error: %s", e)
                await asyncio.sleep(1)

    def get_speaker_at(self, start, end, pad_sec: float = 0.0, fallback_sec: float = 0.0):
        try:
            start_t = float(start) if start is not None else 0.0
        except (TypeError, ValueError):
            start_t = 0.0
        try:
            end_t = float(end) if end is not None else start_t
        except (TypeError, ValueError):
            end_t = start_t

        if end_t < start_t:
            end_t = start_t

        win_start = max(0.0, start_t - max(0.0, pad_sec))
        win_end = max(win_start, end_t + max(0.0, pad_sec))

        candidates = collections.defaultdict(float)
        nearest_user = None
        nearest_dist = None
        target_mid = (start_t + end_t) / 2.0

        for r_start, r_end, user in list(self.speaker_history):
            overlap = max(0.0, min(win_end, r_end) - max(win_start, r_start))
            if overlap > 0:
                candidates[user] += overlap

            if fallback_sec > 0:
                mid = (r_start + r_end) / 2.0
                dist = abs(mid - target_mid)
                # fallback_sec 윈도우 내의 가장 가까운 화자만 고려
                if dist <= fallback_sec and (nearest_dist is None or dist < nearest_dist):
                    nearest_dist = dist
                    nearest_user = user

        if candidates:
            sorted_cands = sorted(candidates.items(), key=lambda x: x[1], reverse=True)
            best_user, best_overlap = sorted_cands[0]
            # 2명 이상일 때: 1위가 전체 overlap의 55% 이상이어야 확정
            total_overlap = sum(v for _, v in sorted_cands)
            if total_overlap > 0 and len(sorted_cands) > 1:
                if best_overlap / total_overlap >= 0.55:
                    return best_user
                # 우위가 불명확하면 직전 화자 유지 (flickering 방지)
                if fallback_sec > 0 and nearest_user is not None:
                    return nearest_user
            return best_user

        if fallback_sec > 0 and nearest_user is not None:
            return nearest_user

        return None

    def sync_base_relative_time(self, incoming_relative_time: float) -> Tuple[bool, float]:
        """
        Align absolute meeting timeline with current internal stream time.
        Returns (updated, drift_sec).
        """
        target_base = float(incoming_relative_time) - float(self.current_stream_time)
        if self.base_relative_time is None:
            self.base_relative_time = target_base
            return True, 0.0

        drift = target_base - float(self.base_relative_time)
        if abs(drift) >= self._base_time_rebase_threshold_sec:
            self.base_relative_time = target_base
            return True, drift
        return False, drift

    async def stop(self):
        self.is_active = False
        if self.mixer_task:
            self.mixer_task.cancel()
            try:
                await self.mixer_task
            except asyncio.CancelledError:
                pass
            except Exception:
                pass
        for speaker_id in list(self.decoders.keys()):
            await self.stop_decoder(speaker_id)
        await self.processor.cleanup()
        if self.process_task and not self.process_task.done():
            try:
                await asyncio.wait_for(self.process_task, timeout=1.0)
            except asyncio.TimeoutError:
                self.process_task.cancel()
                try:
                    await self.process_task
                except Exception:
                    pass
            except asyncio.CancelledError:
                pass
            except Exception:
                pass
        # flush_on_close는 processor.cleanup() 내에서 이미 호출됨 - 이중 호출 제거
        self.seg_speaker_cache.clear()
        logger.info("Room %s stopped", self.meeting_id)


# ============================================================
# 동시성 제어를 위한 Lock (#4 이슈 수정)
# ============================================================
rooms_lock = asyncio.Lock()
active_rooms: Dict[str, MeetingRoom] = {}


async def schedule_room_cleanup(meeting_id: str, delay_sec: float):
    await asyncio.sleep(delay_sec)
    room_to_stop = None
    async with rooms_lock:
        room = active_rooms.get(meeting_id)
        if room is None or room.websockets:
            return

        is_meeting_active = False
        try:
            if redis_manager.client and redis_manager.is_connected:
                is_meeting_active = await redis_manager.client.sismember("meeting:active", meeting_id)
        except Exception as e:
            logger.warning("Failed to check meeting:active status during delayed cleanup: %s", e)

        if is_meeting_active:
            logger.info(
                "Delayed cleanup skipped: meeting %s is still active and has no WebSockets",
                meeting_id,
            )
            room.idle_close_task = None
            return

        # room.stop()은 lock 밖에서 실행 (블로킹 방지)
        room_to_stop = room
        if meeting_id in active_rooms:
            del active_rooms[meeting_id]
            logger.info("Removed room for meeting after idle grace: %s", meeting_id)
        room.idle_close_task = None

    # lock 해제 후 stop 실행 (processor.cleanup 등 I/O 작업이 길어질 수 있음)
    if room_to_stop is not None:
        try:
            await room_to_stop.stop()
        except Exception as e:
            logger.error("Error stopping room %s during cleanup: %s", meeting_id, e)


# ============================================================
# WebSocket Ping/Pong Handler (#2 이슈 수정)
# ============================================================
async def ping_pong_handler(websocket: WebSocket, timeout: int = 30):
    """WebSocket 연결 유지를 위한 ping/pong 핸들러"""
    while True:
        try:
            if websocket.client_state != WebSocketState.CONNECTED:
                break

            # ping 전송 (JSON 메시지 형태)
            await asyncio.wait_for(
                websocket.send_json({"type": "ping", "timestamp": time.time()}),
                timeout=5.0
            )

            # 다음 ping까지 대기
            await asyncio.sleep(timeout)

        except asyncio.TimeoutError:
            logger.warning("Ping timeout, closing connection")
            try:
                await websocket.close(code=1001, reason="Ping timeout")
            except Exception:
                pass
            break
        except asyncio.CancelledError:
            break
        except Exception as e:
            logger.debug("Ping error: %s", e)
            break


# ============================================================
# FastAPI Lifespan
# ============================================================
@asynccontextmanager
async def lifespan(app: FastAPI):
    global transcription_engine

    # Redis 연결 (RedisManager 사용)
    redis_url = os.getenv("REDIS_URL")
    connected = await redis_manager.connect(redis_url)

    if not connected:
        logger.error("Failed to connect to Redis, some features may not work")

    transcription_engine = TranscriptionEngine(**vars(args))

    yield

    # 정리: lock 내에서 목록만 복사, stop()은 밖에서 실행
    async with rooms_lock:
        rooms_to_stop = list(active_rooms.values())
        active_rooms.clear()

    for r in rooms_to_stop:
        try:
            await r.stop()
        except Exception as e:
            logger.error("Error stopping room during shutdown: %s", e)

    await redis_manager.close()


app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def get():
    return HTMLResponse(get_inline_ui_html())


@app.get("/health")
async def health_check():
    """헬스체크 엔드포인트"""
    redis_ok = await redis_manager.ensure_connected()
    return {
        "status": "healthy" if redis_ok else "degraded",
        "redis": "connected" if redis_ok else "disconnected",
        "active_rooms": len(active_rooms),
    }


@app.websocket("/asr")
async def websocket_endpoint(
    websocket: WebSocket,
    meetingId: str = Query(None, description="Meeting ID (optional, defaults to 'dev-meeting')"),
    userId: str = Query(None, description="User ID (optional, defaults to 'anonymous')")
):
    global transcription_engine
    await websocket.accept()

    meeting_id = websocket.query_params.get("meeting_id", "default")
    # ai-jun_debug 브랜치 개선: unknown 대신 0000 사용
    speaker_id = websocket.query_params.get("speaker_id", "0000")

    logger.info("WebSocket opened. Meeting: %s, Speaker: %s", meeting_id, speaker_id)

    # Redis 연결 확인 (#3 이슈 수정)
    if not await redis_manager.ensure_connected():
        logger.error("Redis client is not available")
        await websocket.close(code=1011, reason="Redis not available")
        return

    # 동시성 제어된 room 접근 (#4 이슈 수정)
    # 버그 #13: room.start()를 lock 밖으로 이동 (블로킹 방지)
    new_room = None
    async with rooms_lock:
        if meeting_id not in active_rooms:
            room = MeetingRoom(meeting_id, transcription_engine, redis_manager)
            active_rooms[meeting_id] = room
            new_room = room
            logger.info("Created new room for meeting: %s", meeting_id)
        else:
            room = active_rooms[meeting_id]

    if new_room is not None:
        await new_room.start()

    room.websockets.add(websocket)
    if room.idle_close_task and not room.idle_close_task.done():
        room.idle_close_task.cancel()
        try:
            await room.idle_close_task
        except asyncio.CancelledError:
            pass
        room.idle_close_task = None

    # Ping/Pong 태스크 시작 (#2 이슈 수정)
    ping_task = asyncio.create_task(ping_pong_handler(websocket, timeout=30))

    first_chunk_logged = False
    header_seen = False
    header_warned = False
    chunk_count = 0

    try:
        await websocket.send_json({"type": "config", "useAudioWorklet": bool(args.pcm_input)})

        while True:
            msg = await websocket.receive()
            data = None

            is_pcm_mode = bool(args.pcm_input)
            relative_time = None

            if "bytes" in msg:
                data = msg["bytes"]
            elif "text" in msg:
                try:
                    js = json.loads(msg["text"])

                    # pong 응답 처리 (#2 이슈 수정)
                    if js.get("type") == "pong":
                        continue

                    if "audio" in js:
                        data = base64.b64decode(js["audio"])
                        relative_time = js.get("relativeTime")
                    if js.get("isPcm"):
                        is_pcm_mode = True
                except Exception:
                    pass

            # relativeTime 설정 (첫 청크 기준)
            if relative_time is not None:
                try:
                    updated, drift = room.sync_base_relative_time(float(relative_time))
                    if updated:
                        if abs(drift) < 0.01:
                            logger.info(
                                "Base relativeTime synced to %.2f (stream=%.2f, ws=%.2f) for meeting %s",
                                room.base_relative_time,
                                room.current_stream_time,
                                float(relative_time),
                                meeting_id,
                            )
                        else:
                            logger.warning(
                                "Base relativeTime rebased by %.2fs -> %.2f (stream=%.2f, ws=%.2f) for meeting %s",
                                drift,
                                room.base_relative_time,
                                room.current_stream_time,
                                float(relative_time),
                                meeting_id,
                            )
                except (TypeError, ValueError):
                    pass

            if data:
                chunk_count += 1
                if not first_chunk_logged:
                    prefix = data[:16].hex()
                    logger.info("first chunk bytes=%d prefix(hex)=%s speaker=%s mode=%s",
                               len(data), prefix, speaker_id, "PCM" if is_pcm_mode else "WebM")
                    first_chunk_logged = True

                if is_pcm_mode:
                    logger.debug("PCM direct input bytes=%d speaker=%s", len(data), speaker_id)
                    async with room.lock:
                        room.audio_buffers[speaker_id].extend(data)
                else:
                    if not header_seen and data.startswith(b"\x1a\x45\xdf\xa3"):
                        header_seen = True
                        logger.info("EBML header detected in chunk #%d speaker=%s", chunk_count, speaker_id)
                    elif not header_seen and not header_warned and chunk_count >= 10:
                        logger.warning("EBML header not seen in first %d chunks (speaker=%s)", chunk_count, speaker_id)
                        header_warned = True
                    logger.debug("RX encoded bytes=%d speaker=%s", len(data), speaker_id)
                    decoder = await room.ensure_decoder(speaker_id)
                    if decoder:
                        await decoder.write_data(data)

    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.error("WebSocket error: %s", e)
    finally:
        # Ping 태스크 정리
        ping_task.cancel()
        try:
            await ping_task
        except asyncio.CancelledError:
            pass

        # 개별 사용자 리소스 정리 (rooms_lock과 분리)
        await room.stop_decoder(speaker_id)
        async with room.lock:
            if speaker_id in room.audio_buffers:
                del room.audio_buffers[speaker_id]

        # room 수준 정리 판단 (rooms_lock 내에서는 경량 작업만)
        should_schedule_cleanup = False
        async with rooms_lock:
            room.websockets.discard(websocket)

            if not room.websockets:
                is_meeting_active = False
                try:
                    if redis_manager.client and redis_manager.is_connected:
                        is_meeting_active = await redis_manager.client.sismember("meeting:active", meeting_id)
                except Exception as e:
                    logger.warning("Failed to check meeting:active status: %s", e)

                if is_meeting_active:
                    logger.info("All WebSockets disconnected but meeting %s is still active, keeping room", meeting_id)
                else:
                    should_schedule_cleanup = True

        # lock 밖에서 cleanup 스케줄링
        if should_schedule_cleanup:
            if room.idle_close_task and not room.idle_close_task.done():
                room.idle_close_task.cancel()
                try:
                    await room.idle_close_task
                except asyncio.CancelledError:
                    pass
            room.idle_close_task = asyncio.create_task(
                schedule_room_cleanup(meeting_id, ROOM_IDLE_GRACE_SEC)
            )
            logger.info(
                "All WebSockets disconnected for meeting %s. Scheduling cleanup in %.0fs",
                meeting_id,
                ROOM_IDLE_GRACE_SEC,
            )


def main():
    import uvicorn
    uvicorn.run("whisperlivekit.basic_server:app", host=args.host, port=args.port)


if __name__ == "__main__":
    main()
