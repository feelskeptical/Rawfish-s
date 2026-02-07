import asyncio
import logging
import traceback
import zlib
import re
from time import time
from typing import Any, AsyncGenerator, List, Optional, Union
from collections import Counter

import numpy as np

from whisperlivekit.core import (TranscriptionEngine,
                                 online_diarization_factory, online_factory,
                                 online_translation_factory)
from whisperlivekit.ffmpeg_manager import FFmpegManager, FFmpegState
from whisperlivekit.silero_vad_iterator import FixedVADIterator, OnnxWrapper, load_jit_vad
from whisperlivekit.timed_objects import (ASRToken, ChangeSpeaker, FrontData,
                                          Segment, Silence, State, Transcript)
from whisperlivekit.tokens_alignment import TokensAlignment
from whisperlivekit.stt_stream_publisher import STTStreamPublisher

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)
logger.setLevel(logging.DEBUG)

SENTINEL = object()
MIN_DURATION_REAL_SILENCE = 5
MAX_ALLOWED_LAG_SECONDS = 5.0  # 지연 허용 시간 (5초)
SILENCE_HANGOVER_SEC = 0.4
SILENCE_FORCE_FLUSH_SEC = 0.8
WATCHDOG_LOG_THROTTLE_SEC = 1.0

async def get_all_from_queue(queue: asyncio.Queue) -> Union[object, Silence, np.ndarray, List[Any]]:
    items: List[Any] = []

    if queue.empty():
        first_item = await queue.get()
    else:
        first_item = queue.get_nowait()
        
    queue.task_done()
    
    if first_item is SENTINEL:
        return first_item
    if isinstance(first_item, Silence):
        return first_item
    items.append(first_item)

    while True:
        try:
            if queue.empty():
                break
            next_item = queue.get_nowait()
            if next_item is SENTINEL:
                queue.task_done()
                return SENTINEL
            if isinstance(next_item, Silence):
                queue.task_done()
                return next_item
            items.append(next_item)
            queue.task_done()
        except asyncio.QueueEmpty:
            break
            
    if not items:
        return None
        
    if isinstance(items[0], np.ndarray):
        return np.concatenate(items)
    else:
        return items

