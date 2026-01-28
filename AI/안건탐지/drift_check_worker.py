import asyncio
import time
import os
import json
import httpx
from dataclasses import dataclass
from typing import List, Dict, Any, Optional, Tuple
from dotenv import load_dotenv
from redis.asyncio import Redis
from datetime import datetime

load_dotenv()

api_call_time = 0

def _decode(x) -> str:
    if isinstance(x, (bytes, bytearray)):
        return x.decode("utf-8", errors="ignore")
    return str(x)


def _to_int(x, default=0) -> int:
    try:
        return int(x)
    except Exception:
        return default


def _safe_strip(s: str) -> str:
    return (s or "").strip()


@dataclass
class FinalSeg:
    ts: int
    speaker: int
    text: str


@dataclass
class Rollup5m:
    bucket_start: int
    bucket_end: int
    summary: str
    keywords: List[str]


def build_context_window_text(lines: List[str], max_chars: int = 3000) -> str:
    """
    너무 길어지면 토큰 터진다. 뒤에서부터 누적해서 max_chars까지만.
    """
    buf: List[str] = []
    total = 0
    for t in reversed(lines):
        t = _safe_strip(t)
        if not t:
            continue
        total += len(t)
        buf.append(t)
        if total >= max_chars:
            break
    return "\n".join(reversed(buf))


async def llm_drift_judge(
    *,
    agenda: str,
    rollup_summaries: List[str],
    recent_utterances: str,
    strictness: str = "mid",
) -> Dict[str, Any]:
    """
    strictness: "low" | "mid" | "high"
      - low: 진짜 딴 얘기일 때만 drift
      - mid: 꽤 벗어나면 drift
      - high: 조금만 벗어나도 drift
    """
    api_key = os.getenv("GMS_KEY")
    if not api_key:
        raise ValueError("GMS_KEY not found in environment variables")

    print("안건이탈 api호출!!!")
    global api_call_time
    api_call_time += 1
    print(f"[Rollup5mBucketWorker] API Call Count: {api_call_time}")
        
        
    url = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions"
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    }

    # 출력 포맷을 JSON으로 강제 (파싱 실패하면 그냥 에러로 처리)
    developer_prompt = f"""
You are an agenda-drift detector for a meeting assistant.
You MUST output ONLY valid JSON. No markdown. No extra text.

Definitions:
- "agenda": the currently selected agenda item.
- "rollup": summaries of recent meeting context (5-minute rollups).
- "recent": utterances from the last 1 minute (final transcript only).
Task:
Decide whether "recent" is drifting away from "agenda" given "rollup".
Return drift severity and a short reason.

Strictness setting: "{strictness}"
- low: drift only if clearly off-topic
- mid: drift if meaningfully off-topic
- high: drift even on slight divergence

Output JSON schema:
{{
  "is_drift": true|false,
  "level": "weak"|"mid"|"strong"|"unknown",
  "confidence": 0.0-1.0,
  "reason": "<one short paragraph>",
  "reminder": "<one short sentence to show users, in Korean>",
  "related_to_agenda": "<one short phrase naming what part of agenda it relates to, or empty>"
}}
""".strip()

    user_payload = {
        "agenda": agenda,
        "rollup": rollup_summaries,
        "recent": recent_utterances,
    }

    data = {
        "model": "gpt-4o-mini",
        "messages": [
            {"role": "developer", "content": developer_prompt},
            {"role": "user", "content": json.dumps(user_payload, ensure_ascii=False)},
        ],
        "temperature": 0.2,
    }

    async with httpx.AsyncClient() as client:
        resp = await client.post(url, headers=headers, json=data, timeout=30.0)
        resp.raise_for_status()
        result = resp.json()
        content = result["choices"][0]["message"]["content"]
        return json.loads(content)


