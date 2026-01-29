# drift_check_worker.py
import asyncio
import json
import os
from typing import Dict, List, Optional, Tuple

from redis.asyncio import Redis

from llm_client import LLMClient, env_llm_config, join_lines, clamp_text, now_ts


def stream_key_final(meeting_id: str) -> str:
    return f"stt:{meeting_id}:final:stream"


def stream_key_drift(meeting_id: str) -> str:
    return f"stt:{meeting_id}:drift:events"


def state_key(meeting_id: str) -> str:
    return f"stt:{meeting_id}:worker_state"


def _to_int(x, default=0) -> int:
    try:
        return int(float(x))
    except Exception:
        return default


async def fetch_final_by_ts(redis: Redis, key: str, ts_from: int, ts_to: int, max_count: int = 2000) -> List[Dict]:
    """
    XREVRANGE로 최근에서 긁고 ts로 필터링 (Redis Stream은 ts index가 없으니 현실적인 방식)
    - entry field에 ts(unix sec)가 있어야 한다.
    """
    items = await redis.xrevrange(key, max="+", min="-", count=max_count)
    out = []
    for entry_id, fields in reversed(items):  # 시간 순서로 재정렬
        ts = _to_int(fields.get(b"ts") or fields.get("ts"), 0)
        if ts < ts_from or ts > ts_to:
            continue
        text = fields.get(b"text") or fields.get("text") or b""
        if isinstance(text, bytes):
            text = text.decode("utf-8", errors="ignore")
        speaker = fields.get(b"speaker") or fields.get("speaker")
        if isinstance(speaker, bytes):
            speaker = speaker.decode("utf-8", errors="ignore")
        out.append({"id": entry_id, "ts": ts, "text": text, "speaker": speaker})
    return out


def build_prompt_drift(
    agenda_text: str,
    rollups_5m_on_topic: List[str],
    context_lines: List[str],
    eval_lines: List[str],
    eval_start_ts: int,
    eval_end_ts: int,
) -> Tuple[str, str]:
    system = (
        "You are a strict meeting agenda drift detector.\n"
        "Return ONLY valid JSON. No markdown. No extra keys.\n"
        "If you cannot decide, choose is_offtopic=false.\n"
        "Evidence must be verbatim excerpt from EVAL_TEXT only.\n"
        "JSON schema:\n"
        "{"
        "\"is_offtopic\": boolean,"
        "\"severity\": \"weak\"|\"mid\"|\"strong\","
        "\"reason\": string,"
        "\"evidence_text\": string"
        "}"
    )

    rollups = "\n".join([f"- {clamp_text(r, 400)}" for r in rollups_5m_on_topic[-6:]])  # 최근 6개 제한

    user = (
        f"[AGENDA]\n{agenda_text.strip()}\n\n"
        f"[PREV_5M_ROLLUPS_ON_TOPIC]\n{rollups if rollups else '(none)'}\n\n"
        f"[CONTEXT_TEXT]\n{join_lines(context_lines, max_chars=1500)}\n\n"
        f"[EVAL_TEXT]\n{join_lines(eval_lines, max_chars=2500)}\n\n"
        f"[EVAL_WINDOW_TS]\nstart={eval_start_ts}, end={eval_end_ts}\n\n"
        "Decide whether EVAL_TEXT is off-topic from AGENDA.\n"
        "Use CONTEXT_TEXT only to interpret references, but judge based on EVAL_TEXT.\n"
        "If off-topic, provide severity and short reason.\n"
        "Evidence_text must be a short excerpt (<=300 chars) from EVAL_TEXT."
    )
    return system, user


async def get_last_rollups_on_topic(redis: Redis, meeting_id: str, count: int = 6) -> List[str]:
    key = f"stt:{meeting_id}:rollup:5m"
    items = await redis.xrevrange(key, max="+", min="-", count=count)
    out = []
    for _id, fields in reversed(items):
        txt = fields.get(b"on_topic") or fields.get("on_topic") or b""
        if isinstance(txt, bytes):
            txt = txt.decode("utf-8", errors="ignore")
        if txt.strip():
            out.append(txt.strip())
    return out


async def read_agenda(redis: Redis, meeting_id: str) -> str:
    """
    너희 시스템에서 '현재 안건' 저장 위치가 다를 수 있음.
    여기서는 Hash field로 가정.
    """
    key = f"stt:{meeting_id}:agenda"
    agenda = await redis.hget(key, "text")
    if not agenda:
        return ""
    if isinstance(agenda, bytes):
        agenda = agenda.decode("utf-8", errors="ignore")
    return agenda.strip()


async def load_active_drift_event(redis: Redis, meeting_id: str) -> Optional[Dict]:
    """
    병합을 위해 "마지막 이벤트"를 가져온다.
    """
    key = stream_key_drift(meeting_id)
    items = await redis.xrevrange(key, max="+", min="-", count=1)
    if not items:
        return None
    _id, fields = items[0]
    def get(name: str) -> str:
        v = fields.get(name.encode()) or fields.get(name)
        if isinstance(v, bytes):
            return v.decode("utf-8", errors="ignore")
        return str(v) if v is not None else ""
    return {
        "stream_id": _id,
        "start_ts": _to_int(get("start_ts")),
        "end_ts": _to_int(get("end_ts")),
        "severity": get("severity"),
        "reason": get("reason"),
        "evidence_text": get("evidence_text"),
    }


def severity_rank(s: str) -> int:
    return {"weak": 1, "mid": 2, "strong": 3}.get((s or "").strip(), 0)