class AudioProcessor:
    def __init__(self, stream_publisher=None, **kwargs: Any) -> None:
        if 'transcription_engine' in kwargs and isinstance(kwargs['transcription_engine'], TranscriptionEngine):
            models = kwargs['transcription_engine']
        else:
            models = TranscriptionEngine(**kwargs)

        self.args = models.args
        self.sample_rate = 16000
        self.channels = 1
        self.samples_per_sec = int(self.sample_rate * self.args.min_chunk_size)
        self.bytes_per_sample = 2
        self.bytes_per_sec = self.samples_per_sec * self.bytes_per_sample
        self.max_bytes_per_sec = 32000 * 5
        self.is_pcm_input = self.args.pcm_input

        self.is_stopping: bool = False
        self.current_silence: Optional[Silence] = None
        self.state: State = State()
        self.lock: asyncio.Lock = asyncio.Lock()
        self.sep: str = " "
        self.last_response_content: FrontData = FrontData()
        self._last_results_log_ts: float = 0.0
        self._last_results_log_key: Optional[tuple] = None
        self.results_log_throttle_sec: float = 1.0

        self.tokens_alignment: TokensAlignment = TokensAlignment(self.state, self.args, self.sep)
        self.beg_loop: Optional[float] = None

        self.asr: Any = models.asr
        self.vac: Optional[FixedVADIterator] = None
        self.stream_publisher = stream_publisher # [수정]추가함

        if self.args.vac:
            if models.vac_session is not None:
                vac_model = OnnxWrapper(session=models.vac_session)
                self.vac = FixedVADIterator(vac_model)
            else:
                self.vac = FixedVADIterator(load_jit_vad())
        self.ffmpeg_manager: Optional[FFmpegManager] = None
        self.ffmpeg_reader_task: Optional[asyncio.Task] = None
        self._ffmpeg_error: Optional[str] = None

        if not self.is_pcm_input:
            self.ffmpeg_manager = FFmpegManager(
                sample_rate=self.sample_rate,
                channels=self.channels
            )
            async def handle_ffmpeg_error(error_type: str):
                logger.error(f"FFmpeg error: {error_type}")
                self._ffmpeg_error = error_type
            self.ffmpeg_manager.on_error_callback = handle_ffmpeg_error

        self.transcription_queue: Optional[asyncio.Queue] = asyncio.Queue(maxsize=200) if self.args.transcription else None
        self.diarization_queue: Optional[asyncio.Queue] = asyncio.Queue(maxsize=200) if self.args.diarization else None
        self.translation_queue: Optional[asyncio.Queue] = asyncio.Queue(maxsize=200) if self.args.target_language else None
        self.pcm_buffer: bytearray = bytearray()
        self.total_pcm_samples: int = 0
        self.silence_hangover_sec: float = SILENCE_HANGOVER_SEC
        self._pending_silence_start_sample: Optional[int] = None
        self.silence_force_flush_sec: float = SILENCE_FORCE_FLUSH_SEC
        self._silence_force_flush_deadline: Optional[float] = None
        self._silence_force_flush_sent: bool = False
        self._last_watchdog_log_ts: float = 0.0
        self.transcription_task: Optional[asyncio.Task] = None
        self.diarization_task: Optional[asyncio.Task] = None
        self.translation_task: Optional[asyncio.Task] = None
        self.watchdog_task: Optional[asyncio.Task] = None
        self.all_tasks_for_cleanup: List[asyncio.Task] = []

        self.transcription: Optional[Any] = None
        self.translation: Optional[Any] = None
        self.diarization: Optional[Any] = None

        if self.args.transcription:
            self.transcription = online_factory(self.args, models.asr)
            self.sep = self.transcription.asr.sep
        if self.args.diarization:
            self.diarization = online_diarization_factory(self.args, models.diarization_model)
        if models.translation_model:
            self.translation = online_translation_factory(self.args, models.translation_model)

    async def _push_silence_event(self) -> None:
        if self.transcription_queue:
            await self.transcription_queue.put(self.current_silence)
        if self.args.diarization and self.diarization_queue:
            await self.diarization_queue.put(self.current_silence)
        if self.translation_queue:
            await self.translation_queue.put(self.current_silence)

    async def _begin_silence(self) -> None:
        if self.current_silence:
            return
        self._pending_silence_start_sample = None
        now = time() - self.beg_loop
        self.current_silence = Silence(is_starting=True, start=now)
        self._silence_force_flush_deadline = now + self.silence_force_flush_sec
        self._silence_force_flush_sent = False
        await self._push_silence_event()

    async def _end_silence(self) -> None:
        if not self.current_silence:
            return
        now = time() - self.beg_loop
        self.current_silence.end = now
        self.current_silence.is_starting=False
        self.current_silence.has_ended=True
        self.current_silence.compute_duration()
        if self.current_silence.duration > MIN_DURATION_REAL_SILENCE:
            self.state.new_tokens.append(self.current_silence)
        await self._push_silence_event()
        self.current_silence = None
        self._silence_force_flush_deadline = None
        self._silence_force_flush_sent = False

    async def _enqueue_active_audio(self, pcm_chunk: np.ndarray) -> None:
        if pcm_chunk is None or pcm_chunk.size == 0:
            return
        if self.transcription_queue:
            await self.transcription_queue.put(pcm_chunk.copy())
        if self.args.diarization and self.diarization_queue:
            await self.diarization_queue.put(pcm_chunk.copy())

    def _slice_before_silence(self, pcm_array: np.ndarray, chunk_sample_start: int, silence_sample: Optional[int]) -> Optional[np.ndarray]:
        if silence_sample is None:
            return None
        relative_index = int(silence_sample - chunk_sample_start)
        if relative_index <= 0:
            return None
        split_index = min(relative_index, len(pcm_array))
        if split_index <= 0:
            return None
        return pcm_array[:split_index]

    def convert_pcm_to_float(self, pcm_buffer: Union[bytes, bytearray]) -> np.ndarray:
        return np.frombuffer(pcm_buffer, dtype=np.int16).astype(np.float32) / 32768.0

    async def get_current_state(self) -> State:
        async with self.lock:
            current_time = time()
            remaining_transcription = 0
            if self.state.end_buffer > 0:
                remaining_transcription = max(0, round(current_time - self.beg_loop - self.state.end_buffer, 1))
            remaining_diarization = 0
            if self.state.tokens:
                latest_end = max(self.state.end_buffer, self.state.tokens[-1].end if self.state.tokens else 0)
                remaining_diarization = max(0, round(latest_end - self.state.end_attributed_speaker, 1))
            self.state.remaining_time_transcription = remaining_transcription
            self.state.remaining_time_diarization = remaining_diarization
            return self.state

    async def ffmpeg_stdout_reader(self) -> None:
        beg = time()
        while True:
            try:
                if self.is_stopping:
                    break
                state = await self.ffmpeg_manager.get_state() if self.ffmpeg_manager else FFmpegState.STOPPED
                if state == FFmpegState.FAILED or state == FFmpegState.STOPPED:
                    break
                elif state != FFmpegState.RUNNING:
                    await asyncio.sleep(0.1)
                    continue
                current_time = time()
                elapsed_time = max(0.0, current_time - beg)
                buffer_size = max(int(32000 * elapsed_time), 4096)
                beg = current_time
                chunk = await self.ffmpeg_manager.read_data(buffer_size)
                if not chunk:
                    await asyncio.sleep(0.05)
                    continue
                self.pcm_buffer.extend(chunk)
                await self.handle_pcm_data()
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.warning(f"Exception in ffmpeg_stdout_reader: {e}")
                await asyncio.sleep(0.2)
        if self.transcription_queue:
            await self.transcription_queue.put(SENTINEL)
        if self.diarization:
            await self.diarization_queue.put(SENTINEL)
        if self.translation:
            await self.translation_queue.put(SENTINEL)

    # [반복 감지 로직]
    # def _is_repetitive(self, tokens: List[Any]) -> bool:
    #     if not tokens:
    #         return False
        
    #     text = "".join([t.text for t in tokens if hasattr(t, 'text')]).strip()
    #     if len(text) < 15:
    #         return False
            
    #     # 1. zlib 압축률 체크 (임계값 0.6)
    #     encoded_text = text.encode('utf-8')
    #     compressed = zlib.compress(encoded_text)
    #     compression_ratio = len(compressed) / len(encoded_text)
        
    #     if compression_ratio < 0.6:
    #         logger.warning(f"[Repetition Detector] High compression detected (Ratio: {compression_ratio:.2f}). Hallucination?")
    #         return True

    #     # 2. 구절 반복 체크
    #     n = len(text)
    #     for length in range(10, n // 2 + 1):
    #         suffix = text[-length:]
    #         pre_suffix = text[-2*length:-length]
    #         if suffix == pre_suffix:
    #             logger.warning(f"[Repetition Detector] Phrase repetition detected: '{suffix}'")
    #             return True
                
    #     return False

    ###3 수정 추가
    def _is_repetitive(self, tokens: List[Any]) -> bool:
        if not tokens:
            return False
        
        text = "".join([t.text for t in tokens if hasattr(t, 'text')]).strip()

        # 0. Short-phrase repetition across consecutive updates (handles tiny segments)
        normalized = re.sub(r"\s+", " ", text).strip()
        if not hasattr(self, "_repeat_guard_text"):
            self._repeat_guard_text = None
            self._repeat_guard_hits = 0
        if 2 <= len(normalized) <= 20:
            if normalized == self._repeat_guard_text:
                self._repeat_guard_hits += 1
            else:
                self._repeat_guard_text = normalized
                self._repeat_guard_hits = 1
            if self._repeat_guard_hits >= 3:
                logger.warning(f"[Repetition Detector] Short phrase repeated consecutively: '{normalized}'")
                return True
        else:
            self._repeat_guard_text = None
            self._repeat_guard_hits = 0

        if len(text) < 5: # 너무 짧으면 검사 패스
            return False

        # 1. [신규] 단순 단어/구절 반복 감지 (예: "나갔습니다 나갔습니다")
        # 공백으로 나누어 단어 리스트 생성
        words = text.split()
        if len(words) >= 4:
            # 마지막 4개 단어 중 3개가 같다면 반복으로 간주
            # 예: "진짜 진짜 진짜 진짜"
            if len(set(words[-4:])) == 1:
                logger.warning(f"[Repetition Detector] Same word repeated 4+ times: '{words[-1]}'")
                return True
            
            # 2음절 이상 반복 체크 (예: "나갔습니다 나갔습니다")
            # 문장 전체에서 같은 단어가 과도하게(50% 이상) 많은지 체크
            counts = Counter(words)
            most_common_word, count = counts.most_common(1)[0]
            if len(words) > 6 and (count / len(words)) > 0.5:
                logger.warning(f"[Repetition Detector] High word frequency ({most_common_word}): {count}/{len(words)}")
                return True

        # 2. [기존] zlib 압축률 체크 (긴 문장 반복용)
        encoded_text = text.encode('utf-8')
        compressed = zlib.compress(encoded_text)
        compression_ratio = len(compressed) / len(encoded_text)
        
        # 임계값 0.7로 상향 (조금만 반복되어도 잡히게)
        if compression_ratio < 0.7 and len(text) > 15:
            logger.warning(f"[Repetition Detector] High compression detected (Ratio: {compression_ratio:.2f}). Hallucination?")
            return True

        # 3. [기존] Suffix 반복 체크
        n = len(text)
        for length in range(5, n // 2 + 1): # 5글자 이상 패턴 검사
            suffix = text[-length:]
            pre_suffix = text[-2*length:-length]
            if suffix == pre_suffix:
                logger.warning(f"[Repetition Detector] Phrase repetition detected: '{suffix}'")
                return True

        # 4. Tail pattern repetition without spaces (e.g., "되겠다봐요" * N)
        compact = re.sub(r"\s+", "", text)
        max_pattern = min(12, len(compact) // 3)
        for length in range(2, max_pattern + 1):
            pattern = compact[-length:]
            if compact.endswith(pattern * 3):
                logger.warning(f"[Repetition Detector] Tail pattern repeated 3+ times: '{pattern}'")
                return True
                
        return False
    
    
    async def transcription_processor(self) -> None:
        cumulative_pcm_duration_stream_time = 0.0

        while True:
            try:
                # 1) Watchdog lag metric based on stream progress (not wall clock).
                # This avoids false alarms during silence that can drop valid tail words.
                received_stream_time = self.total_pcm_samples / self.sample_rate
                effective_processed_upto = self.state.end_buffer
                if self.current_silence and self.beg_loop:
                    effective_processed_upto = max(
                        effective_processed_upto,
                        time() - self.beg_loop,
                    )
                lag_for_watchdog = max(0.0, received_stream_time - effective_processed_upto)

                if lag_for_watchdog > MAX_ALLOWED_LAG_SECONDS:
                    now_ts = time()
                    if now_ts - self._last_watchdog_log_ts >= WATCHDOG_LOG_THROTTLE_SEC:
                        queue_depth = self.transcription_queue.qsize() if self.transcription_queue else 0
                        logger.warning(
                            "[Watchdog] Backlog %.2fs (queue=%d). Keeping queue to avoid transcript loss.",
                            lag_for_watchdog,
                            queue_depth,
                        )
                        self._last_watchdog_log_ts = now_ts

                item = await get_all_from_queue(self.transcription_queue)
                if item is SENTINEL:
                    break

                # [로그 복구 완료] 실시간 상태 로그 생성
                asr_internal_buffer_duration_s = 0.0
                if self.transcription and hasattr(self.transcription, 'audio_buffer'):
                     asr_internal_buffer_duration_s = len(self.transcription.audio_buffer) / self.transcription.SAMPLING_RATE
                
                asr_processing_logs = f"internal_buffer={asr_internal_buffer_duration_s:.2f}s | lag={lag_for_watchdog:.2f}s |"
                
                stream_time_end_of_current_pcm = cumulative_pcm_duration_stream_time
                new_tokens = []
                current_audio_processed_upto = self.state.end_buffer

                if isinstance(item, Silence):
                    if item.is_starting:
                        new_tokens, current_audio_processed_upto = await asyncio.to_thread(self.transcription.start_silence)
                        asr_processing_logs += f" + Silence starting"
                    if item.has_ended:
                        asr_processing_logs += f" + Silence of = {item.duration:.2f}s"
                        cumulative_pcm_duration_stream_time += item.duration
                        current_audio_processed_upto = cumulative_pcm_duration_stream_time
                        self.transcription.end_silence(item.duration, self.state.tokens[-1].end if self.state.tokens else 0)
                    
                    # [로그 출력]
                    logger.info(asr_processing_logs)
                    
                    new_tokens = new_tokens or []
                    current_audio_processed_upto = max(current_audio_processed_upto, stream_time_end_of_current_pcm)
                elif isinstance(item, ChangeSpeaker):
                    self.transcription.new_speaker(item)
                    continue
                elif isinstance(item, np.ndarray):
                    pcm_array = item
                    
                    # [로그 출력]
                    logger.info(asr_processing_logs)
                    
                    cumulative_pcm_duration_stream_time += len(pcm_array) / self.sample_rate
                    stream_time_end_of_current_pcm = cumulative_pcm_duration_stream_time
                    self.transcription.insert_audio_chunk(pcm_array, stream_time_end_of_current_pcm)
                    new_tokens, current_audio_processed_upto = await asyncio.to_thread(self.transcription.process_iter)
                    new_tokens = new_tokens or []

                # 2. 반복 감지 및 차단
                if self._is_repetitive(new_tokens):
                    logger.warning("[Repetition Detector] Hallucination loop detected! Discarding result and inserting silence.")
                    new_tokens = [] # 텍스트 버림
                    if self.transcription:
                        # 여기서도 침묵을 주입하여 모델이 반복에서 빠져나오도록 유도
                        silence_chunk = np.zeros(int(self.sample_rate * 0.5), dtype=np.float32)
                        self.transcription.insert_audio_chunk(silence_chunk, cumulative_pcm_duration_stream_time)

                _buffer_transcript = self.transcription.get_buffer()
                buffer_text = _buffer_transcript.text

                if new_tokens:
                    validated_text = self.sep.join([t.text for t in new_tokens])
                    if buffer_text.startswith(validated_text):
                        _buffer_transcript.text = buffer_text[len(validated_text):].lstrip()

                candidate_end_times = [self.state.end_buffer]
                if new_tokens:
                    candidate_end_times.append(new_tokens[-1].end)
                if _buffer_transcript.end is not None:
                    candidate_end_times.append(_buffer_transcript.end)
                candidate_end_times.append(current_audio_processed_upto)

                async with self.lock:
                    self.state.tokens.extend(new_tokens)
                    self.state.buffer_transcription = _buffer_transcript
                    self.state.end_buffer = max(candidate_end_times)
                    self.state.new_tokens.extend(new_tokens)
                    self.state.new_tokens_buffer = _buffer_transcript

                if self.translation_queue:
                    for token in new_tokens:
                        await self.translation_queue.put(token)
            except Exception as e:
                logger.warning(f"Exception in transcription_processor: {e}")
                pass

        if self.is_stopping:
            if self.diarization_queue:
                await self.diarization_queue.put(SENTINEL)
            if self.translation_queue:
                await self.translation_queue.put(SENTINEL)
        logger.info("Transcription processor task finished.")

    async def diarization_processor(self) -> None:
        while True:
            try:
                item = await get_all_from_queue(self.diarization_queue)
                if item is SENTINEL:
                    break
                elif type(item) is Silence:
                    if item.has_ended:
                        self.diarization.insert_silence(item.duration)
                    continue
                self.diarization.insert_audio_chunk(item)
                diarization_segments = await self.diarization.diarize()
                diar_end = 0.0
                if diarization_segments:
                    diar_end = max(getattr(s, "end", 0.0) for s in diarization_segments)
                async with self.lock:
                    self.state.new_diarization = diarization_segments
                    self.state.end_attributed_speaker = max(self.state.end_attributed_speaker, diar_end)
            except Exception as e:
                logger.warning(f"Exception in diarization_processor: {e}")

    async def translation_processor(self) -> None:
        while True:
            try:
                item = await get_all_from_queue(self.translation_queue)
                if item is SENTINEL:
                    break
                elif type(item) is Silence:
                    if item.is_starting:
                        new_translation, new_translation_buffer = self.translation.validate_buffer_and_reset()
                    if item.has_ended:
                        self.translation.insert_silence(item.duration)
                        continue
                elif isinstance(item, ChangeSpeaker):
                    new_translation, new_translation_buffer = self.translation.validate_buffer_and_reset()
                    pass
                else:
                    self.translation.insert_tokens(item)
                    new_translation, new_translation_buffer = await asyncio.to_thread(self.translation.process)
                async with self.lock:
                    self.state.new_translation.append(new_translation)
                    self.state.new_translation_buffer = new_translation_buffer
            except Exception as e:
                logger.warning(f"Exception in translation_processor: {e}")

    async def results_formatter(self) -> AsyncGenerator[FrontData, None]:
        while True:
            try:
                if self._ffmpeg_error:
                    yield FrontData(status="error", error=f"FFmpeg error: {self._ffmpeg_error}")
                    self._ffmpeg_error = None
                    await asyncio.sleep(1)
                    continue

                self.tokens_alignment.update()
                lines, buffer_diarization_text, buffer_translation_text = self.tokens_alignment.get_lines(
                    diarization=self.args.diarization,
                    translation=bool(self.translation),
                    current_silence=self.current_silence
                )
                state = await self.get_current_state()
                buffer_transcription_text = state.buffer_transcription.text if state.buffer_transcription else ''
                response_status = "active_transcription"
                if not lines and not buffer_transcription_text and not buffer_diarization_text:
                    response_status = "no_audio_detected"

                response = FrontData(
                    status=response_status,
                    lines=lines,
                    buffer_transcription=buffer_transcription_text,
                    buffer_diarization=buffer_diarization_text,
                    buffer_translation=buffer_translation_text,
                    remaining_time_transcription=state.remaining_time_transcription,
                    remaining_time_diarization=state.remaining_time_diarization if self.args.diarization else 0
                )

                log_key = (len(response.lines), response.status)
                now = time()
                if (
                    self._last_results_log_key != log_key
                    or now - self._last_results_log_ts >= self.results_log_throttle_sec
                ):
                    logger.info(
                        "results_formatter lines=%d status=%s",
                        len(response.lines),
                        response.status,
                    )
                    self._last_results_log_ts = now
                    self._last_results_log_key = log_key

                if response != self.last_response_content:
                    # [수정] 생성자에 publisher 주입
                    if self.stream_publisher:
                        await self.stream_publisher.publish(response)
                    yield response
                    self.last_response_content = response

                if self.is_stopping and self._processing_tasks_done():
                    return
                await asyncio.sleep(0.05)
            except Exception as e:
                logger.warning(f"Exception in results_formatter: {e}")
                await asyncio.sleep(0.5)

    async def create_tasks(self) -> AsyncGenerator[FrontData, None]:
        self.all_tasks_for_cleanup = []
        processing_tasks_for_watchdog: List[asyncio.Task] = []

        if self.stream_publisher and hasattr(self.stream_publisher, "start_auto_tick"):
            try:
                self.stream_publisher.start_auto_tick()
            except Exception as e:
                logger.warning(f"Failed to start stream publisher auto-tick: {e}")

        if not self.is_pcm_input:
            success = await self.ffmpeg_manager.start()
            if not success:
                logger.error("Failed to start FFmpeg manager")
                async def error_generator() -> AsyncGenerator[FrontData, None]:
                    yield FrontData(status="error", error="FFmpeg failed to start.")
                return error_generator()
            self.ffmpeg_reader_task = asyncio.create_task(self.ffmpeg_stdout_reader())
            self.all_tasks_for_cleanup.append(self.ffmpeg_reader_task)
            processing_tasks_for_watchdog.append(self.ffmpeg_reader_task)

        if self.transcription:
            self.transcription_task = asyncio.create_task(self.transcription_processor())
            self.all_tasks_for_cleanup.append(self.transcription_task)
            processing_tasks_for_watchdog.append(self.transcription_task)

        if self.diarization:
            self.diarization_task = asyncio.create_task(self.diarization_processor())
            self.all_tasks_for_cleanup.append(self.diarization_task)
            processing_tasks_for_watchdog.append(self.diarization_task)

        if self.translation:
            self.translation_task = asyncio.create_task(self.translation_processor())
            self.all_tasks_for_cleanup.append(self.translation_task)
            processing_tasks_for_watchdog.append(self.translation_task)

        self.watchdog_task = asyncio.create_task(self.watchdog(processing_tasks_for_watchdog))
        self.all_tasks_for_cleanup.append(self.watchdog_task)
        return self.results_formatter()

    async def watchdog(self, tasks_to_monitor: List[asyncio.Task]) -> None:
        tasks_remaining: List[asyncio.Task] = [task for task in tasks_to_monitor if task]
        while True:
            try:
                if not tasks_remaining:
                    return
                await asyncio.sleep(10)
                for i, task in enumerate(list(tasks_remaining)):
                    if task.done():
                        tasks_remaining.remove(task)
            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Error in watchdog task: {e}")

    async def cleanup(self) -> None:
        logger.info("Starting cleanup.")
        self.is_stopping = True

        # Stop ffmpeg first so no additional bytes are appended while draining tail PCM.
        if not self.is_pcm_input and self.ffmpeg_manager:
            try:
                await self.ffmpeg_manager.stop()
            except Exception:
                pass

        # Force-process leftover short PCM tail that did not meet min chunk size.
        if self.pcm_buffer:
            try:
                await self.handle_pcm_data(force=True)
            except Exception as e:
                logger.warning(f"Failed to flush tail PCM in cleanup: {e}")

        # Trigger one last is_last-style flush on active speech before shutdown.
        if self.beg_loop and self.transcription_queue and not self.current_silence:
            try:
                await self._begin_silence()
            except Exception as e:
                logger.warning(f"Failed to trigger final silence flush: {e}")

        # Ask workers to finish gracefully first.
        if self.transcription_queue:
            await self.transcription_queue.put(SENTINEL)
        if self.diarization_queue:
            await self.diarization_queue.put(SENTINEL)
        if self.translation_queue:
            await self.translation_queue.put(SENTINEL)

        graceful_tasks = [
            self.transcription_task,
            self.diarization_task,
            self.translation_task,
            self.ffmpeg_reader_task,
        ]
        graceful_tasks = [t for t in graceful_tasks if t and not t.done()]
        if graceful_tasks:
            try:
                await asyncio.wait(graceful_tasks, timeout=1.5)
            except Exception:
                pass

        # Cancel anything still running.
        for task in self.all_tasks_for_cleanup:
            if task and not task.done():
                task.cancel()

        created_tasks = [t for t in self.all_tasks_for_cleanup if t]
        if created_tasks:
            await asyncio.gather(*created_tasks, return_exceptions=True)

        if self.stream_publisher and hasattr(self.stream_publisher, "flush_on_close"):
            try:
                await self.stream_publisher.flush_on_close()
            except Exception as e:
                logger.warning(f"Failed to flush stream publisher on close: {e}")

        if self.diarization:
            self.diarization.close()
        logger.info("Cleanup complete.")

    def _processing_tasks_done(self) -> bool:
        tasks_to_check = [
            self.transcription_task,
            self.diarization_task,
            self.translation_task,
            self.ffmpeg_reader_task,
        ]
        return all(task.done() for task in tasks_to_check if task)

    async def process_audio(self, message: Optional[bytes]) -> None:
        if not self.beg_loop:
            self.beg_loop = time()
            self.current_silence = Silence(start=0.0, is_starting=True)
            self.tokens_alignment.beg_loop = self.beg_loop

        if not message:
            logger.info("Empty audio received. Stopping.")
            self.is_stopping = True
            if self.pcm_buffer:
                try:
                    await self.handle_pcm_data(force=True)
                except Exception as e:
                    logger.warning(f"Failed to flush tail PCM on empty audio: {e}")
            if self.beg_loop and self.transcription_queue and not self.current_silence:
                try:
                    await self._begin_silence()
                except Exception as e:
                    logger.warning(f"Failed to trigger final silence on empty audio: {e}")
            if self.transcription_queue:
                await self.transcription_queue.put(SENTINEL)
            if not self.is_pcm_input and self.ffmpeg_manager:
                await self.ffmpeg_manager.stop()
            return

        if self.is_stopping:
            return

        if self.is_pcm_input:
            self.pcm_buffer.extend(message)
            await self.handle_pcm_data()
        else:
            if self.ffmpeg_manager:
                await self.ffmpeg_manager.write_data(message)

    async def handle_pcm_data(self, force: bool = False) -> None:
        min_bytes = self.bytes_per_sample if force else self.bytes_per_sec
        if len(self.pcm_buffer) < min_bytes:
            return
        chunk_size = len(self.pcm_buffer) if force else min(len(self.pcm_buffer), self.max_bytes_per_sec)
        aligned_chunk_size = (chunk_size // self.bytes_per_sample) * self.bytes_per_sample
        if aligned_chunk_size == 0:
            return
        pcm_array = self.convert_pcm_to_float(self.pcm_buffer[:aligned_chunk_size])
        self.pcm_buffer = self.pcm_buffer[aligned_chunk_size:]
        num_samples = len(pcm_array)
        chunk_sample_start = self.total_pcm_samples
        chunk_sample_end = chunk_sample_start + num_samples
        res = None
        if self.args.vac:
            res = self.vac(pcm_array)
        if res is not None:
            if "start" in res:
                self._pending_silence_start_sample = None
                if self.current_silence:
                    await self._end_silence()
            if "end" in res and not self.current_silence:
                try:
                    end_sample = int(res.get("end"))
                except (TypeError, ValueError):
                    end_sample = chunk_sample_end
                hangover_samples = int(self.sample_rate * self.silence_hangover_sec)
                self._pending_silence_start_sample = max(
                    chunk_sample_start,
                    end_sample + hangover_samples,
                )
        if not self.current_silence:
            split_index = len(pcm_array)
            should_begin_silence = (
                self._pending_silence_start_sample is not None
                and chunk_sample_end >= self._pending_silence_start_sample
            )
            if should_begin_silence:
                split_index = max(
                    0,
                    min(
                        len(pcm_array),
                        int(self._pending_silence_start_sample - chunk_sample_start),
                    ),
                )
            if split_index > 0:
                await self._enqueue_active_audio(pcm_array[:split_index])
            if should_begin_silence:
                await self._begin_silence()
        elif self.current_silence and not self._silence_force_flush_sent:
            now_stream = chunk_sample_end / self.sample_rate
            if self._silence_force_flush_deadline is not None and now_stream >= self._silence_force_flush_deadline:
                if self.transcription_queue:
                    # Send one extra silence-start event so SimulWhisper runs is_last flush
                    # even when no new speech follows.
                    await self.transcription_queue.put(self.current_silence)
                self._silence_force_flush_sent = True
        self.total_pcm_samples = chunk_sample_end
        if not self.args.transcription and not self.args.diarization:
            await asyncio.sleep(0.1)
