# rollup_5m_bucket_worker.py
import asyncio
from typing import Dict, List, Tuple

from redis.asyncio import Redis

from llm_client import LLMClient, env_llm_config, join_lines, clamp_text, now_ts


def stream_key_final(meeting_id: str) -> str:
    return f"stt:{meeting_id}:final:stream"


def stream_key_rollup_5m(meeting_id: str) -> str:
    return f"stt:{meeting_id}:rollup:5m"


def stream_key_drift_events(meeting_id: str) -> str:
    return f"stt:{meeting_id}:drift:events"


def state_key(meeting_id: str) -> str:
    return f"stt:{meeting_id}:worker_state"


def _to_int(x, default=0) -> int:
    try:
        return int(float(x))
    except Exception:
        return default


def align_5m(ts: int) -> int:
    return (ts // 300) * 300  # 300s = 5m


async def fetch_final_by_ts(redis: Redis, key: str, ts_from: int, ts_to: int, max_count: int = 5000) -> List[Dict]:
    items = await redis.xrevrange(key, max="+", min="-", count=max_count)
    out = []
    for entry_id, fields in reversed(items):
        ts = _to_int(fields.get(b"ts") or fields.get("ts"), 0)
        if ts < ts_from or ts > ts_to:
            continue
        text = fields.get(b"text") or fields.get("text") or b""
        if isinstance(text, bytes):
            text = text.decode("utf-8", errors="ignore")
        out.append({"id": entry_id, "ts": ts, "text": text})
    return out


async def fetch_drift_events_overlap(redis: Redis, key: str, ts_from: int, ts_to: int, max_count: int = 2000) -> List[Dict]:
    """
    drift events stream에서 최근 것부터 긁고, overlap만 필터
    """
    items = await redis.xrevrange(key, max="+", min="-", count=max_count)
    out = []
    for _id, fields in items:
        s = _to_int(fields.get(b"start_ts") or fields.get("start_ts"), 0)
        e = _to_int(fields.get(b"end_ts") or fields.get("end_ts"), 0)
        if e < ts_from or s > ts_to:
            continue
        severity = fields.get(b"severity") or fields.get("severity") or b"weak"
        reason = fields.get(b"reason") or fields.get("reason") or b""
        if isinstance(severity, bytes):
            severity = severity.decode("utf-8", errors="ignore")
        if isinstance(reason, bytes):
            reason = reason.decode("utf-8", errors="ignore")
        out.append({"start_ts": s, "end_ts": e, "severity": severity, "reason": reason})
    return out


def split_on_off_topic(final_items: List[Dict], drift_events: List[Dict]) -> Tuple[List[str], List[str]]:
    """
    drift 범위에 들어가면 off_topic
    """
    off_ranges = [(ev["start_ts"], ev["end_ts"]) for ev in drift_events]
    on_lines, off_lines = [], []
    for it in final_items:
        ts = it["ts"]
        text = (it["text"] or "").strip()
        if not text:
            continue
        is_off = False
        for s, e in off_ranges:
            if s <= ts <= e:
                is_off = True
                break
        (off_lines if is_off else on_lines).append(text)
    return on_lines, off_lines


async def read_agenda(redis: Redis, meeting_id: str) -> str:
    key = f"stt:{meeting_id}:agenda"
    agenda = await redis.hget(key, "text")
    if not agenda:
        return ""
    if isinstance(agenda, bytes):
        agenda = agenda.decode("utf-8", errors="ignore")
    return agenda.strip()


def build_prompt_rollup(agenda_text: str, window_start: int, window_end: int, on_lines: List[str], off_lines: List[str]) -> Tuple[str, str]:
    system = (
        "You are a meeting summarizer for a single agenda.\n"
        "Return ONLY valid JSON. No markdown.\n"
        "JSON schema:\n"
        "{"
        "\"on_topic\": string,"
        "\"off_topic\": string"
        "}\n"
        "Rules:\n"
        "- on_topic: summarize only agenda-related content.\n"
        "- off_topic: summarize off-topic chatter briefly (1-2 sentences). If none, return empty string.\n"
        "- Keep both concise and factual."
    )

    user = (
        f"[AGENDA]\n{agenda_text}\n\n"
        f"[WINDOW_TS]\nstart={window_start}, end={window_end}\n\n"
        f"[ON_TOPIC_TRANSCRIPT]\n{join_lines(on_lines, max_chars=4500)}\n\n"
        f"[OFF_TOPIC_TRANSCRIPT]\n{join_lines(off_lines, max_chars=1500)}\n\n"
        "Create on_topic and off_topic summaries."
    )
    return system, user


class Rollup5mBucketWorker:
    def __init__(self, redis: Redis, meeting_id: str, every_sec: int = 5):
        self.redis = redis
        self.meeting_id = meeting_id
        self.every_sec = every_sec
        self.llm = LLMClient(env_llm_config())

    async def run_forever(self):
        while True:
            try:
                await self.tick()
            except Exception as e:
                print("[rollup5m] tick error:", e)
            await asyncio.sleep(self.every_sec)

    async def tick(self):
        # agenda_text = await read_agenda(self.redis, self.meeting_id)
        # if not agenda_text:
        #     return
        agenda_text = "안건이탈 회의 서비스 개발 방향 논의"

        t_now = now_ts()
        current_bucket_start = align_5m(t_now)
        # "완료된 버킷"만 요약(현재 진행중인 5분은 건드리지 않음)
        bucket_to_close_end = current_bucket_start - 1
        bucket_to_close_start = bucket_to_close_end - 299

        # 마지막 처리 버킷 확인
        st_key = state_key(self.meeting_id)
        last_done = await self.redis.hget(st_key, "rollup5m_last_end_ts")
        last_done = _to_int(last_done, 0)

        # 이미 처리했으면 스킵
        if bucket_to_close_end <= last_done:
            return

        # 해당 5분 transcript 수집
        final_key = stream_key_final(self.meeting_id)
        final_items = await fetch_final_by_ts(self.redis, final_key, bucket_to_close_start, bucket_to_close_end)
        if not final_items:
            # 빈 구간도 처리 표시만 (나중에 계속 재시도하지 않게)
            await self.redis.hset(st_key, mapping={"rollup5m_last_end_ts": bucket_to_close_end})
            return

        # drift 이벤트 겹치는 것 가져와 분리
        drift_key = stream_key_drift_events(self.meeting_id)
        drift_events = await fetch_drift_events_overlap(self.redis, drift_key, bucket_to_close_start, bucket_to_close_end)

        on_lines, off_lines = split_on_off_topic(final_items, drift_events)

        system, user = build_prompt_rollup(
            agenda_text=agenda_text,
            window_start=bucket_to_close_start,
            window_end=bucket_to_close_end,
            on_lines=on_lines,
            off_lines=off_lines,
        )


        out = self.llm.chat_json(system=system, user=user)
        
        on_sum = clamp_text(out.get("on_topic", ""), 2000)
        off_sum = clamp_text(out.get("off_topic", ""), 800)

        # 저장
        rollup_key = stream_key_rollup_5m(self.meeting_id)
        await self.redis.xadd(rollup_key, fields={
            "bucket_start_ts": bucket_to_close_start,
            "bucket_end_ts": bucket_to_close_end,
            "on_topic": on_sum,
            "off_topic": off_sum,
            "created_at": now_ts(),
        })

        # 상태 업데이트
        await self.redis.hset(st_key, mapping={"rollup5m_last_end_ts": bucket_to_close_end})
