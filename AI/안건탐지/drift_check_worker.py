# 안건 이탈 감지 워커
import asyncio
import json
import os
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import httpx
from dotenv import load_dotenv
from redis.asyncio import Redis

load_dotenv()
"""
참고: LLM 호출 로직은 call_llm_judge()에 있다.
LLM 공급자를 바꾸면 이 함수만 교체하면 된다.
"""

# -------------------------
# 데이터 모델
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
    status: str
    risk_score: int
    confidence: float
    reason: str
    message: str
    current_topic: str
    recovery_suggestion: str


# -------------------------
# 헬퍼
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


def normalize_sensitivity(value: str) -> str:
    v = (value or "").strip().lower()
    if v in {"low", "l", "weak"}:
        return "LOW"
    if v in {"high", "h", "strong"}:
        return "HIGH"
    return "MEDIUM"


def load_agenda_checklist(path: Path) -> List[str]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return []
    raw = data.get("agenda_checklist", [])
    items: List[str] = []
    for item in raw:
        text = str(item).strip()
        if text:
            items.append(text)
    return items


def build_summary_context(summaries: List[str]) -> str:
    if not summaries:
        return ""
    lines = [f"{idx + 1}. {s}" for idx, s in enumerate(summaries)]
    return "\n".join(lines)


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
# 대형 언어 모델
# -------------------------
async def call_llm_judge(
    agenda_checklist: List[str],
    summaries_5m: List[str],
    recent_raw: str,
    sensitivity: str,
) -> LLMJudgeResult:
    api_key = os.getenv("GMS_KEY")
    if not api_key:
        raise ValueError("GMS_KEY not found in environment variables")

    agenda_text = "\n".join(f"- {item}" for item in agenda_checklist) if agenda_checklist else "(비어 있음)"
    summaries_text = build_summary_context(summaries_5m) or "(비어 있음)"
    raw_text = recent_raw.strip() or "(비어 있음)"

    system_prompt = (
        "당신은 AI 회의 진행자다. 아래 안건 체크리스트 기준으로 현재 발화가 "
        "안건에서 벗어났는지 판단하라. 현재 안건은 제공되지 않는다. "
        "5분 요약은 배경, 최근 raw 발화는 최신 증거로 사용한다.\n\n"
        f"민감도: {sensitivity}\n"
        "LOW: 가벼운 잡담 허용. MEDIUM: 보통 수준. HIGH: 엄격하게 이탈을 판정.\n\n"
        "반드시 아래 키를 가진 JSON 객체만 반환하라:\n"
        "- status: ON_TRACK | TRANSITION | OFF_TOPIC\n"
        "- risk_score: 0-100 (높을수록 이탈)\n"
        "- confidence: 0-1\n"
        "- reason: 짧은 근거 설명\n"
        "- message: 사용자용 안내 문구\n"
        "- current_topic: 현재 대화 주제 요약\n"
        "- recovery_suggestion: 안건 복귀 제안\n"
        "정보가 부족하면 TRANSITION으로 판단하고 confidence를 낮게 설정하라."
    )

    user_prompt = (
        "[안건 체크리스트]\n"
        f"{agenda_text}\n\n"
        "[5분 요약]\n"
        f"{summaries_text}\n\n"
        "[마지막 요약 이후 최근 Raw 발화]\n"
        f"{raw_text}"
    )

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }
    data = {
        "model": "gpt-4o-mini",
        "messages": [
            {"role": "developer", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0.2,
    }

    async with httpx.AsyncClient() as client:
        response = await client.post(
            "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions",
            headers=headers,
            json=data,
            timeout=40.0,
        )
        response.raise_for_status()
        result = response.json()
        content = result["choices"][0]["message"]["content"]

    try:
        parsed = json.loads(content)
    except Exception:
        parsed = {}

    status = str(parsed.get("status", "TRANSITION")).upper()
    if status not in {"ON_TRACK", "TRANSITION", "OFF_TOPIC"}:
        status = "TRANSITION"

    risk_score = int(_to_int(parsed.get("risk_score", 50), 50))
    confidence = float(parsed.get("confidence", 0.3))
    reason = str(parsed.get("reason", "")).strip()
    message = str(parsed.get("message", "")).strip()
    current_topic = str(parsed.get("current_topic", "")).strip()
    recovery_suggestion = str(parsed.get("recovery_suggestion", "")).strip()

    return LLMJudgeResult(
        status=status,
        risk_score=risk_score,
        confidence=confidence,
        reason=reason,
        message=message,
        current_topic=current_topic,
        recovery_suggestion=recovery_suggestion,
    )


# -------------------------
# 드리프트 워커
# -------------------------
class DriftCheckWorker:
    """
    주기적으로 안건 이탈 여부를 확인한다:
    - 안건/체크리스트 컨텍스트 로드
    - 5분 요약 + 최근 raw 발화 로드
    - 간단한 게이트 점수 -> 필요 시 LLM 판단
    - 상태 업데이트 및 이벤트 발행
    """

    def __init__(
        self,
        redis: Redis,
        meeting_id: str,
        every_sec: int = 60,
        lookback_raw_sec: int = 300,
        max_read_final: int = 800,
        lock_ttl_sec: int = 50,
        sensitivity: str = "medium",
        warmup_sec: int = 300,
        agenda_path: Optional[str] = None,
    ):
        self.redis = redis
        self.meeting_id = meeting_id
        self.every_sec = every_sec
        self.lookback_raw_sec = lookback_raw_sec
        self.max_read_final = max_read_final
        self.lock_ttl_sec = lock_ttl_sec
        self.warmup_sec = warmup_sec
        self.started_at = int(time.time())

        self.sensitivity = normalize_sensitivity(sensitivity)
        self.agenda_path = Path(agenda_path) if agenda_path else Path(__file__).with_name("agenda.txt")
        self.agenda_checklist = load_agenda_checklist(self.agenda_path)

        # 키
        self.final_stream_key = f"stt:{meeting_id}:final:stream"
        self.rollup_1m_key = f"meeting:{meeting_id}:mem:rollup:1m"
        self.rollup_5m_key = f"meeting:{meeting_id}:mem:rollup:5m"
        self.agenda_current_key = f"meeting:{meeting_id}:agenda:current"
        self.state_key = f"meeting:{meeting_id}:drift:state"
        self.events_channel = f"meeting:{meeting_id}:events"
        self.events_stream_key = f"meeting:{meeting_id}:drift:events:stream"
        self.lock_key = f"meeting:{meeting_id}:drift:lock"

        # 기본 임계값 (아래 민감도 설정으로 덮어씀)
        self.enter_suspect_score = 0.35  # 게이트 점수 낮으면 suspect
        self.enter_off_count = 2         # 의심 연속 횟수 -> 모델 호출
        self.exit_on_high_count = 2      # 높은 점수 연속 시 복귀

        sensitivity_cfg = {
            "LOW": {"enter_suspect_score": 0.2, "enter_off_count": 3, "exit_on_high_count": 2},
            "MEDIUM": {"enter_suspect_score": 0.35, "enter_off_count": 2, "exit_on_high_count": 2},
            "HIGH": {"enter_suspect_score": 0.5, "enter_off_count": 1, "exit_on_high_count": 1},
        }
        cfg = sensitivity_cfg.get(self.sensitivity, sensitivity_cfg["MEDIUM"])
        self.enter_suspect_score = cfg["enter_suspect_score"]
        self.enter_off_count = cfg["enter_off_count"]
        self.exit_on_high_count = cfg["exit_on_high_count"]

    # ---------- 레디스 읽기 ----------
    async def _get_current_agenda(self) -> Tuple[str, int, str, str]:
        """
        반환: (agenda_id, version, title, desc)
        """
        h = await self.redis.hgetall(self.agenda_current_key)
        agenda_id = _decode(h.get(b"agenda_id") if b"agenda_id" in h else h.get("agenda_id"))
        version = _to_int(_decode(h.get(b"version") if b"version" in h else h.get("version")), 0)
        title = _decode(h.get(b"title") if b"title" in h else h.get("title"))
        desc = _decode(h.get(b"desc") if b"desc" in h else h.get("desc"))
        return agenda_id, version, title, desc

    async def _get_state(self) -> Dict[str, str]:
        h = await self.redis.hgetall(self.state_key)
        # 바이트 -> 문자열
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
        for _id, fields in reversed(items):  # 오래된 -> 최신
            summary = _decode(fields.get(b"summary") if b"summary" in fields else fields.get("summary")).strip()
            if summary:
                out.append(summary)
        return out

    async def _get_all_rollup_5m(self) -> Tuple[List[str], Optional[int]]:
        items = await self.redis.xrange(self.rollup_5m_key, min="-", max="+")
        summaries: List[str] = []
        last_bucket_end: Optional[int] = None

        for _id, fields in items:
            summary = _decode(fields.get(b"summary") if b"summary" in fields else fields.get("summary")).strip()
            if not summary:
                continue

            start_raw = fields.get(b"bucket_start") if b"bucket_start" in fields else fields.get("bucket_start")
            end_raw = fields.get(b"bucket_end") if b"bucket_end" in fields else fields.get("bucket_end")
            if start_raw is None:
                start_raw = fields.get(b"ts_start") if b"ts_start" in fields else fields.get("ts_start")
            if end_raw is None:
                end_raw = fields.get(b"ts_end") if b"ts_end" in fields else fields.get("ts_end")

            bucket_start = _to_int(_decode(start_raw), 0)
            bucket_end = _to_int(_decode(end_raw), 0)
            if bucket_end:
                last_bucket_end = bucket_end

            if bucket_start and bucket_end:
                summaries.append(f"[{bucket_start}-{bucket_end}] {summary}")
            else:
                summaries.append(summary)

        return summaries, last_bucket_end

    def _audio_sec_from_fields(self, fields) -> int:
        start_raw = fields.get(b"start_cs") if b"start_cs" in fields else fields.get("start_cs")
        end_raw = fields.get(b"end_cs") if b"end_cs" in fields else fields.get("end_cs")
        start_cs = _to_int(_decode(start_raw), 0)
        end_cs = _to_int(_decode(end_raw), 0)
        audio_cs = end_cs if end_cs > 0 else start_cs
        if audio_cs <= 0:
            return 0
        return int(audio_cs // 100)

    async def _get_latest_audio_sec(self) -> int:
        items = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=1)
        if not items:
            return 0
        _id, fields = items[0]
        return self._audio_sec_from_fields(fields)

    async def _get_recent_final_raw_lines(self, cutoff_audio_sec: int) -> List[str]:
        """
        cutoff_audio_sec 이후의 final_stream 텍스트만 수집한다.
        entry에 start_cs/end_cs가 있다고 가정한다.
        """
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read_final)

        lines: List[str] = []
        for _id, fields in entries:
            audio_sec = self._audio_sec_from_fields(fields)
            if audio_sec == 0:
                continue
            if audio_sec < cutoff_audio_sec:
                break

            text = _decode(fields.get(b"text") if b"text" in fields else fields.get("text")).strip()
            if text:
                lines.append(text)

        lines.reverse()  # 시간순
        return lines

    # ---------- 게이트 ----------
    def _cheap_gate_score(self, agenda_items: List[str], summaries: List[str], raw: str) -> float:
        """
        간단한 어휘 겹침 기반 게이트 점수 (0..1).
        """
        # 안건 체크리스트에서 키워드 집합 구성
        base = " ".join(agenda_items).strip()
        if not base:
            return 0.0

        def words(s: str) -> set:
            # 매우 단순한 토크나이징
            s = s.replace(",", " ").replace(".", " ").replace(":", " ").replace("/", " ")
            return {w.strip() for w in s.split() if len(w.strip()) >= 2}

        a = words(base)
        summaries_text = " ".join(summaries)
        b = words(f"{summaries_text}\n{raw}")
        if not a or not b:
            return 0.0

        inter = len(a & b)
        # 안건 키워드 대비 겹침 비율
        return min(1.0, inter / max(1, len(a)))

    # ---------- 상태 전이 ----------
    def _transition(
        self,
        prev_state: str,
        low_count: int,
        high_count: int,
        gate_score: float,
        llm_status: Optional[str],
    ) -> Tuple[str, int, int, bool]:
        """
        반환: (new_state, new_low_count, new_high_count, need_llm_now?)
        """
        state = prev_state or "ON_TRACK"
        if state not in {"ON_TRACK", "SUSPECT", "OFF_TRACK"}:
            state = "ON_TRACK"
        need_llm = False

        # 1) 게이트 점수 -> 낮음/높음 연속 카운트 갱신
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
                # 의심 상태 진입: 낮은 점수 연속일 때만 모델 호출
        elif state == "SUSPECT":
            if low_count >= self.enter_off_count:
                # 낮은 점수 연속이 충분하면 모델로 확정
                need_llm = True
            if high_count >= 1:
                # 점수 회복 시 빠른 복귀
                state = "ON_TRACK"
                low_count = 0
                high_count = 0
        elif state == "OFF_TRACK":
            # 이탈 상태는 높은 점수 연속일 때 복귀
            if high_count >= self.exit_on_high_count:
                state = "ON_TRACK"
                low_count = 0
                high_count = 0

        # 3) 모델 결과로 최종 확정
        if llm_status is not None:
            if llm_status == "OFF_TOPIC":
                state = "OFF_TRACK"
                low_count = 0
                high_count = 0
            else:
                state = "ON_TRACK"
                low_count = 0
                high_count = 0

        return state, low_count, high_count, need_llm

    # ---------- 이벤트 ----------
    async def _publish_event(self, payload: Dict):
        await self.redis.publish(self.events_channel, json.dumps(payload, ensure_ascii=False))

    async def _record_transition_event(self, payload: Dict):
        event = {
            "type": payload.get("type", "AGENDA_DRIFT"),
            "meetingId": str(payload.get("meetingId", "")),
            "agendaId": str(payload.get("agendaId", "")),
            "state": str(payload.get("state", "")),
            "prevState": str(payload.get("prevState", "")),
            "gateScore": str(payload.get("gateScore", "")),
            "ts": str(payload.get("ts", "")),
            "sensitivity": str(payload.get("sensitivity", "")),
            "summaryCount": str(payload.get("summaryCount", "")),
        }
        if "status" in payload:
            event.update(
                {
                    "status": str(payload.get("status", "")),
                    "riskScore": str(payload.get("riskScore", "")),
                    "confidence": str(payload.get("confidence", "")),
                    "reason": str(payload.get("reason", "")),
                    "message": str(payload.get("message", "")),
                    "currentTopic": str(payload.get("currentTopic", "")),
                    "recoverySuggestion": str(payload.get("recoverySuggestion", "")),
                }
            )
        await self.redis.xadd(self.events_stream_key, event, maxlen=2000, approximate=True)

    # ---------- 락 ----------
    async def _acquire_lock(self) -> bool:
        # 레디스 설정 명령(옵션 포함)
        ok = await self.redis.set(self.lock_key, str(int(time.time())), nx=True, ex=self.lock_ttl_sec)
        return bool(ok)

    async def tick_once(self):
        now_ts = int(time.time())

        # 멀티 인스턴스 충돌 방지용 락
        if not await self._acquire_lock():
            return

        agenda_id, agenda_ver, agenda_title, agenda_desc = await self._get_current_agenda()
        if now_ts - self.started_at < self.warmup_sec:
            await self._set_state(
                {
                    "state": "WARMUP",
                    "warmup_until": str(self.started_at + self.warmup_sec),
                    "last_checked_ts": str(now_ts),
                }
            )
            return
        agenda_id = agenda_id or "unknown"

        # 이전 상태 로드
        st = await self._get_state()
        prev_state = st.get("state", "ON_TRACK")
        low_count = _to_int(st.get("low_count", "0"), 0)
        high_count = _to_int(st.get("high_count", "0"), 0)
        agenda_seen = _to_int(st.get("agenda_version_seen", "0"), 0)

        # 안건 버전 변경 시 상태 초기화
        if agenda_ver != 0 and agenda_seen != agenda_ver:
            prev_state = "ON_TRACK"
            low_count = 0
            high_count = 0

        # 5분 요약 전체 + 마지막 요약 이후 원문
        mem_5m, last_bucket_end = await self._get_all_rollup_5m()
        latest_audio_sec = await self._get_latest_audio_sec()
        if latest_audio_sec <= 0:
            return
        cutoff_audio_sec = last_bucket_end if last_bucket_end else max(0, latest_audio_sec - self.lookback_raw_sec)
        raw_lines = await self._get_recent_final_raw_lines(cutoff_audio_sec)
        evidence_raw = build_context_window_text(raw_lines, max_chars=2500)

        # 게이트 점수
        gate_score = self._cheap_gate_score(self.agenda_checklist, mem_5m, evidence_raw)

        new_state, new_low, new_high, need_llm = self._transition(
            prev_state=prev_state,
            low_count=low_count,
            high_count=high_count,
            gate_score=gate_score,
            llm_status=None,
        )

        llm_res: Optional[LLMJudgeResult] = None

        # 모델 호출 조건:
        # - 의심 상태에서 낮은 점수 연속 횟수 충족
        # - (선택) 게이트 점수가 매우 낮을 때
        if need_llm:
            llm_res = await call_llm_judge(
                agenda_checklist=self.agenda_checklist,
                summaries_5m=mem_5m,
                recent_raw=evidence_raw,
                sensitivity=self.sensitivity,
            )
            # 대형 언어 모델 결과 반영
            new_state, new_low, new_high, _ = self._transition(
                prev_state=new_state,
                low_count=new_low,
                high_count=new_high,
                gate_score=gate_score,
                llm_status=llm_res.status,
            )

        # 상태 저장
        state_updates = {
            "state": new_state,
            "low_count": str(new_low),
            "high_count": str(new_high),
            "last_checked_ts": str(now_ts),
            "agenda_version_seen": str(agenda_ver),
            "gate_score": f"{gate_score:.3f}",
            "sensitivity": self.sensitivity,
            "summary_count": str(len(mem_5m)),
        }
        if llm_res:
            state_updates.update(
                {
                    "last_llm_status": llm_res.status,
                    "last_llm_risk": str(llm_res.risk_score),
                    "last_llm_confidence": f"{llm_res.confidence:.3f}",
                }
            )
        await self._set_state(state_updates)

        # 상태가 바뀐 경우에만 이벤트 발행
        if new_state != prev_state:
            payload = {
                "type": "AGENDA_DRIFT",
                "meetingId": self.meeting_id,
                "agendaId": agenda_id,
                "state": new_state,
                "prevState": prev_state,
                "gateScore": gate_score,
                "ts": now_ts,
                "sensitivity": self.sensitivity,
                "summaryCount": len(mem_5m),
            }
            if llm_res:
                payload.update(
                    {
                        "status": llm_res.status,
                        "riskScore": llm_res.risk_score,
                        "confidence": llm_res.confidence,
                        "reason": llm_res.reason,
                        "message": llm_res.message,
                        "currentTopic": llm_res.current_topic,
                        "recoverySuggestion": llm_res.recovery_suggestion,
                        "offTopic": llm_res.status == "OFF_TOPIC",
                    }
                )
            await self._publish_event(payload)
            if new_state == "OFF_TRACK" or prev_state == "OFF_TRACK":
                await self._record_transition_event(payload)

    async def run_forever(self):
        while True:
            try:
                await self.tick_once()
            except Exception as e:
                print("[drift-check] error:", repr(e))
            await asyncio.sleep(self.every_sec)


async def main():
    redis = Redis(host="localhost", port=6379, decode_responses=False)
    sensitivity = os.getenv("DRIFT_SENSITIVITY", "medium")
    worker = DriftCheckWorker(
        redis,
        meeting_id="dev-meeting",
        every_sec=60,
        sensitivity=sensitivity,
        warmup_sec=300,
    )
    await worker.run_forever()


if __name__ == "__main__":
    asyncio.run(main())








