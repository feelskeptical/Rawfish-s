# drift_check_worker.py
import asyncio
import json
import time
import os
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from redis.asyncio import Redis
"""
아래 코드는 LLM 호출 부분을 stub로 뺐다.
너가 쓰는 LLM API(오픈AI든 사내든) 붙일 때는 call_llm_judge()만 바꾸면 된다.
"""

# -------------------------
# Data models
# -------------------------
@dataclass
class FinalSeg:
    ts: int
    speaker: int
    start_cs: int
    end_cs: int
    text: str


@dataclass
class LLMJudgeResult:
    off_topic: bool
    current_topic: str
    why: str
    confidence: float
    recovery_suggestion: str


# -------------------------
# Helpers
# -------------------------
def _decode(x) -> str:
    if x is None:
        return ""
    if isinstance(x, (bytes, bytearray)):
        return x.decode("utf-8", errors="ignore")
    return str(x)


def _to_int(x, default=0) -> int:
    try:
        return int(x)
    except Exception:
        return default


def build_context_window_text(lines: List[str], max_chars: int = 2500) -> str:
    buf: List[str] = []
    total = 0
    for s in reversed(lines):
        t = (s or "").strip()
        if not t:
            continue
        total += len(t)
        buf.append(t)
        if total >= max_chars:
            break
    return "\n".join(reversed(buf))


# -------------------------
# LLM (stub)
# -------------------------
async def call_llm_judge_stub(
    agenda_title: str,
    agenda_desc: str,
    mem_5m: List[str],
    mem_1m: str,
    evidence_raw: str,
) -> LLMJudgeResult:
    """
    실제 LLM API로 교체할 부분.
    지금은 테스트용으로 '키워드가 거의 없으면 off-topic' 같은 가짜 로직.
    """
    # 매우 거친 더미 판정: agenda_title 단어가 evidence에 없으면 off-topic으로 치자(테스트용)
    off = (agenda_title.strip() and agenda_title.strip() not in evidence_raw)
    return LLMJudgeResult(
        off_topic=off,
        current_topic=("안건과 무관한 다른 이야기" if off else "선택 안건 관련 논의"),
        why=("최근 발화 근거 기반(더미)" if evidence_raw else "근거 부족(더미)"),
        confidence=(0.6 if off else 0.7),
        recovery_suggestion=("다시 안건으로 돌아가겠습니다." if off else "계속 진행하겠습니다."),
    )


