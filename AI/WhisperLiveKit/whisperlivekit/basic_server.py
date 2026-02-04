import asyncio
import logging
import json
import base64
import numpy as np
import collections
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

from whisperlivekit import (AudioProcessor, TranscriptionEngine,
                            get_inline_ui_html, parse_args)
import os
from whisperlivekit.redis_client import RedisClient
from whisperlivekit.stt_stream_publisher import STTStreamPublisher
from whisperlivekit.ffmpeg_manager import FFmpegManager

# 로깅 설정
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

args = parse_args()
transcription_engine = None
redis_client = None

# -------------------------------------------------------------------
# [Custom Publisher] STT 결과의 speaker 필드를 '추적된 ID'로 교체
# -------------------------------------------------------------------
class MappingPublisher(STTStreamPublisher):
    def __init__(self, redis_client, meeting_id, room_ref):
        super().__init__(redis_client, meeting_id, "mixed_output", maxlen=20000)
        self.room_ref = room_ref

    async def publish(self, response):
        # Map STT segments to real user IDs based on speaker_history.
        if hasattr(response, "lines") and response.lines:
            for seg in response.lines:
                text = getattr(seg, "text", None)
                if not text:
                    continue

                start = getattr(seg, "start", 0.0)
                end = getattr(seg, "end", 0.0)

                user_id = self.room_ref.get_speaker_at(start, end, pad_sec=0.15, fallback_sec=0.4)
                seg.speaker = str(user_id) if user_id is not None else "unknown"

        await super().publish(response)

# -------------------------------------------------------------------
# [핵심] 믹싱 & 화자 추적 방(Room)
# -------------------------------------------------------------------
class MeetingRoom:
    def __init__(self, meeting_id, engine, redis_cli):
        self.meeting_id = meeting_id
        # 커스텀 Publisher 연결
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
        
        # 화자 기록: (start_time, end_time, user_id)
        self.speaker_history = collections.deque(maxlen=2000)
        self.current_stream_time = 0.0
        
        self.is_active = True
        self.mixer_task = None
        self.process_task = None

    async def start(self):
        # STT 프로세서 시작
        generator = await self.processor.create_tasks()
        # [수정] 결과를 브로드캐스트하는 태스크 시작
        self.process_task = asyncio.create_task(self.consume_generator(generator))
        # 믹싱 루프 시작
        self.mixer_task = asyncio.create_task(self.mixing_loop())
        logger.info(f"🚀 Room {self.meeting_id} started.")

    async def consume_generator(self, generator):
        """Drain processor results so Redis publishing can run; no websocket broadcast."""
        try:
            async for _ in generator:
                pass
        except Exception as e:
            logger.error(f"Generator drain error: {e}")

    async def _decoder_reader_loop(self, speaker_id, decoder):
        """Read PCM from per-user FFmpeg decoder and append to audio_buffers."""
        chunk_bytes = int(16000 * 2 * 0.1)  # 100ms @ 16kHz mono s16le
        try:
            while self.is_active and self.decoders.get(speaker_id) is decoder:
                data = await decoder.read_data(chunk_bytes)
                if not data:
                    await asyncio.sleep(0.01)
                    continue
                async with self.lock:
                    self.audio_buffers[speaker_id].extend(data)
        except Exception as e:
            logger.error(f"Decoder reader error (speaker={speaker_id}): {e}")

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

    async def mixing_loop(self):
        """0.1초 단위로 오디오 믹싱 + Dominant Speaker 기록"""
        chunk_sec = 0.1
        chunk_bytes = int(16000 * 2 * chunk_sec) # 3200 bytes
        chunk_samples = chunk_bytes // 2

        while self.is_active:
            try:
                mixed_bytes = None
                wait_sec = chunk_sec
                async with self.lock:
                    if not self.audio_buffers:
                        wait_sec = chunk_sec
                    else:
                        max_len = max(len(b) for b in self.audio_buffers.values())
                        if max_len < chunk_bytes:
                            wait_sec = 0.01
                        else:
                            mixed_pcm = np.zeros(chunk_samples, dtype=np.int32)
                            max_energy = 0.0
                            dominant_user = None
                            mixed_any = False

                            for user_id, buf in list(self.audio_buffers.items()):
                                buf_len = len(buf)
                                if buf_len <= 0:
                                    continue

                                # Ensure even byte alignment for int16.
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
                                    logger.warning(
                                        "Invalid PCM buffer from user %s (len=%s). Dropping %s bytes.",
                                        user_id,
                                        buf_len,
                                        take,
                                    )
                                    del buf[:take]
                                    continue

                                mixed_any = True
                                energy = float(np.sum(np.abs(pcm_data)))
                                if energy > max_energy:
                                    max_energy = energy
                                    dominant_user = user_id

                                mixed_pcm[:pcm_data.size] += pcm_data
                                del buf[:take]

                            if mixed_any:
                                if dominant_user and max_energy > 1000:
                                    seg_start = self.current_stream_time
                                    seg_end = seg_start + chunk_sec
                                    self.speaker_history.append((seg_start, seg_end, dominant_user))

                                self.current_stream_time += chunk_sec

                                mixed_pcm = np.clip(mixed_pcm, -32768, 32767).astype(np.int16)
                                rms = float(np.sqrt(np.mean((mixed_pcm.astype(np.float32) / 32768.0) ** 2)))
                                logger.info("MIX rms=%.5f dominant=%s", rms, dominant_user)
                                mixed_bytes = mixed_pcm.tobytes()

                if mixed_bytes:
                    await self.processor.process_audio(mixed_bytes)
                    wait_sec = chunk_sec

                await asyncio.sleep(wait_sec)
            except Exception as e:
                logger.error(f"Mixing error: {e}")
                await asyncio.sleep(1)

    def get_speaker_at(self, start, end, pad_sec: float = 0.0, fallback_sec: float = 0.0):
        """Find dominant speaker for a time range using overlap, with optional padding/fallback."""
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
                if nearest_dist is None or dist < nearest_dist:
                    nearest_dist = dist
                    nearest_user = user

        if candidates:
            return max(candidates, key=candidates.get)

        if fallback_sec > 0 and nearest_dist is not None and nearest_dist <= fallback_sec:
            return nearest_user

        return None

    async def stop(self):
        self.is_active = False
        if self.mixer_task: self.mixer_task.cancel()
        if self.process_task: self.process_task.cancel()
        for speaker_id in list(self.decoders.keys()):
            await self.stop_decoder(speaker_id)
        await self.processor.cleanup()
        logger.info(f"🛑 Room {self.meeting_id} stopped.")

