# stt_stream_publisher.py (patch)

import asyncio
import json
import time
import re
from collections import Counter, OrderedDict
from typing import Dict, Tuple
import logging

logger = logging.getLogger(__name__)

def to_cs(t: float) -> int:
    return int(round(float(t) * 100))


class STTStreamPublisher:
    """
    1) Redis Stream : STT 변화 로그 (insert / update)  -> (partial 포함)
    2) Redis Hash   : 최신 스냅샷 (partial 포함)

    + 추가:
    3) Redis Stream : final 전용 로그
    4) Redis Hash   : final 전용 최신 스냅샷
    """

    # 세그먼트 딕셔너리 최대 크기 (context-trim에 의한 무한 성장 방지)
    _MAX_SEGMENT_DICTS = 500

    def __init__(self, redis_client, meeting_id: str, speaker_id: str, maxlen: int = 20000, finalize_after_sec: float = 3.0, auto_tick_interval: float = 0.3, max_emitted_chunks: int = 10000):
        # redis_client가 RedisManager일 경우 property로 최신 client 조회
        self._redis_manager = redis_client if hasattr(redis_client, 'client') else None
        self._redis_direct = redis_client if not hasattr(redis_client, 'client') else None
        self.meeting_id = meeting_id
        self.speaker_id = speaker_id
        self.maxlen = maxlen

        # (speaker, start_cs) -> (last_end_cs, last_text)
        self._last: Dict[Tuple[int, int], Tuple[int, str]] = {}

        # (speaker, start_cs) -> last_change_unix_ts
        self._pending_ts: Dict[Tuple[int, int], float] = {}

        # 이미 final로 확정해서 내보낸 세그먼트인지(중복 final 방지)
        self._finalized: Dict[Tuple[int, int], Tuple[int, str]] = {}

        # (speaker, start_cs) -> incomplete tail buffer (문장 끝 안 난 잔여) final 쪼개기 용
        self._tail_buf: Dict[Tuple[int, int], str] = {}

        # 이미 Redis에 저장한 chunk 추적 (중복 방지) - FIFO 방식으로 크기 제한
        self._emitted_chunks: OrderedDict = OrderedDict()
        self.max_emitted_chunks = max_emitted_chunks
        self._stream_key_ttl_set = False

        # 크로스 세그먼트 중복 방지: (speaker, chunk_text) -> last_relative_time
        # Whisper가 context trimming 후 같은 텍스트를 다른 start_cs로 재생성하는 패턴 차단
        self._cross_segment_dedup: OrderedDict = OrderedDict()
        self._cross_dedup_window_sec: int = max(1, 30)  # 같은 텍스트가 30초 이내 재등장 시 스킵 (최소 1초)

        # (제거됨) 후보정 차단/시간 단조 증가는 Whisper context-trim 후
        # 새 세그먼트를 영구 블로킹하는 치명적 버그를 유발하여 제거.
        # per-speaker delta + cross-segment dedup이 중복을 처리함.

        # per-speaker 누적 emit 텍스트: 크로스 세그먼트 텍스트 중복 제거
        self._speaker_emitted_text: Dict[str, str] = {}

        # (speaker, start_cs) -> last log timestamp (rate limit)
        self._last_log_ts: Dict[Tuple[int, int], float] = {}
        self.log_throttle_sec: float = 1.0

        self.finalize_after_sec = finalize_after_sec
        self.auto_tick_interval = auto_tick_interval
        self._tick_task = None  # 자동 tick Task 저장용
        self._is_closed = False  # 종료 플래그
        self._last_gc_time: float = 0.0  # 마지막 GC 실행 시각

        # 추가: final 전용 키
        self.final_stream_key = f"meeting:{meeting_id}:stt:stream"
        # self.final_latest_key = f"meeting:{meeting_id}:stt:latest"

    @property
    def redis(self):
        """RedisManager 전달 시 항상 최신 client를 반환, 직접 client 전달 시 그대로 반환"""
        if self._redis_manager is not None:
            client = self._redis_manager.client
            if client is None:
                logger.warning("RedisManager.client is None! meeting_id=%s", self.meeting_id)
            return client
        return self._redis_direct

    def start_auto_tick(self):
        """
        자동으로 주기적인 tick()을 시작합니다.
        별도 Task를 생성하여 백그라운드에서 실행됩니다.
        """
        if self._tick_task is None or self._tick_task.done():
            self._tick_task = asyncio.create_task(self._auto_tick_loop())
            logger.info(
                "STTStreamPublisher auto-tick started | meeting_id=%s | interval=%.1fs",
                self.meeting_id,
                self.auto_tick_interval,
            )

    async def _auto_tick_loop(self):
        """내부 자동 tick 루프."""
        while not self._is_closed:
            await asyncio.sleep(self.auto_tick_interval)
            if not self._is_closed:
                try:
                    await self.tick()
                except Exception as e:
                    logger.error(
                        "Error in auto-tick loop | meeting_id=%s | error=%s",
                        self.meeting_id,
                        repr(e),
                    )

    @staticmethod
    def _is_hallucination(text: str) -> bool:
        """Whisper 할루시네이션 감지 (보수적): 명백한 반복만 차단"""
        if not text or len(text) < 30:
            return False
        # 단어 기반 반복 감지 (오탐 최소화)
        words = text.split()
        if len(words) < 6:
            return False
        counts = Counter(words)
        most_common_word, freq = counts.most_common(1)[0]
        # 2글자 이상 단어가 전체의 70% 이상 → 확실한 할루시네이션
        if len(most_common_word) >= 2 and freq / len(words) >= 0.7:
            return True
        # 연속 4회 이상 같은 단어
        consecutive = 1
        for i in range(1, len(words)):
            if words[i] == words[i - 1] and len(words[i]) >= 2:
                consecutive += 1
                if consecutive >= 4:
                    return True
            else:
                consecutive = 1
        return False

    def _is_status_final(self, status: str) -> bool:
        """
        1차 휴리스틱: status 기반 final 판정.
        네 환경에 맞게 값은 조정 가능.
        """
        s = (status or "").lower()
        if not s:
            return False
        if "active" in s or "partial" in s:
            return False
        return s in ("final", "completed", "done", "finish", "finished")
    

    def _split_into_sentence_chunks(self, text: str, max_sentences: int = 5, max_chars: int = 500):
        """
        매우 단순한 문장 분리:
        - ., ?, !, …, 또는 줄바꿈 기준으로 끊는다.
        - 끝맺음 없는 마지막 조각은 tail로 남긴다.
        - 결과는 ["1~2문장 chunk", ...], tail(str)
        """
        s = (text or "").strip()
        if not s:
            return [], ""

        # 문장 경계 후보: 종결부호/줄바꿈 뒤 공백 + 한국어 종결어미 뒤 공백
        # Python re look-behind는 fixed-width만 허용 → 길이별로 분리
        parts = re.split(r'(?<=[\.\?\!…])\s+|(?<=[다요죠])\s+|(?<=(?:니다|세요|네요|겠죠))\s+|(?<=습니다)\s+|\n+', s)

        # re.split은 종결 없는 문장도 하나의 part로 준다
        parts = [p.strip() for p in parts if p and p.strip()]
        if not parts:
            return [], ""

        # 마지막 part가 종결부호로 끝나지 않으면 tail로 보관
        last = parts[-1]
        if re.search(r'(?:[\.\?\!…]|[다요죠]|니다|세요|습니다|겠죠|네요)$', last):
            sentences = parts
            tail = ""
        else:
            sentences = parts[:-1]
            tail = last

        chunks = []
        buf = []
        buf_chars = 0
        for sent in sentences:
            if not sent:
                continue
            # chunk에 추가
            buf.append(sent)
            buf_chars += len(sent)

            # max_sentences or max_chars 조건이면 flush
            if len(buf) >= max_sentences or buf_chars >= max_chars:
                chunks.append(" ".join(buf).strip())
                buf = []
                buf_chars = 0

        if buf:
            chunks.append(" ".join(buf).strip())

        return [c for c in chunks if c], tail


    async def publish(self, response):
        redis_cli = self.redis
        has_lines = bool(getattr(response, "lines", None))
        if not redis_cli or not has_lines:
            if not redis_cli:
                logger.warning("[DIAG] publish() skipped: redis client is None/False | meeting_id=%s", self.meeting_id)
            return

        status = str(getattr(response, "status", ""))
        lines = list(response.lines)
        last_text_idx = None
        skip_last_active = False
        if lines and not self._is_status_final(status):
            for i in range(len(lines) - 1, -1, -1):
                text = (getattr(lines[i], "text", "") or "").strip()
                if text:
                    last_text_idx = i
                    break
            if last_text_idx is not None and last_text_idx == len(lines) - 1:
                skip_last_active = True

        now = time.time()

        # ---- 1) 기존 로직: stream/latest에 insert/update 기록 (partial 포함) ----
        for idx, seg in enumerate(lines):
            seg_speaker = getattr(seg, "speaker", None)
            if seg_speaker is None or seg_speaker == -1:
                speaker = self.speaker_id
            else:
                speaker = seg_speaker
            start_cs = to_cs(getattr(seg, "start", 0.0))
            end_cs = to_cs(getattr(seg, "end", 0.0))
            text = (getattr(seg, "text", "") or "").strip()

            # if speaker == -2:
            #     continue
            if not text:
                continue

            key = (speaker, start_cs)
            prev = self._last.get(key)

            if prev is None:
                event = "insert"
            else:
                prev_end, prev_text = prev
                if prev_end == end_cs and prev_text == text:
                    # 동일 -> 아무 것도 안 함
                    continue
                event = "update"

            if skip_last_active and idx == last_text_idx:
                # Track ongoing segment but skip partial logging/storage
                self._last[key] = (end_cs, text)
                self._pending_ts[key] = now
                continue

            # Log STT segment (throttled)
            last_log_ts = self._last_log_ts.get(key, 0.0)
            if now - last_log_ts >= self.log_throttle_sec:
                logger.info(
                    "STT segment | speaker=%s start_cs=%s end_cs=%s status=%s text=%s",
                    speaker,
                    start_cs,
                    end_cs,
                    status,
                    text,
                )
                self._last_log_ts[key] = now

            self._last[key] = (end_cs, text)
            self._pending_ts[key] = now  # 변경 시각 갱신

            pass  # partial 기록은 final stream에서 처리

        # ---- 2) 추가 로직: final 전용으로 확정된 것만 별도 기록 ----
        # (A) status가 final로 명확하면: 지금 보이는 세그먼트를 final로 내보냄
        if self._is_status_final(status):
            await self._flush_all_as_final(status=status, now=now)
            return

        # (B) 아니면 debounce 기반: 마지막 변경 후 finalize_after_sec 지나면 final 처리
        await self._flush_debounced_final(status=status, now=now)

    async def tick(self):
        """
        주기적으로 호출하여 silence 상태에서도 debounce flush가 동작하도록 함.
        publish()가 호출되지 않아도 finalize_after_sec 이후 STT 결과를 Redis에 기록.
        """
        now = time.time()
        # status는 "auto-finalized"로 표시 (debounce에 의한 자동 확정임을 명시)
        await self._flush_debounced_final(status="auto-finalized", now=now)
        # 세그먼트 딕셔너리 크기 제한 (10초마다)
        self._gc_segment_dicts(now)

    async def flush_on_close(self):
        """
        WebSocket 종료 또는 녹음 종료 시 호출하여 모든 pending STT를 강제로 Redis에 기록.
        남아있는 모든 세그먼트를 final로 확정하여 데이터 손실 방지.
        자동 tick Task도 종료하고 메모리를 정리합니다.
        
        사용 예시:
            - WebSocket close 핸들러에서 호출
            - 녹음 종료 버튼 클릭 시 호출
        """
        self._is_closed = True
        
        # 자동 tick Task 종료 대기
        if self._tick_task and not self._tick_task.done():
            self._tick_task.cancel()
            try:
                await self._tick_task
            except Exception:
                pass
        
        now = time.time()
        # 모든 pending 세그먼트를 final로 flush (tail 포함)
        await self._flush_all_as_final(status="closed", now=now)
        
        # 메모리 정리
        self._cleanup_memory()
        
        logger.info(
            "STTStreamPublisher.flush_on_close() | meeting_id=%s | All pending segments flushed and cleaned up",
            self.meeting_id,
        )

    def _cleanup_memory(self):
        """
        메모리 정리: 더 이상 필요 없는 데이터 구조 초기화
        """
        self._last.clear()
        self._pending_ts.clear()
        self._finalized.clear()
        self._tail_buf.clear()
        self._emitted_chunks.clear()
        self._cross_segment_dedup.clear()
        self._speaker_emitted_text.clear()
        self._last_log_ts.clear()

    def _gc_segment_dicts(self, now: float):
        """
        세그먼트 딕셔너리 크기 제한 (무한 성장 방지).
        Whisper context-trim이 새 start_cs를 계속 생성하므로,
        이미 finalized된 오래된 세그먼트 키를 주기적으로 정리.
        10초마다 실행.
        """
        if now - self._last_gc_time < 10.0:
            return
        self._last_gc_time = now

        max_size = self._MAX_SEGMENT_DICTS
        gc_ran = False

        # _finalized: 이미 emit 완료된 세그먼트 중 오래된 것 제거
        if len(self._finalized) > max_size:
            # pending에 없는 finalized 키 = 완전 종료된 세그먼트
            removable = [k for k in self._finalized if k not in self._pending_ts]
            # 오래된 것부터 제거 (start_cs 기준)
            removable.sort(key=lambda k: k[1])
            to_remove = len(self._finalized) - max_size
            for k in removable[:to_remove]:
                self._finalized.pop(k, None)
                self._tail_buf.pop(k, None)
                self._last.pop(k, None)
                self._last_log_ts.pop(k, None)
            gc_ran = True

        # _last: finalized에 없고 pending에도 없는 = 이미 처리 완료
        if len(self._last) > max_size:
            removable = [k for k in self._last if k not in self._pending_ts and k not in self._finalized]
            removable.sort(key=lambda k: k[1])
            to_remove = len(self._last) - max_size
            for k in removable[:to_remove]:
                self._last.pop(k, None)
                self._last_log_ts.pop(k, None)
            gc_ran = True

        # _last_log_ts: _last에 없는 키 정리
        if len(self._last_log_ts) > max_size:
            stale = [k for k in self._last_log_ts if k not in self._last]
            for k in stale:
                self._last_log_ts.pop(k, None)
            gc_ran = True

        if gc_ran:
            logger.debug(
                "[GC] segment dicts trimmed | _last=%d _finalized=%d _pending=%d _tail=%d",
                len(self._last), len(self._finalized), len(self._pending_ts), len(self._tail_buf),
            )

    async def _flush_all_as_final(self, status: str, now: float):
        # 현재 _last에 있는 모든 세그먼트 중, 아직 final로 안 나간 것만 내보냄
        for (speaker, start_cs), (end_cs, text) in list(self._last.items()):
            await self._emit_final_if_new(speaker, start_cs, end_cs, text, status, now, force_flush_tail=True)

    async def _flush_debounced_final(self, status: str, now: float):
        pending_count = len(self._pending_ts)
        flushed_count = 0
        for (speaker, start_cs), last_changed_ts in list(self._pending_ts.items()):
            age = now - last_changed_ts
            if age < self.finalize_after_sec:
                continue
            # 이 세그먼트는 일정 시간 업데이트가 없었음 -> final 확정
            end_cs, text = self._last.get((speaker, start_cs), (None, None))
            if end_cs is None or not text:
                # 이상 케이스 정리
                self._pending_ts.pop((speaker, start_cs), None)
                continue

            logger.info(
                "[DIAG] debounce finalizing | speaker=%s start_cs=%s age=%.2fs text=%s",
                speaker, start_cs, age, (text[:40] if text else "")
            )
            await self._emit_final_if_new(speaker, start_cs, end_cs, text, status, now, force_flush_tail=True)
            # final 확정했으니 pending에서 제거
            self._pending_ts.pop((speaker, start_cs), None)
            flushed_count += 1
        if pending_count > 0 and flushed_count == 0:
            ages = [now - ts for ts in self._pending_ts.values()]
            if ages:
                logger.debug(
                    "[DIAG] debounce: %d pending, max_age=%.2fs (need %.2fs)",
                    pending_count, max(ages), self.finalize_after_sec
                )


    async def _emit_final_if_new(
        self,
        speaker: int,
        start_cs: int,
        end_cs: int,
        text: str,
        status: str,
        now: float,
        force_flush_tail: bool = False,
    ):
        key = (speaker, start_cs)
        prev_final = self._finalized.get(key)

        prev_text = prev_final[1] if prev_final else ""
        prev_end = prev_final[0] if prev_final else None

        # (1) 완전히 동일하면 스킵
        if prev_final is not None and prev_end == end_cs and prev_text == text:
            return

        # (2) "증분(delta)"만 추출 — per-segment + per-speaker 두 단계
        speaker_str = str(speaker)
        prev_speaker_text = self._speaker_emitted_text.get(speaker_str, "")

        # 더 긴 쪽을 effective prefix로 사용 (per-speaker가 크로스 세그먼트 중복 잡음)
        effective_prev = prev_text
        if prev_speaker_text and text.startswith(prev_speaker_text) and len(prev_speaker_text) > len(prev_text or ""):
            effective_prev = prev_speaker_text

        if effective_prev and text.startswith(effective_prev):
            delta = text[len(effective_prev):].strip()
        else:
            # prefix 매칭이 안 되면 (Whisper가 텍스트를 수정한 경우) 전체를 새 텍스트로 처리
            # 크로스 세그먼트 dedup이 완전 동일 텍스트 중복을 잡아줌
            delta = text.strip()

        if not delta:
            self._finalized[key] = (end_cs, text)
            return

        # (3) finalized에는 "full text"를 저장 (다음 delta 계산용)
        self._finalized[key] = (end_cs, text)

        # ✅ (NEW) tail 버퍼 붙여서 문장 단위로 쪼개기
        tail_prev = (self._tail_buf.get(key) or "").strip()
        merged = (tail_prev + " " + delta).strip() if tail_prev else delta.strip()

        chunks, tail = self._split_into_sentence_chunks(merged)
        self._tail_buf[key] = tail  # 미완성 꼬리는 저장

        # Emit completed chunks first; flush the remaining tail only when requested.
        emit_chunks = list(chunks)
        if force_flush_tail and self._tail_buf.get(key):
            tail_chunk = self._tail_buf.pop(key).strip()
            if tail_chunk:
                emit_chunks.append(tail_chunk)

        if not emit_chunks:
            logger.debug("[DIAG] emit_final_if_new: no chunks to emit | speaker=%s delta=%s tail=%s", speaker, delta[:30] if delta else "", tail[:30] if tail else "")
            return

        # relativeTime: chunk별로 start_cs~end_cs 구간을 균등 분배 (정수, 백엔드 호환)
        total_chunks = len(emit_chunks)
        time_range = end_cs - start_cs

        for i, chunk in enumerate(emit_chunks):
            # 여러 chunk면 시간 구간을 균등 분배, 단일이면 end_cs 사용
            if total_chunks > 1 and time_range > 0:
                chunk_end_cs = start_cs + time_range * (i + 1) // total_chunks
            else:
                chunk_end_cs = end_cs
            chunk_relative_time = round(chunk_end_cs / 100)

            # Dedup Layer 1: 같은 세그먼트 내 중복 (speaker + start_cs + text)
            chunk_key = (str(speaker), int(start_cs), chunk)
            if chunk_key in self._emitted_chunks:
                logger.debug("Skipping duplicate chunk (same segment): speaker=%s, chunk=%s...", speaker, chunk[:30])
                continue

            # Dedup Layer 2: 크로스 세그먼트 중복 (speaker + text, 시간 윈도우 내)
            cross_key = (str(speaker), chunk)
            prev_time = self._cross_segment_dedup.get(cross_key)
            if prev_time is not None and abs(chunk_relative_time - prev_time) <= self._cross_dedup_window_sec:
                logger.debug("Skipping cross-segment duplicate: speaker=%s, time_diff=%ds, chunk=%s...",
                             speaker, abs(chunk_relative_time - prev_time), chunk[:30])
                continue

            # UTF-8 깨진 문자(U+FFFD) 제거 — 한글 3바이트 토큰 경계 깨짐 방지
            if "\ufffd" in chunk:
                logger.debug("Removing U+FFFD from chunk: speaker=%s, chunk=%s...", speaker, chunk[:30])
                chunk = chunk.replace("\ufffd", "").strip()
            if not chunk:
                continue

            # 할루시네이션 감지 (마지막 방어선): 짧은 구절이 3회 이상 반복되면 스킵
            if self._is_hallucination(chunk):
                logger.warning("Hallucination blocked at publisher: speaker=%s, chunk=%s...", speaker, chunk[:50])
                continue

            self._emitted_chunks[chunk_key] = True
            while len(self._emitted_chunks) > self.max_emitted_chunks:
                self._emitted_chunks.popitem(last=False)

            xadd_success = False
            for attempt in range(2):
                try:
                    await self.redis.xadd(
                        self.final_stream_key,
                        {
                            "userId": str(speaker),
                            "stt": chunk,
                            "relativeTime": str(chunk_relative_time),
                            "event": "final",
                            "meeting_id": self.meeting_id,
                            "start_cs": str(start_cs),
                            "end_cs": str(chunk_end_cs),
                            "status": status,
                            "ts": str(int(now)),
                        },
                        maxlen=self.maxlen,
                    )
                    xadd_success = True
                    # 크로스 세그먼트 dedup 기록
                    self._cross_segment_dedup[cross_key] = chunk_relative_time
                    while len(self._cross_segment_dedup) > self.max_emitted_chunks:
                        self._cross_segment_dedup.popitem(last=False)
                    # per-speaker 누적 텍스트 업데이트 (크로스 세그먼트 delta 추출용)
                    self._speaker_emitted_text[speaker_str] = text
                    logger.info(
                        "[DIAG] xadd OK | key=%s | speaker=%s | relTime=%d | chunk=%s",
                        self.final_stream_key, speaker, chunk_relative_time, chunk[:40]
                    )
                    # 첫 xadd 성공 시 stream key에 TTL 설정 (24시간)
                    if not self._stream_key_ttl_set:
                        try:
                            await self.redis.expire(self.final_stream_key, 86400)
                            self._stream_key_ttl_set = True
                        except Exception:
                            pass
                    break
                except Exception as e:
                    if attempt == 0:
                        logger.warning(
                            "xadd failed (attempt 1), retrying | meeting_id=%s | error=%s",
                            self.meeting_id,
                            repr(e),
                        )
                        await asyncio.sleep(0.1)
                    else:
                        logger.error(
                            "Failed to write STT chunk to Redis after 2 attempts | meeting_id=%s | speaker=%s | error=%s",
                            self.meeting_id,
                            speaker,
                            repr(e),
                        )
            if not xadd_success:
                # 재시도 가능하도록 emitted에서 제거
                self._emitted_chunks.pop(chunk_key, None)


