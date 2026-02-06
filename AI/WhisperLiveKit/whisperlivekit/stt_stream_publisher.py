# stt_stream_publisher.py (patch)

import json
import time
import re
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

    def __init__(self, redis_client, meeting_id: str, speaker_id: str, maxlen: int = 20000, finalize_after_sec: float = 0.5):
        self.redis = redis_client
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

        # 이미 Redis에 저장한 chunk 추적 (중복 방지)
        self._emitted_chunks: set = set()

        # (speaker, start_cs) -> last log timestamp (rate limit)
        self._last_log_ts: Dict[Tuple[int, int], float] = {}
        self.log_throttle_sec: float = 1.0

        self.finalize_after_sec = finalize_after_sec

        # 추가: final 전용 키
        self.final_stream_key = f"meeting:{meeting_id}:stt:stream"
        # self.final_latest_key = f"meeting:{meeting_id}:stt:latest"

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
    

    def _split_into_sentence_chunks(self, text: str, max_sentences: int = 2, max_chars: int = 240):
        """
        매우 단순한 문장 분리:
        - ., ?, !, …, 또는 줄바꿈 기준으로 끊는다.
        - 끝맺음 없는 마지막 조각은 tail로 남긴다.
        - 결과는 ["1~2문장 chunk", ...], tail(str)
        """
        s = (text or "").strip()
        if not s:
            return [], ""

        # 문장 경계 후보: 종결부호/줄바꿈 뒤 공백
        parts = re.split(r'(?<=[\.\?\!…])\s+|\n+', s)

        # re.split은 종결 없는 문장도 하나의 part로 준다
        parts = [p.strip() for p in parts if p and p.strip()]
        if not parts:
            return [], ""

        # 마지막 part가 종결부호로 끝나지 않으면 tail로 보관
        last = parts[-1]
        if re.search(r'[\.\?\!…]$', last):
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
        if not self.redis or not getattr(response, "lines", None):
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
            
            # Redis 저장과 무관하게 STT 결과를 즉시 로그로 출력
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

            # await self.redis.xadd(
            #     self.stream_key,
            #     {
            #         "event": event,
            #         "meeting_id": self.meeting_id,
            #         "userId": str(speaker),
            #         "start_cs": str(start_cs),
            #         "end_cs": str(end_cs),
            #         "stt": text,
            #         "status": status,
            #     },
            #     maxlen=self.maxlen,
            # )

            field = f"{speaker}:{start_cs}"
            value = json.dumps(
                {
                    "userId": speaker,
                    "start_cs": start_cs,
                    "end_cs": end_cs,
                    "stt": text,
                    "status": status,
                    "ts": int(now),
                },
                ensure_ascii=False,
            )
            # await self.redis.hset(self.latest_key, field, value)

        # ---- 2) 추가 로직: final 전용으로 확정된 것만 별도 기록 ----
        # (A) status가 final로 명확하면: 지금 보이는 세그먼트를 final로 내보냄
        if self._is_status_final(status):
            await self._flush_all_as_final(status=status, now=now)
            return

        # (B) 아니면 debounce 기반: 마지막 변경 후 finalize_after_sec 지나면 final 처리
        await self._flush_debounced_final(status=status, now=now)

    async def _flush_all_as_final(self, status: str, now: float):
        # 현재 _last에 있는 모든 세그먼트 중, 아직 final로 안 나간 것만 내보냄
        for (speaker, start_cs), (end_cs, text) in list(self._last.items()):
            await self._emit_final_if_new(speaker, start_cs, end_cs, text, status, now, force_flush_tail=True)

    async def _flush_debounced_final(self, status: str, now: float):
        for (speaker, start_cs), last_changed_ts in list(self._pending_ts.items()):
            if now - last_changed_ts < self.finalize_after_sec:
                continue
            # 이 세그먼트는 일정 시간 업데이트가 없었음 -> final 확정
            end_cs, text = self._last.get((speaker, start_cs), (None, None))
            if end_cs is None or not text:
                # 이상 케이스 정리
                self._pending_ts.pop((speaker, start_cs), None)
                continue

            await self._emit_final_if_new(speaker, start_cs, end_cs, text, status, now, force_flush_tail=True)
            # final 확정했으니 pending에서 제거
            self._pending_ts.pop((speaker, start_cs), None)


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

        # (2) "증분(delta)"만 추출
        if prev_text and text.startswith(prev_text):
            delta = text[len(prev_text):].strip()
        else:
            # prefix가 아니면(중간 수정/리셋 등) 안전하게 전체를 새 엔트리로 남김
            delta = text.strip()

        if not delta:
            self._finalized[key] = (end_cs, text)
            return

        # (3) finalized에는 "full text"를 저장 (다음 delta 계산용)
        self._finalized[key] = (end_cs, text)

        # ✅ (NEW) tail 버퍼 붙여서 문장 단위로 쪼개기
        tail_prev = (self._tail_buf.get(key) or "").strip()
        merged = (tail_prev + " " + delta).strip() if tail_prev else delta.strip()

        chunks, tail = self._split_into_sentence_chunks(merged, max_sentences=2, max_chars=240)
        self._tail_buf[key] = tail  # 미완성 꼬리는 저장

        # Silence/debounce 기준이면 문장부호 없어도 tail을 강제 저장
        if force_flush_tail and tail:
            chunks.append(tail)
            self._tail_buf[key] = ""

        # ✅ chunk가 없으면(아직 문장 끝 안 남) 저장만 하고 끝
        if not chunks:
            return

        # ✅ chunk마다 XADD (여러 엔트리로 쌓임)
        for chunk in chunks:
            # 중복 체크: 이미 저장한 chunk인지 확인
            chunk_key = (str(speaker), chunk)
            if chunk_key in self._emitted_chunks:
                logger.debug("Skipping duplicate chunk: speaker=%s, chunk=%s...", speaker, chunk[:30])
                continue

            # 중복 아니면 저장하고 추적에 추가
            self._emitted_chunks.add(chunk_key)

            # relativeTime: end_cs(centiseconds)를 초 단위로 변환
            # end_cs 사용 이유: start_cs는 세그먼트 시작점으로 고정되지만,
            # end_cs는 각 발화의 실제 종료 시점을 나타냄
            relative_time_sec = end_cs // 100

            await self.redis.xadd(
                self.final_stream_key,
                {
                    # 백엔드에서 사용하는 필드
                    "userId": str(speaker),
                    "stt": chunk,
                    "relativeTime": str(relative_time_sec),
                    # 디버깅/체크용 필드
                    "event": "final",
                    "meeting_id": self.meeting_id,
                    "start_cs": str(start_cs),
                    "end_cs": str(end_cs),
                    "status": status,
                    "ts": str(int(now)),
                },
                maxlen=self.maxlen,
            )


        # # hash에는 최신 스냅샷(full) 유지 (원하면 delta로 바꿔도 됨)
        # field = f"{speaker}:{start_cs}"
        # value = json.dumps(
        #     {
        #         "userId": speaker,
        #         "start_cs": start_cs,
        #         "end_cs": end_cs,
        #         "stt": text,   # ✅ 스냅샷은 full 유지
        #         "status": status,
        #         "ts": int(now),
        #     },
        #     ensure_ascii=False,
        # )
        # await self.redis.hset(self.final_latest_key, field, value)

