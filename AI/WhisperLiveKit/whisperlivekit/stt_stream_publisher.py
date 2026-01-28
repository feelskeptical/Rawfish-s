# stt_stream_publisher.py (patch)

import json
import time
from typing import Dict, Tuple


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

    def __init__(self, redis_client, meeting_id: str, maxlen: int = 20000, finalize_after_sec: float = 2.5):
        self.redis = redis_client
        self.meeting_id = meeting_id
        self.maxlen = maxlen

        # (speaker, start_cs) -> (last_end_cs, last_text)
        self._last: Dict[Tuple[int, int], Tuple[int, str]] = {}

        # (speaker, start_cs) -> last_change_unix_ts
        self._pending_ts: Dict[Tuple[int, int], float] = {}

        # 이미 final로 확정해서 내보낸 세그먼트인지(중복 final 방지)
        self._finalized: Dict[Tuple[int, int], Tuple[int, str]] = {}

        self.finalize_after_sec = finalize_after_sec

        self.stream_key = f"stt:{meeting_id}:stream"
        self.latest_key = f"stt:{meeting_id}:latest"

        # 추가: final 전용 키
        self.final_stream_key = f"stt:{meeting_id}:final:stream"
        self.final_latest_key = f"stt:{meeting_id}:final:latest"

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

    async def publish(self, response):
        if not self.redis or not getattr(response, "lines", None):
            return

        status = str(getattr(response, "status", ""))

        now = time.time()

        # ---- 1) 기존 로직: stream/latest에 insert/update 기록 (partial 포함) ----
        for seg in response.lines:
            speaker = int(getattr(seg, "speaker", -1))
            start_cs = to_cs(getattr(seg, "start", 0.0))
            end_cs = to_cs(getattr(seg, "end", 0.0))
            text = (getattr(seg, "text", "") or "").strip()

            if speaker == -2:
                continue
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

            self._last[key] = (end_cs, text)
            self._pending_ts[key] = now  # 변경 시각 갱신

            await self.redis.xadd(
                self.stream_key,
                {
                    "event": event,
                    "meeting_id": self.meeting_id,
                    "speaker": str(speaker),
                    "start_cs": str(start_cs),
                    "end_cs": str(end_cs),
                    "text": text,
                    "status": status,
                },
                maxlen=self.maxlen,
            )

            field = f"{speaker}:{start_cs}"
            value = json.dumps(
                {
                    "speaker": speaker,
                    "start_cs": start_cs,
                    "end_cs": end_cs,
                    "text": text,
                    "status": status,
                    "ts": int(now),
                },
                ensure_ascii=False,
            )
            await self.redis.hset(self.latest_key, field, value)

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
            await self._emit_final_if_new(speaker, start_cs, end_cs, text, status, now)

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

            await self._emit_final_if_new(speaker, start_cs, end_cs, text, status, now)
            # final 확정했으니 pending에서 제거
            self._pending_ts.pop((speaker, start_cs), None)

    async def _emit_final_if_new(self, speaker: int, start_cs: int, end_cs: int, text: str, status: str, now: float):
        key = (speaker, start_cs)
        prev_final = self._finalized.get(key)
        if prev_final is not None:
            prev_end, prev_text = prev_final
            if prev_end == end_cs and prev_text == text:
                return  # 이미 같은 내용 final 발행함

        self._finalized[key] = (end_cs, text)

        await self.redis.xadd(
            self.final_stream_key,
            {
                "event": "final",
                "meeting_id": self.meeting_id,
                "speaker": str(speaker),
                "start_cs": str(start_cs),
                "end_cs": str(end_cs),
                "text": text,
                "status": status,
                "ts": str(int(now)),
            },
            maxlen=self.maxlen,
        )

        field = f"{speaker}:{start_cs}"
        value = json.dumps(
            {
                "speaker": speaker,
                "start_cs": start_cs,
                "end_cs": end_cs,
                "text": text,
                "status": status,
                "ts": int(now),
            },
            ensure_ascii=False,
        )
        await self.redis.hset(self.final_latest_key, field, value)