# -------------------------
# Drift worker
# -------------------------
class DriftCheckWorker:
    """
    1분마다:
    - current agenda 읽기
    - mem(1m/5m) 읽기
    - final raw 증거 읽기
    - 게이트 -> 필요 시 LLM
    - 상태 머신 업데이트
    - 상태 변경 시 이벤트 발행
    """

    def __init__(
        self,
        redis: Redis,
        meeting_id: str,
        every_sec: int = 60,
        lookback_raw_sec: int = 60,
        max_read_final: int = 800,
        lock_ttl_sec: int = 50,
    ):
        self.redis = redis
        self.meeting_id = meeting_id
        self.every_sec = every_sec
        self.lookback_raw_sec = lookback_raw_sec
        self.max_read_final = max_read_final
        self.lock_ttl_sec = lock_ttl_sec

        # Keys
        self.final_stream_key = f"stt:{meeting_id}:final:stream"
        self.rollup_1m_key = f"meeting:{meeting_id}:mem:rollup:1m"
        self.rollup_5m_key = f"meeting:{meeting_id}:mem:rollup:5m"
        self.agenda_current_key = f"meeting:{meeting_id}:agenda:current"
        self.state_key = f"meeting:{meeting_id}:drift:state"
        self.events_channel = f"meeting:{meeting_id}:events"
        self.lock_key = f"meeting:{meeting_id}:drift:lock"

        # 상태 머신 파라미터(시작값)
        self.enter_suspect_score = 0.35  # 게이트 점수 낮으면 suspect
        self.enter_off_count = 2         # suspect 연속 2회면 OFF 판정(LLM로 확정)
        self.exit_on_high_count = 2      # high 2회면 복귀

    # ---------- Redis reads ----------
    async def _get_current_agenda(self) -> Tuple[str, int, str, str]:
        """
        returns: (agenda_id, version, title, desc)
        """
        h = await self.redis.hgetall(self.agenda_current_key)
        agenda_id = _decode(h.get(b"agenda_id") if b"agenda_id" in h else h.get("agenda_id"))
        version = _to_int(_decode(h.get(b"version") if b"version" in h else h.get("version")), 0)
        title = _decode(h.get(b"title") if b"title" in h else h.get("title"))
        desc = _decode(h.get(b"desc") if b"desc" in h else h.get("desc"))
        return agenda_id, version, title, desc

    async def _get_state(self) -> Dict[str, str]:
        h = await self.redis.hgetall(self.state_key)
        # decode to str
        out = {}
        for k, v in h.items():
            out[_decode(k)] = _decode(v)
        return out

    async def _set_state(self, updates: Dict[str, str]):
        if not updates:
            return
        await self.redis.hset(self.state_key, mapping=updates)

    async def _get_latest_rollup_1m(self) -> str:
        items = await self.redis.xrevrange(self.rollup_1m_key, max="+", min="-", count=1)
        if not items:
            return ""
        _id, fields = items[0]
        summary = _decode(fields.get(b"summary") if b"summary" in fields else fields.get("summary"))
        return summary.strip()

    async def _get_latest_rollup_5m(self, count: int = 2) -> List[str]:
        items = await self.redis.xrevrange(self.rollup_5m_key, max="+", min="-", count=count)
        out: List[str] = []
        for _id, fields in reversed(items):  # 오래된 것부터
            summary = _decode(fields.get(b"summary") if b"summary" in fields else fields.get("summary")).strip()
            if summary:
                out.append(summary)
        return out

    async def _get_recent_final_raw_lines(self, now_ts: int) -> List[str]:
        """
        final_stream에서 최근 lookback_raw_sec 내 text만 수집
        전제: entry에 ts 필드가 있어야 함.
        """
        cutoff = now_ts - self.lookback_raw_sec
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read_final)

        lines: List[str] = []
        for _id, fields in entries:
            ts_raw = fields.get(b"ts") if b"ts" in fields else fields.get("ts")
            ts = _to_int(_decode(ts_raw), 0)
            if ts == 0:
                continue
            if ts < cutoff:
                break

            text = _decode(fields.get(b"text") if b"text" in fields else fields.get("text")).strip()
            if text:
                lines.append(text)

        lines.reverse()  # 시간순
        return lines

    # ---------- Gate ----------
    def _cheap_gate_score(self, agenda_title: str, agenda_desc: str, mem_1m: str, raw: str) -> float:
        """
        임베딩이 아직 없다면: '단어 겹침' 기반의 아주 싼 점수라도 써라.
        점수는 0~1 대충.
        """
        # 비교 대상 텍스트: title + desc에서 단어 뽑기
        base = f"{agenda_title} {agenda_desc}".strip()
        if not base:
            return 0.0

        def words(s: str) -> set:
            # 초보용 간단 토크나이저(한글은 완벽하지 않지만 게이트로는 충분)
            s = s.replace(",", " ").replace(".", " ").replace(":", " ").replace("/", " ")
            return {w.strip() for w in s.split() if len(w.strip()) >= 2}

        a = words(base)
        b = words(f"{mem_1m}\n{raw}")
        if not a or not b:
            return 0.0

        inter = len(a & b)
        # 분모는 안건 단어 수
        return min(1.0, inter / max(1, len(a)))

    # ---------- State transition ----------
    def _transition(
        self,
        prev_state: str,
        low_count: int,
        high_count: int,
        gate_score: float,
        llm_off_topic: Optional[bool],
    ) -> Tuple[str, int, int, bool]:
        """
        returns: (new_state, new_low_count, new_high_count, need_llm_now?)
        """
        state = prev_state or "ON_TRACK"
        need_llm = False

        # 1) 게이트로 SUSPECT 누적
        if gate_score < self.enter_suspect_score:
            low_count += 1
            high_count = 0
        else:
            high_count += 1
            low_count = 0

        # 2) 상태 전이
        if state == "ON_TRACK":
            if low_count >= 1:
                state = "SUSPECT"
                # SUSPECT 들어오면 LLM은 '바로'가 아니라 2회 연속 때 권장
        elif state == "SUSPECT":
            if low_count >= self.enter_off_count:
                # 여기서 LLM으로 확정 받는 게 안정적
                need_llm = True
            if high_count >= 1:
                # 한 번만 좋아져도 ON_TRACK로 돌아가는 건 취향. 여기선 1회로 복귀.
                state = "ON_TRACK"
                low_count = 0
                high_count = 0
        elif state == "OFF_TRACK":
            # OFF_TRACK은 쉽게 복귀시키면 깜빡임. high_count 2회 추천.
            if high_count >= self.exit_on_high_count:
                state = "ON_TRACK"
                low_count = 0
                high_count = 0

        # 3) LLM 결과가 있으면 반영(확정)
        if llm_off_topic is not None:
            if llm_off_topic:
                state = "OFF_TRACK"
                low_count = 0
                high_count = 0
            else:
                state = "ON_TRACK"
                low_count = 0
                high_count = 0

        return state, low_count, high_count, need_llm

    # ---------- Event ----------
    async def _publish_event(self, payload: Dict):
        await self.redis.publish(self.events_channel, json.dumps(payload, ensure_ascii=False))

    # ---------- Lock ----------
    async def _acquire_lock(self) -> bool:
        # SET key value NX EX ttl
        ok = await self.redis.set(self.lock_key, str(int(time.time())), nx=True, ex=self.lock_ttl_sec)
        return bool(ok)

    async def tick_once(self):
        now_ts = int(time.time())

        # 멀티 인스턴스 방지 락
        if not await self._acquire_lock():
            return

        agenda_id, agenda_ver, agenda_title, agenda_desc = await self._get_current_agenda()
        if not agenda_id:
            # 안건 선택이 없으면 판단하지 않는다.
            return

        # 상태 읽기
        st = await self._get_state()
        prev_state = st.get("state", "ON_TRACK")
        low_count = _to_int(st.get("low_count", "0"), 0)
        high_count = _to_int(st.get("high_count", "0"), 0)
        agenda_seen = _to_int(st.get("agenda_version_seen", "0"), 0)

        # 안건 바뀌었으면 상태 초기화
        if agenda_ver != 0 and agenda_seen != agenda_ver:
            prev_state = "ON_TRACK"
            low_count = 0
            high_count = 0

        # 메모리/근거 수집
        mem_1m = await self._get_latest_rollup_1m()
        mem_5m = await self._get_latest_rollup_5m(count=2)
        raw_lines = await self._get_recent_final_raw_lines(now_ts)
        evidence_raw = build_context_window_text(raw_lines, max_chars=2500)

        # 게이트 점수
        gate_score = self._cheap_gate_score(agenda_title, agenda_desc, mem_1m, evidence_raw)

        # 1차 전이(LLM 없이)
        new_state, new_low, new_high, need_llm = self._transition(
            prev_state=prev_state,
            low_count=low_count,
            high_count=high_count,
            gate_score=gate_score,
            llm_off_topic=None,
        )

        llm_res: Optional[LLMJudgeResult] = None

        # LLM 호출 조건:
        # - SUSPECT에서 low_count 누적이 충분할 때
        # - 또는 gate_score가 아주 낮을 때(원하면 추가)
        if need_llm:
            llm_res = await call_llm_judge_stub(
                agenda_title=agenda_title,
                agenda_desc=agenda_desc,
                mem_5m=mem_5m,
                mem_1m=mem_1m,
                evidence_raw=evidence_raw,
            )
            # LLM 결과 반영
            new_state, new_low, new_high, _ = self._transition(
                prev_state=new_state,
                low_count=new_low,
                high_count=new_high,
                gate_score=gate_score,
                llm_off_topic=llm_res.off_topic,
            )

        # 상태 저장
        await self._set_state(
            {
                "state": new_state,
                "low_count": str(new_low),
                "high_count": str(new_high),
                "last_checked_ts": str(now_ts),
                "agenda_version_seen": str(agenda_ver),
                "gate_score": f"{gate_score:.3f}",
            }
        )

        # 상태 변화가 있을 때만 이벤트 발행
        if new_state != prev_state:
            payload = {
                "type": "AGENDA_DRIFT",
                "meetingId": self.meeting_id,
                "agendaId": agenda_id,
                "state": new_state,
                "prevState": prev_state,
                "gateScore": gate_score,
                "ts": now_ts,
            }
            if llm_res:
                payload.update(
                    {
                        "offTopic": llm_res.off_topic,
                        "currentTopic": llm_res.current_topic,
                        "why": llm_res.why,
                        "confidence": llm_res.confidence,
                        "recoverySuggestion": llm_res.recovery_suggestion,
                    }
                )
            await self._publish_event(payload)

    async def run_forever(self):
        while True:
            try:
                await self.tick_once()
            except Exception as e:
                print("[drift-check] error:", repr(e))
            await asyncio.sleep(self.every_sec)


async def main():
    redis = Redis(host="localhost", port=6379, decode_responses=False)
    worker = DriftCheckWorker(redis, meeting_id="dev-meeting", every_sec=60)
    await worker.run_forever()


if __name__ == "__main__":
    asyncio.run(main())