# -------------------------------------------------------------------
# FastAPI
# -------------------------------------------------------------------
active_rooms = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    global transcription_engine, redis_client
    
    # [로그 추가] 시작 알림
    logger.info("🔥 [Start] 서버 초기화를 시작합니다... (모델 로딩에 시간이 걸릴 수 있습니다)")

    redis_host = os.getenv("REDIS_HOST", "redis")
    redis_client = RedisClient(host=redis_host, port=6379)
    
    # [로그 추가] 엔진 로딩 직전
    logger.info("⏳ [Loading] Whisper 모델을 GPU 메모리에 올리는 중입니다...")
    
    transcription_engine = TranscriptionEngine(**vars(args))
    
    # [로그 추가] 완료 알림
    logger.info("✅ [Ready] 모델 로딩 완료! 서버가 클라이언트 연결을 기다립니다.")
    
    yield
    for r in active_rooms.values(): await r.stop()

app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# [UI 엔드포인트 유지]
@app.get("/")
async def get():
    return HTMLResponse(get_inline_ui_html())

@app.websocket("/asr")
async def websocket_endpoint(websocket: WebSocket):
    global transcription_engine, redis_client
    await websocket.accept()

    meeting_id = websocket.query_params.get("meeting_id", "default")
    speaker_id = websocket.query_params.get("speaker_id", "unknown")

    logger.info(f"WebSocket connection opened. Meeting: {meeting_id}, Speaker: {speaker_id}")

    if meeting_id not in active_rooms:
        room = MeetingRoom(meeting_id, transcription_engine, redis_client)
        active_rooms[meeting_id] = room
        await room.start()
    
    room = active_rooms[meeting_id]
    room.websockets.add(websocket)

    try:
        await websocket.send_json({"type": "config", "useAudioWorklet": bool(args.pcm_input)})
        
        while True:
            msg = await websocket.receive()
            data = None
            
            if "bytes" in msg:
                data = msg["bytes"]
            elif "text" in msg:
                try:
                    js = json.loads(msg["text"])
                    if "audio" in js: data = base64.b64decode(js["audio"])
                except: pass
            
            if data and len(data) > 0:
                logger.info("RX encoded bytes=%d speaker=%s", len(data), speaker_id)
                decoder = await room.ensure_decoder(speaker_id)
                if decoder:
                    await decoder.write_data(data)

    except WebSocketDisconnect:
        pass
    finally:
        room.websockets.discard(websocket)
        await room.stop_decoder(speaker_id)
        async with room.lock:
            if speaker_id in room.audio_buffers:
                del room.audio_buffers[speaker_id]
        if not room.websockets:
            await room.stop()
            if meeting_id in active_rooms:
                del active_rooms[meeting_id]

def main():
    import uvicorn
    # 외부 접속 허용을 위해 host="0.0.0.0" 명시
    uvicorn.run("whisperlivekit.basic_server:app", host=args.host, port=args.port)

if __name__ == "__main__":
    main()
