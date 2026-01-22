# stt_stream_publisher.py
import json
import time
from typing import Dict, Tuple


def to_cs(t: float) -> int:
    # seconds → centiseconds
    return int(round(float(t) * 100))


class STTStreamPublisher:
    """
    역할
    1) Redis Stream : STT 변화 로그 (insert / update)
    2) Redis Hash   : 최신 스냅샷 (맥락 파악용, 중복 제거됨)
    """

    def __init__(self, redis_client, meeting_id: str, maxlen: int = 20000):
        self.redis = redis_client
        self.meeting_id = meeting_id
        self.maxlen = maxlen

        # (speaker, start_cs) -> (last_end_cs, last_text)
        self._last: Dict[Tuple[int, int], Tuple[int, str]] = {}

        self.stream_key = f"stt:{meeting_id}:stream"
        self.latest_key = f"stt:{meeting_id}:latest"

    async def publish(self, response):
        """
        response.lines 를 받아서
        - 중복 제거
        - Stream에 이벤트 기록
        - Hash에 최신 상태 덮어쓰기
        """
        if not self.redis or not getattr(response, "lines", None):
            return

        status = str(getattr(response, "status", ""))

        for seg in response.lines:
            speaker = int(getattr(seg, "speaker", -1))
            start_cs = to_cs(getattr(seg, "start", 0.0))
            end_cs = to_cs(getattr(seg, "end", 0.0))
            text = (getattr(seg, "text", "") or "").strip()

            # ❌ 무의미한 세그먼트 제거
            if speaker == -2:
                continue
            if not text:
                continue

            key = (speaker, start_cs)
            prev = self._last.get(key)

            # ---------- 중복 판단 ----------
            if prev is None:
                event = "insert"
            else:
                prev_end, prev_text = prev
                if prev_end == end_cs and prev_text == text:
                    # 완전히 동일 → 아무 것도 안 함
                    continue
                event = "update"

            # 최신 상태 캐시
            self._last[key] = (end_cs, text)

            # ---------- 1) Redis Stream (이벤트 로그) ----------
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

            # ---------- 2) Redis Hash (최신 스냅샷) ----------
            field = f"{speaker}:{start_cs}"
            value = json.dumps(
                {
                    "speaker": speaker,
                    "start_cs": start_cs,
                    "end_cs": end_cs,
                    "text": text,
                    "status": status,
                    "ts": int(time.time()),
                },
                ensure_ascii=False,
            )

            # 덮어쓰기 (update 수백 번 와도 항상 최신 1개만 유지)
            await self.redis.hset(self.latest_key, field, value)