async def append_or_merge_drift(
    redis: Redis,
    meeting_id: str,
    agenda_id: str,
    start_ts: int,
    end_ts: int,
    severity: str,
    reason: str,
    evidence_text: str,
    merge_gap_sec: int = 10,
):
    """
    연속 드리프트는 하나로 합친다.
    - 'update stream entry'는 불가능하니, 합칠 때는 "새 이벤트"로 다시 쓰는 게 아니라
      '활성 이벤트 id' 같은 별도 키로 관리하는 방식이 이상적이지만,
      여기서는 단순히 "gap 작으면 end_ts만 늘린 새 이벤트"를 쓰는 대신,
      'active event state'를 hash로 저장해 최종적으로 정리하도록 설계한다.
    - 지금은 구현 단순화를 위해: gap 작으면 "active hash"에 저장/갱신.
    """
    active_key = f"stt:{meeting_id}:drift:active"
    active = await redis.hgetall(active_key)

    if active:
        a_start = _to_int(active.get(b"start_ts") or active.get("start_ts"))
        a_end = _to_int(active.get(b"end_ts") or active.get("end_ts"))
        a_sev = (active.get(b"severity") or active.get("severity") or b"").decode() if isinstance(active.get(b"severity"), bytes) else (active.get("severity") or "")
        if start_ts <= a_end + merge_gap_sec:
            # merge
            new_end = max(a_end, end_ts)
            new_sev = severity if severity_rank(severity) >= severity_rank(a_sev) else a_sev
            await redis.hset(active_key, mapping={
                "agenda_id": agenda_id,
                "start_ts": a_start,
                "end_ts": new_end,
                "severity": new_sev,
                "reason": clamp_text(reason, 200),
                "evidence_text": clamp_text(evidence_text, 300),
                "updated_at": now_ts(),
            })
            return

    # start new active drift
    await redis.hset(active_key, mapping={
        "agenda_id": agenda_id,
        "start_ts": start_ts,
        "end_ts": end_ts,
        "severity": severity,
        "reason": clamp_text(reason, 200),
        "evidence_text": clamp_text(evidence_text, 300),
        "updated_at": now_ts(),
    })


async def flush_active_drift(redis: Redis, meeting_id: str):
    """
    active drift가 끝났다고 판단되면(이번 분이 off-topic이 아니면) drift events stream에 확정 기록한다.
    """
    active_key = f"stt:{meeting_id}:drift:active"
    active = await redis.hgetall(active_key)
    if not active:
        return

    def get(name: str) -> str:
        v = active.get(name.encode()) or active.get(name)
        if isinstance(v, bytes):
            return v.decode("utf-8", errors="ignore")
        return str(v) if v is not None else ""

    key = stream_key_drift(meeting_id)
    await redis.xadd(key, fields={
        "agenda_id": get("agenda_id"),
        "start_ts": get("start_ts"),
        "end_ts": get("end_ts"),
        "severity": get("severity"),
        "reason": get("reason"),
        "evidence_text": get("evidence_text"),
        "created_at": now_ts(),
    })
    await redis.delete(active_key)


class DriftCheckWorker:
    def __init__(self, redis: Redis, meeting_id: str, every_sec: int = 60):
        self.redis = redis
        self.meeting_id = meeting_id
        self.every_sec = every_sec
        self.llm = LLMClient(env_llm_config())

    async def run_forever(self):
        while True:
            try:
                await self.tick()
            except Exception as e:
                # 운영에서는 로깅 해라.
                print("[drift] tick error:", e)
            await asyncio.sleep(self.every_sec)

    async def tick(self):
        agenda_text = await read_agenda(self.redis, self.meeting_id)
        if not agenda_text:
            print("[drift] no agenda, skip")
            # 안건 없으면 드리프트 판정 불가. 조용히 스킵.
            return

        # 최근 60초 = eval, 직전 30초 = context
        t_now = now_ts()
        eval_end = t_now
        eval_start = t_now - 60
        ctx_start = eval_start - 30
        ctx_end = eval_start - 1

        final_key = stream_key_final(self.meeting_id)
        ctx_items = await fetch_final_by_ts(self.redis, final_key, ctx_start, ctx_end)
        eval_items = await fetch_final_by_ts(self.redis, final_key, eval_start, eval_end)

        context_lines = [f"{it['text']}" for it in ctx_items if it["text"].strip()]
        eval_lines = [f"{it['text']}" for it in eval_items if it["text"].strip()]
        if not eval_lines:
            # 평가할 텍스트가 없으면 active drift도 종료 처리
            await flush_active_drift(self.redis, self.meeting_id)
            return

        rollups = await get_last_rollups_on_topic(self.redis, self.meeting_id, count=6)

        system, user = build_prompt_drift(
            agenda_text=agenda_text,
            rollups_5m_on_topic=rollups,
            context_lines=context_lines,
            eval_lines=eval_lines,
            eval_start_ts=eval_start,
            eval_end_ts=eval_end,
        )

        out = self.llm.chat_json(system=system, user=user)

        is_off = bool(out.get("is_offtopic", False))
        if not is_off:
            # 드리프트 종료 확정(있으면 flush)
            await flush_active_drift(self.redis, self.meeting_id)
            return

        severity = (out.get("severity") or "weak").strip()
        if severity not in ("weak", "mid", "strong"):
            severity = "weak"

        reason = clamp_text(out.get("reason", ""), 200)
        evidence = clamp_text(out.get("evidence_text", ""), 300)

        # 이벤트는 eval window 범위로 기록
        await append_or_merge_drift(
            self.redis,
            self.meeting_id,
            agenda_id="current",  # 너희가 agenda_id를 갖고 있으면 그걸로
            start_ts=eval_start,
            end_ts=eval_end,
            severity=severity,
            reason=reason,
            evidence_text=evidence,
        )