class DriftCheckWorker:
    """
    1분마다(정각 기준):
      - 직전 1분의 final 발언을 모아
      - 최근 5분 rollup 요약 + 현재 안건과 함께
      - LLM으로 drift 판정
      - drift 이벤트를 Redis Stream에 저장
    """

    def __init__(
        self,
        redis: Redis,
        meeting_id: str,
        tick_every_sec: int = 5,
        max_read_final: int = 3000,
        max_read_rollup: int = 5,
        use_rollup_n: int = 2,
        utter_max_chars: int = 2500,
        strictness: str = "mid",
    ):
        self.redis = redis
        self.meeting_id = meeting_id
        self.tick_every_sec = tick_every_sec
        self.max_read_final = max_read_final
        self.max_read_rollup = max_read_rollup
        self.use_rollup_n = use_rollup_n
        self.utter_max_chars = utter_max_chars
        self.strictness = strictness

        self.final_stream_key = f"stt:{meeting_id}:final:stream"
        self.rollup_5m_key = f"summary:{meeting_id}:mem:rollup:5m"

        # "현재 선택된 안건"은 여기 저장한다고 가정(프론트/백엔드가 업데이트)
        self.current_agenda_key = f"agenda:{meeting_id}:current"

        # drift 결과 저장 스트림
        self.drift_events_key = f"drift:{meeting_id}:events"

        self._last_checked_minute_start: int = 0  # epoch seconds, floored to minute

    def _minute_start(self, ts: int) -> int:
        return (ts // 60) * 60

    async def _get_current_agenda(self) -> str:
        v = await self.redis.get(self.current_agenda_key)
        return _safe_strip(_decode(v)) if v is not None else ""

    async def _fetch_recent_rollups(self) -> List[Rollup5m]:
        entries = await self.redis.xrevrange(self.rollup_5m_key, max="+", min="-", count=self.max_read_rollup)
        rollups: List[Rollup5m] = []
        for _id, fields in entries:
            bs = _to_int(_decode(fields.get(b"bucket_start") if b"bucket_start" in fields else fields.get("bucket_start")), 0)
            be = _to_int(_decode(fields.get(b"bucket_end") if b"bucket_end" in fields else fields.get("bucket_end")), 0)
            summary = _decode(fields.get(b"summary") if b"summary" in fields else fields.get("summary"))
            kw_raw = _decode(fields.get(b"keywords") if b"keywords" in fields else fields.get("keywords"))
            keywords = [k.strip() for k in (kw_raw or "").split(",") if k.strip()]
            if not summary.strip():
                continue
            rollups.append(Rollup5m(bucket_start=bs, bucket_end=be, summary=summary.strip(), keywords=keywords))
        return rollups

    async def _fetch_final_segs_in_range(self, start_ts: int, end_ts: int) -> List[FinalSeg]:
        """
        start_ts <= ts < end_ts 범위.
        구현 단순화를 위해 XREVRANGE로 최근부터 훑고 범위 밖이면 break/continue.
        """
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read_final)
        segs: List[FinalSeg] = []
        for _id, fields in entries:
            ts_raw = fields.get(b"ts") if b"ts" in fields else fields.get("ts")
            ts = _to_int(_decode(ts_raw), 0)
            if ts == 0:
                continue
            if ts < start_ts:
                break
            if ts >= end_ts:
                continue

            text_raw = fields.get(b"text") if b"text" in fields else fields.get("text")
            speaker_raw = fields.get(b"speaker") if b"speaker" in fields else fields.get("speaker")

            text = _safe_strip(_decode(text_raw))
            if not text:
                continue

            segs.append(FinalSeg(ts=ts, speaker=_to_int(_decode(speaker_raw), -1), text=text))

        segs.sort(key=lambda s: s.ts)
        return segs

    async def _write_drift_event(
        self,
        minute_start: int,
        minute_end: int,
        agenda: str,
        recent_text: str,
        judge: Dict[str, Any],
        rollup_used: List[str],
    ):
        payload = {
            "minute_start": str(minute_start),
            "minute_end": str(minute_end),
            "agenda": agenda,
            "recent": recent_text,
            "rollup": "\n---\n".join(rollup_used),
            "is_drift": str(bool(judge.get("is_drift", False))).lower(),
            "level": _safe_strip(str(judge.get("level", "unknown"))),
            "confidence": str(judge.get("confidence", 0.0)),
            "reason": _safe_strip(str(judge.get("reason", ""))),
            "reminder": _safe_strip(str(judge.get("reminder", ""))),
            "related_to_agenda": _safe_strip(str(judge.get("related_to_agenda", ""))),
            "ts": str(int(time.time())),
        }
        await self.redis.xadd(self.drift_events_key, payload, maxlen=5000, approximate=True)

    async def tick_once(self):
        now = int(time.time())
        current_minute_start = self._minute_start(now)

        # 정각 기준으로 "직전 1분"만 검사한다.
        # 예: now=13:10:02 -> 검사 대상은 13:09:00~13:10:00
        if current_minute_start <= self._last_checked_minute_start:
            return

        minute_end = current_minute_start
        minute_start = minute_end - 60

        # 아직 1분이 완전히 끝난 상태에서만 체크(정확히는 now가 minute_end보다 커야 함)
        if now < minute_end:
            return

        # agenda = await self._get_current_agenda()
        agenda = "회의 안건: 프로젝트 진행 상황 논의"
        rollups = await self._fetch_recent_rollups()

        segs = await self._fetch_final_segs_in_range(minute_start, minute_end)
        if not segs:
            # 아무 말 없으면 drift 판단도 의미 없음. 체크만 진행.
            self._last_checked_minute_start = current_minute_start
            return

        # 최근 1분 텍스트 구성
        lines = [f"[spk{ s.speaker }] {s.text}" for s in segs]
        recent_text = build_context_window_text(lines, max_chars=self.utter_max_chars)
        if not recent_text.strip():
            self._last_checked_minute_start = current_minute_start
            return

        # rollup은 최신 N개만 사용(최근 문맥)
        rollup_used = [r.summary for r in rollups[: self.use_rollup_n]]

        # 안건이 없으면 unknown 처리(그래도 이벤트는 남겨서 디버깅 가능하게)
        if not agenda:
            judge = {
                "is_drift": False,
                "level": "unknown",
                "confidence": 0.0,
                "reason": "현재 선택된 안건(agenda)이 없어 이탈 판단을 확정할 수 없음.",
                "reminder": "현재 안건이 설정되지 않았어요. 안건을 선택해 주세요.",
                "related_to_agenda": "",
            }
            await self._write_drift_event(minute_start, minute_end, agenda, recent_text, judge, rollup_used)
            self._last_checked_minute_start = current_minute_start
            return

        judge = await llm_drift_judge(
            agenda=agenda,
            rollup_summaries=rollup_used,
            recent_utterances=recent_text,
            strictness=self.strictness,
        )

        await self._write_drift_event(minute_start, minute_end, agenda, recent_text, judge, rollup_used)
        self._last_checked_minute_start = current_minute_start

    async def run_forever(self):
        while True:
            try:
                await self.tick_once()
            except Exception as e:
                print("[drift-check] error:", repr(e))
            await asyncio.sleep(self.tick_every_sec)


async def main():
    # 너 기존 코드처럼 localhost로 박아도 되는데,
    # 운영/외부 Redis면 REDIS_URL 쓰는게 맞다.
    # redis_url = os.getenv("REDIS_URL", "").strip()
    # if redis_url:
    #     redis = Redis.from_url(redis_url, decode_responses=False)
    # else:
    redis = Redis(host="localhost", port=6379, decode_responses=False)

    worker = DriftCheckWorker(
        redis,
        meeting_id=os.getenv("MEETING_ID", "dev-meeting"),
        tick_every_sec=5,
        strictness=os.getenv("DRIFT_STRICTNESS", "mid"),  # low/mid/high
        use_rollup_n=2,
    )
    await worker.run_forever()


if __name__ == "__main__":
    asyncio.run(main())
