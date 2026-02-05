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
import redis.asyncio as redis
from whisperlivekit.stt_stream_publisher import STTStreamPublisher
from whisperlivekit.ffmpeg_manager import FFmpegManager

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logging.getLogger().setLevel(logging.INFO)
logger = logging.getLogger(__name__)
logger.setLevel(logging.INFO)

args = parse_args()
transcription_engine = None
redis_client = None


class MappingPublisher(STTStreamPublisher):
    def __init__(self, redis_client, meeting_id, room_ref):
        super().__init__(redis_client, meeting_id, "mixed_output", maxlen=20000)
        self.room_ref = room_ref

    async def publish(self, response):
        if hasattr(response, "lines") and response.lines:
            # base_relative_time을 더해서 실제 회의 경과 시간으로 변환
            base_time = self.room_ref.base_relative_time or 0.0

            for seg in response.lines:
                text = getattr(seg, "text", None)
                if not text:
                    continue

                start = getattr(seg, "start", 0.0)
                end = getattr(seg, "end", 0.0)

                # 화자 감지 (내부 시간 기준)
                # pad_sec: 시간 범위 확장, fallback_sec: 가장 가까운 speaker 찾기 범위
                user_id = self.room_ref.get_speaker_at(start, end, pad_sec=0.5, fallback_sec=2.0)
                # seg.speaker = str(user_id) if user_id is not None else 0000  ## 여기도 unknown 수정

                # user_id가 없으면(None) '0'으로 만들지 말고, 그냥 전송하지 않고 건너뜁니다.
                if user_id is None:
                    continue 

                seg.speaker = str(user_id)

                # relativeTime 적용 (회의 시작 기준 시간으로 변환)
                seg.start = start + base_time
                seg.end = end + base_time

        await super().publish(response)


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
        self.base_relative_time = None  # 첫 청크 수신 시 설정됨

        self.is_active = True
        self.mixer_task = None
        self.process_task = None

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

    async def mixing_loop(self):
        chunk_sec = 0.1
        chunk_bytes = int(16000 * 2 * chunk_sec)
        chunk_samples = chunk_bytes // 2

        # [추가] 무음 데이터 미리 생성 (매번 생성하면 낭비)
        silence_bytes = b'\x00' * chunk_bytes
        
        while self.is_active:
            try:
                mixed_bytes = None
                wait_sec = chunk_sec
                async with self.lock:
                    if not self.audio_buffers:
                        # wait_sec = chunk_sec
                        # [수정] 버퍼가 비었어도 시간 축 유지를 위해 무음 처리가 필요할 수 있음
                        # 여기서는 mixed_bytes를 None으로 두고, 아래에서 처리하게 유도하거나
                        # 바로 silence_bytes를 할당할 수도 있습니다.
                        mixed_bytes = silence_bytes # 강제로 무음 할당
                        max_energy = 0.0 # 에너지는 0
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
                                mixed_bytes = mixed_pcm.tobytes()

                ######## 수정
                # if mixed_bytes:
                #     await self.processor.process_audio(mixed_bytes)
                #     wait_sec = chunk_sec
                
                if mixed_bytes:
                    # 조건: 에너지가 1000을 넘을 때만 '실제 오디오' 전송
                    if max_energy > 1000:
                        await self.processor.process_audio(mixed_bytes)
                    else:
                        # [중요] 에너지가 낮으면 '무음'을 전송하여 시간 축(Timestamp)을 유지함
                        # 무음은 VAD 단계에서 걸러지므로 Whisper 추론 연산(무거운 작업)은 돌지 않음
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
        if self.mixer_task:
            self.mixer_task.cancel()
        if self.process_task:
            self.process_task.cancel()
        for speaker_id in list(self.decoders.keys()):
            await self.stop_decoder(speaker_id)
        await self.processor.cleanup()
        logger.info("Room %s stopped", self.meeting_id)


active_rooms = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    global transcription_engine, redis_client

    redis_url = os.getenv("REDIS_URL")
    if redis_url:
        redis_client = redis.from_url(redis_url, decode_responses=True)
    else:
        redis_host = os.getenv("REDIS_HOST", "redis")
        redis_port = int(os.getenv("REDIS_PORT", "6379"))
        redis_client = redis.Redis(host=redis_host, port=redis_port, decode_responses=True)

    try:
        if await redis_client.ping():
            logger.info("Redis connection successful")
        else:
            logger.warning("Redis ping failed")
    except Exception as e:
        logger.error("Redis connection error: %s", e)

    transcription_engine = TranscriptionEngine(**vars(args))
    yield
    for r in list(active_rooms.values()):
        await r.stop()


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


@app.websocket("/asr")
async def websocket_endpoint(websocket: WebSocket):
    global transcription_engine, redis_client
    await websocket.accept()

    meeting_id = websocket.query_params.get("meeting_id", "default")
    speaker_id = websocket.query_params.get("speaker_id", 0000)

    logger.info("WebSocket opened. Meeting: %s, Speaker: %s", meeting_id, speaker_id)

    if redis_client is None:
        logger.error("Redis client is not initialized")
        await websocket.close(code=1011, reason="Redis not available")
        return

    if meeting_id not in active_rooms:
        room = MeetingRoom(meeting_id, transcription_engine, redis_client)
        active_rooms[meeting_id] = room
        await room.start()

    room = active_rooms[meeting_id]
    room.websockets.add(websocket)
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
                # 바이너리 직접 전송 (PCM 모드에서만 사용)
                data = msg["bytes"]
            elif "text" in msg:
                try:
                    js = json.loads(msg["text"])
                    if "audio" in js:
                        data = base64.b64decode(js["audio"])
                        # relativeTime 추출 (회의 시작 후 경과 초)
                        relative_time = js.get("relativeTime", 0)
                    # PCM 모드에서도 JSON으로 받을 수 있음 (isPcm 필드로 구분)
                    if js.get("isPcm"):
                        is_pcm_mode = True
                except Exception:
                    pass

            # relativeTime 설정 (첫 청크 기준)
            if relative_time is not None and room.base_relative_time is None:
                room.base_relative_time = float(relative_time)
                logger.info("Base relativeTime set to %.2f for meeting %s", room.base_relative_time, meeting_id)

            if data:
                chunk_count += 1
                if not first_chunk_logged:
                    prefix = data[:16].hex()
                    logger.info("first chunk bytes=%d prefix(hex)=%s speaker=%s mode=%s",
                               len(data), prefix, speaker_id, "PCM" if is_pcm_mode else "WebM")
                    first_chunk_logged = True

                if is_pcm_mode:
                    # PCM 모드: FFmpeg 없이 직접 audio_buffers에 추가
                    logger.debug("PCM direct input bytes=%d speaker=%s", len(data), speaker_id)
                    async with room.lock:
                        room.audio_buffers[speaker_id].extend(data)
                else:
                    # WebM 모드: FFmpeg로 디코딩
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
    uvicorn.run("whisperlivekit.basic_server:app", host=args.host, port=args.port)


if __name__ == "__main__":
    main()
