# --- (기존 import들 그대로) ---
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
from datetime import datetime

load_dotenv()

api_call_time = 0
# -------------------------
# (기존 dataclass들 그대로)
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
    is_deep_dive: bool
    reason: str
    message: str
    current_topic: str
    recovery_suggestion: str


# -------------------------
# (기존 헬퍼들 그대로)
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
# LLM API 클라이언트 (#11 이슈 수정: 재시도 로직 추가)
# -------------------------
class LLMClient:
    """LLM API 클라이언트 - Exponential Backoff 재시도 로직 포함"""

    def __init__(
        self,
        base_url: str,
        api_key: str,
        max_retries: int = 3,
        base_delay: float = 1.0,
        max_delay: float = 30.0,
        timeout: float = 40.0,
    ):
        self.base_url = base_url
        self.api_key = api_key
        self.max_retries = max_retries
        self.base_delay = base_delay
        self.max_delay = max_delay
        self.timeout = timeout

        # 재시도 가능한 상태 코드
        self.retryable_status_codes = {429, 500, 502, 503, 504}

    async def chat_completion(
        self,
        messages: list,
        model: str = "gpt-4o-mini",
        temperature: float = 0.2,
        response_format: Optional[dict] = None,
    ) -> Optional[Dict]:
        """LLM API 호출 (재시도 로직 포함)"""

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        data = {
            "model": model,
            "messages": messages,
            "temperature": temperature,
        }
        if response_format:
            data["response_format"] = response_format

        last_error = None

        for attempt in range(self.max_retries + 1):
            try:
                async with httpx.AsyncClient() as client:
                    response = await client.post(
                        f"{self.base_url}/v1/chat/completions",
                        headers=headers,
                        json=data,
                        timeout=self.timeout,
                    )

                    # 성공
                    if response.status_code == 200:
                        return response.json()

                    # 재시도 가능한 에러
                    if response.status_code in self.retryable_status_codes:
                        last_error = f"HTTP {response.status_code}: {response.text[:200]}"

                        if attempt < self.max_retries:
                            delay = self._calculate_delay(attempt, response)
                            print(f"[LLM] Retryable error, attempt {attempt + 1}/{self.max_retries + 1}, "
                                  f"waiting {delay:.1f}s: {last_error}")
                            await asyncio.sleep(delay)
                            continue

                    # 재시도 불가능한 에러
                    response.raise_for_status()

            except httpx.TimeoutException as e:
                last_error = f"Timeout: {e}"
                if attempt < self.max_retries:
                    delay = self._calculate_delay(attempt)
                    print(f"[LLM] Timeout, attempt {attempt + 1}/{self.max_retries + 1}, "
                          f"waiting {delay:.1f}s")
                    await asyncio.sleep(delay)
                    continue

            except httpx.RequestError as e:
                last_error = f"Request error: {e}"
                if attempt < self.max_retries:
                    delay = self._calculate_delay(attempt)
                    print(f"[LLM] Request error, attempt {attempt + 1}/{self.max_retries + 1}, "
                          f"waiting {delay:.1f}s: {last_error}")
                    await asyncio.sleep(delay)
                    continue

            except Exception as e:
                last_error = f"Unexpected error: {e}"
                if attempt < self.max_retries:
                    delay = self._calculate_delay(attempt)
                    print(f"[LLM] Unexpected error, attempt {attempt + 1}/{self.max_retries + 1}, "
                          f"waiting {delay:.1f}s: {last_error}")
                    await asyncio.sleep(delay)
                    continue

        # 모든 재시도 실패
        print(f"[LLM] All retries failed: {last_error}")
        return None

    def _calculate_delay(self, attempt: int, response: Optional[httpx.Response] = None) -> float:
        """재시도 대기 시간 계산 (exponential backoff + jitter)"""

        # Rate limit 응답에 Retry-After 헤더가 있으면 사용
        if response and response.status_code == 429:
            retry_after = response.headers.get("Retry-After")
            if retry_after:
                try:
                    return min(float(retry_after), self.max_delay)
                except ValueError:
                    pass

        # Exponential backoff with jitter
        import random
        delay = min(self.max_delay, self.base_delay * (2 ** attempt))
        jitter = delay * 0.3 * random.random()

        return delay + jitter


# 전역 LLM 클라이언트
_llm_client: Optional[LLMClient] = None


def get_llm_client() -> LLMClient:
    """LLM 클라이언트 싱글톤"""
    global _llm_client
    if _llm_client is None:
        api_key = os.getenv("GMS_KEY")
        if not api_key:
            raise ValueError("GMS_KEY not found in environment variables")
        _llm_client = LLMClient(
            base_url="https://gms.ssafy.io/gmsapi/api.openai.com",
            api_key=api_key,
            max_retries=3,
            timeout=40.0,
        )
    return _llm_client


# -------------------------
# LLM 호출 (재시도 로직 적용)
# -------------------------
async def call_llm_judge(
    agenda_checklist: List[str],
    summaries_5m: List[str],
    recent_raw: str,
    sensitivity: str,
) -> LLMJudgeResult:
    global api_call_time

    api_call_time += 1
    print(f"API call count: {api_call_time}")
    start = datetime.now()

    agenda_text = "\n".join(f"- {item}" for item in agenda_checklist) if agenda_checklist else "(비어 있음)"
    summaries_text = build_summary_context(summaries_5m) or "(비어 있음)"
    raw_text = recent_raw.strip() or "(비어 있음)"
    print(f"[{start.isoformat(timespec='seconds')}] Agenda Text:\n{agenda_text}\nSummaries Text:\n{summaries_text}\nRaw Text:\n{raw_text}\n")

    system_prompt = (
        "당신은 회의의 흐름과 맥락을 깊이 이해하는 AI 진행자입니다. "
        "현재 발화가 안건에서 **논리적으로** 벗어났는지 판단하세요. 단순 텍스트 매칭이 아닙니다.\n\n"

        "**[중요 판단 기준]**\n"
        "1. **Deep Dive 허용 (가장 중요):** 현재 안건의 구체적인 구현 방법, 기술적 세부 사항, 하위 문제 해결을 위한 논의는 '안건 이탈'이 아닙니다. (예: '로그인 구현' 안건에서 'JWT 토큰 만료 시간' 논의는 ON_TRACK)\n"
        "2. **맥락적 연결성:** [5분 요약]의 흐름이 [최근 발화]로 자연스럽게 이어지고, 그 큰 줄기가 [안건]과 맞닿아 있다면 ON_TRACK입니다.\n"
        "3. **진짜 이탈(OFF_TOPIC)의 정의:**\n"
        "   - 회의 목적과 전혀 무관한 잡담 (점심 메뉴, 연예인 등)\n"
        "   - 현재 안건과 논리적 고리가 끊긴 다른 프로젝트/업무 이야기\n"
        "   - [5분 요약]의 흐름과도 뜬금없이 단절된 새로운 주제\n\n"

        f"현재 민감도 설정: {sensitivity}\n"
        "LOW: 넓은 범위의 브레인스토밍 허용. MEDIUM: 일반적 기준. HIGH: 잡담만 칼같이 차단.\n\n"

        "반드시 아래 JSON 객체만 반환하세요:\n"
        "{\n"
        '  "status": "ON_TRACK" | "TRANSITION" | "OFF_TOPIC",\n'
        '  "risk_score": 0-100,\n'
        '  "confidence": 0.0-1.0,\n'
        '  "is_deep_dive": true/false (안건의 세부 심화 논의인가?),\n'
        '  "reason": "판단 근거 (Deep Dive 여부 포함)",\n'
        '  "message": "사용자 안내 (이탈 시에만 경고)",\n'
        '  "current_topic": "현재 주제",\n'
        '  "recovery_suggestion": "복귀 제안"\n'
        "}"
    )

    user_prompt = (
        "아래 정보를 종합하여 판단하세요.\n\n"
        "[1. 현재 안건 (목표)]\n"
        f"{agenda_text}\n\n"

        "[2. 대화의 흐름 (5분 요약 - 맥락)]\n"
        f"{summaries_text}\n\n"

        "[3. 현재 발화 (판단 대상)]\n"
        f"{raw_text}"
    )

    messages = [
        {"role": "developer", "content": system_prompt},
        {"role": "user", "content": user_prompt},
    ]

    # LLM 클라이언트로 재시도 로직이 적용된 API 호출
    llm_client = get_llm_client()
    result = await llm_client.chat_completion(
        messages=messages,
        model="gpt-4o-mini",
        temperature=0.2,
        response_format={"type": "json_object"},
    )

    end = datetime.now()
    print(f"API 호출 시간: {(end - start).total_seconds()} seconds")

    # API 실패 시 기본값 반환 (이전 상태 유지)
    if result is None:
        print("[LLM] API failed, returning default TRANSITION state")
        return LLMJudgeResult(
            status="TRANSITION",
            risk_score=50,
            confidence=0.0,
            is_deep_dive=False,
            reason="API 호출 실패로 판단 불가",
            message="",
            current_topic="",
            recovery_suggestion="",
        )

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

    is_deep_dive = bool(parsed.get("is_deep_dive", False))

    if status == "OFF_TOPIC" and is_deep_dive:
        status = "ON_TRACK"
        risk_score = 10  # 리스크 낮춤
        reason = f"(심화 논의 인정) {reason}"

    return LLMJudgeResult(
        status=status,
        risk_score=risk_score,
        confidence=confidence,
        is_deep_dive=is_deep_dive,
        reason=reason,
        message=message,
        current_topic=current_topic,
        recovery_suggestion=recovery_suggestion,
    )


# -------------------------
# 드리프트 워커 (수정)
# -------------------------
class DriftCheckWorker:
    """
    - agenda:stream을 감시해서 최신 아젠다(특히 checklist)를 워커에 반영
    - tick_once()는 최신 아젠다 기준으로 LLM 판단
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

        # warmup은 "초기 1회"만 적용 (아젠다 바뀔 때마다 다시 5분 대기시키지 않음)
        self.warmup_sec = warmup_sec
        self.started_at = int(time.time())
        self._initial_warmup_done = False

        self.sensitivity = normalize_sensitivity(sensitivity)

        # (fallback) 파일 기반 체크리스트
        self.agenda_path = Path(agenda_path) if agenda_path else Path(__file__).with_name("agenda.txt")
        self.agenda_checklist_file = load_agenda_checklist(self.agenda_path)

        # (primary) 스트림으로 받은 최신 체크리스트
        self.agenda_checklist_live: List[str] = []
        self.agenda_live_meta: Dict[str, str] = {}
        self._agenda_dirty = False  # 새 아젠다 이벤트 수신했는지 플래그
        self._agenda_stream_last_id = "$"  # "$"면 지금 이후 새 메시지만

        # 키
        self.final_stream_key = f"stt:{meeting_id}:stt:stream"
        # self.rollup_1m_key = f"meeting:{meeting_id}:mem:rollup:1m"
        self.rollup_5m_key = f"meeting:{meeting_id}:mem:rollup_5m"
        self.now_agenda_key   = f"meeting:{meeting_id}:now_agenda"
        self.agenda_stream_key = f"meeting:{meeting_id}:current-agenda"

        self.state_key = f"meeting:{meeting_id}:drift:state"
        self.events_channel = f"meeting:{meeting_id}:events"
        self.events_stream_key = f"meeting:{meeting_id}:off-topic"
        self.offtopic_stream_key = f"meeting:{meeting_id}:drift:offtopic:stream"
        self.lock_key = f"meeting:{meeting_id}:drift:lock"

    # ---------- agenda stream 감시 (추가) ----------
    def _parse_checklist_from_fields(self, fields: dict) -> list[str]:
        agenda = (fields.get("agenda") or "").strip()
        if not agenda:
            return []
        return [agenda]


    async def watch_agenda_stream(self):
        """
        meeting:{meeting_id}:agenda:stream을 xread로 감시.
        새 이벤트 수신 시 self.agenda_checklist_live / meta 갱신.
        """
        while True:
            try:
                # block ms: 취소(cancellation) 가능하도록 무한(0) 대신 적당히 준다
                resp = await self.redis.xread(
                    {self.agenda_stream_key: self._agenda_stream_last_id},
                    count=10,
                    block=10_000,
                )
                if not resp:
                    continue

                for _stream, messages in resp:
                    for msg_id, fields in messages:
                        self._agenda_stream_last_id = msg_id

                        checklist = self._parse_checklist_from_fields(fields)
                        print("[agenda-watch] 새 아젠다!!!감지!!:", checklist)

                        title = (fields.get("agenda") or "").strip()
                        self.agenda_live_meta = {
                            "title": title,
                            "msg_id": str(msg_id),
                        }
                        self._agenda_dirty = True
            except asyncio.CancelledError:
                raise
            except Exception as e:
                print("[agenda-watch] error:", repr(e))
                await asyncio.sleep(1)

    def _get_effective_checklist(self) -> List[str]:
        # live가 있으면 live 우선. 없으면 파일 fallback.
        return self.agenda_checklist_live if self.agenda_checklist_live else self.agenda_checklist_file

    # ---------- 레디스 읽기 (기존) ----------
    async def _get_current_agenda_text(self) -> str:
        s = await self.redis.get(self.now_agenda_key)  # decode_responses=True이면 str
        return (s or "").strip()

    async def _get_state(self) -> Dict[str, str]:
        return await self.redis.hgetall(self.state_key)

    async def _set_state(self, updates: Dict[str, str]):
        if updates:
            await self.redis.hset(self.state_key, mapping=updates)

    async def _get_all_rollup_5m(self) -> Tuple[List[str], Optional[int]]:
        items = await self.redis.xrange(self.rollup_5m_key, min="-", max="+")
        summaries: List[str] = []
        last_bucket_end: Optional[int] = None

        for _id, fields in items:
            summary = str(fields.get("summary", "")).strip()
            if not summary:
                continue

            start_raw = fields.get("bucket_start", fields.get("ts_start"))
            end_raw   = fields.get("bucket_end",   fields.get("ts_end"))

            bucket_start = _to_int(start_raw, 0)
            bucket_end   = _to_int(end_raw, 0)
            if bucket_end:
                last_bucket_end = bucket_end

            if bucket_start and bucket_end:
                summaries.append(f"[{bucket_start}-{bucket_end}] {summary}")
            else:
                summaries.append(summary)

        return summaries, last_bucket_end

    def _audio_sec_from_fields(self, fields) -> int:
        start_cs = _to_int(fields.get("start_cs", 0), 0)
        end_cs   = _to_int(fields.get("end_cs", 0), 0)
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

    async def _get_recent_final_raw_lines(self, cutoff_audio_sec: int) -> Tuple[List[str], int, int]:
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read_final)

        lines: List[str] = []
        min_sec: Optional[int] = None
        max_sec: Optional[int] = None

        for _id, fields in entries:
            audio_sec = self._audio_sec_from_fields(fields)
            if audio_sec == 0:
                continue
            if audio_sec < cutoff_audio_sec:
                break
            if max_sec is None:
                max_sec = audio_sec
            min_sec = audio_sec

            text = str(fields.get("stt", "")).strip()
            if text:
                lines.append(text)

        lines.reverse()
        return lines, (min_sec or 0), (max_sec or 0)

    # ---------- 이벤트 (기존) ----------
    async def _publish_event(self, payload: Dict):
        await self.redis.publish(self.events_channel, json.dumps(payload, ensure_ascii=False))

    async def _record_transition_event(self, payload: Dict):
        event = {
            "type": payload.get("type", "AGENDA_DRIFT"),
            "meetingId": str(payload.get("meetingId", "")),
            "agendaId": str(payload.get("agendaId", "")),
            "state": str(payload.get("state", "")),
            "prevState": str(payload.get("prevState", "")),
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
                    "alertMessage": str(payload.get("alertMessage", "")),
                    "currentTopic": str(payload.get("currentTopic", "")),
                    "recoverySuggestion": str(payload.get("recoverySuggestion", "")),
                }
            )
        await self.redis.xadd(self.events_stream_key, event, maxlen=2000, approximate=True)

    async def _record_offtopic_window(self, start_sec: int, end_sec: int, payload: Dict):
        if start_sec <= 0 or end_sec <= 0 or end_sec < start_sec:
            return
        event = {
            "meetingId": str(payload.get("meetingId", "")),
            "start_sec": str(start_sec),
            "end_sec": str(end_sec),
            "ts": str(payload.get("ts", "")),
            "status": str(payload.get("status", "")),
            "riskScore": str(payload.get("riskScore", "")),
            "confidence": str(payload.get("confidence", "")),
            "summaryCount": str(payload.get("summaryCount", "")),
        }
        await self.redis.xadd(self.offtopic_stream_key, event, maxlen=5000, approximate=True)

    # ---------- 락 ----------
    async def _acquire_lock(self) -> bool:
        ok = await self.redis.set(self.lock_key, str(int(time.time())), nx=True, ex=self.lock_ttl_sec)
        return bool(ok)

    async def tick_once(self):
        now_ts = int(time.time())

        if not await self._acquire_lock():
            return

        # 초기 warmup은 1회만
        if not self._initial_warmup_done:
            if now_ts - self.started_at < self.warmup_sec:
                await self._set_state(
                    {
                        "state": "WARMUP",
                        "warmup_until": str(self.started_at + self.warmup_sec),
                        "last_checked_ts": str(now_ts),
                    }
                )
                return
            self._initial_warmup_done = True

        # --- (A) 현재 안건은 문자열 GET 기반 ---
        # meeting:{meeting_id}:now_agenda 에 들어있는 문자열
        agenda_text = await self._get_current_agenda_text()
        agenda_text = (agenda_text or "").strip()

        # agenda:stream에서 막 들어온 이벤트가 있으면 meta에 title/msg_id가 있음(네가 watch에서 세팅해야 함)
        agenda_title = agenda_text or (self.agenda_live_meta.get("title") if self.agenda_live_meta else "") or "unknown"
        agenda_desc = ""  # 지금 생성기 형식엔 desc 없음
        agenda_id = agenda_title  # ID가 없으니 문자열 자체를 ID처럼 씀(프론트에서도 이걸로 충분)

        # --- (B) 이전 상태 읽기 ---
        st = await self._get_state()
        prev_state = st.get("state", "ON_TRACK")
        if prev_state == "SUSPECT":
            prev_state = "ON_TRACK"
        if prev_state not in {"ON_TRACK", "OFF_TRACK"}:
            prev_state = "ON_TRACK"

        # --- (C) 안건 변경 감지/리셋 로직 ---
        # version이 없으므로 agenda_version_seen 같은 로직은 폐기
        # 대신 agenda:stream의 msg_id를 state에 저장하고, 바뀌면 ON_TRACK로 리셋
        current_msg_id = ""
        if self.agenda_live_meta:
            current_msg_id = str(self.agenda_live_meta.get("msg_id", "")).strip()

        seen_msg_id = str(st.get("agenda_msg_id_seen", "")).strip()

        # 1) 새 아젠다 이벤트를 받았으면 리셋 (노이즈 줄이는 용도)
        if self._agenda_dirty:
            prev_state = "ON_TRACK"
            self._agenda_dirty = False

        # 2) 혹시 _agenda_dirty 플래그가 누락돼도 msg_id 변경으로 리셋 가능
        if current_msg_id and current_msg_id != seen_msg_id:
            prev_state = "ON_TRACK"

        # --- (D) 5분 요약 + 최근 raw 발화 구성 ---
        mem_5m, last_bucket_end = await self._get_all_rollup_5m()
        latest_audio_sec = await self._get_latest_audio_sec()
        if latest_audio_sec <= 0:
            return

        cutoff_audio_sec = last_bucket_end if last_bucket_end else max(0, latest_audio_sec - self.lookback_raw_sec)
        raw_lines, raw_min_sec, raw_max_sec = await self._get_recent_final_raw_lines(cutoff_audio_sec)
        evidence_raw = build_context_window_text(raw_lines, max_chars=2500)

        # 최신 아젠다(스트림) 체크리스트 우선 (너 구조에선 보통 [agenda_title] 형태일 것)
        effective_checklist = self._get_effective_checklist()

        llm_res = await call_llm_judge(
            agenda_checklist=effective_checklist,
            summaries_5m=mem_5m,
            recent_raw=evidence_raw,
            sensitivity=self.sensitivity,
        )

        new_state = "OFF_TRACK" if llm_res.status == "OFF_TOPIC" else "ON_TRACK"

        # OFF_TOPIC 윈도우 기록
        if llm_res.status == "OFF_TOPIC" and raw_min_sec and raw_max_sec:
            await self._record_offtopic_window(
                raw_min_sec,
                raw_max_sec,
                {
                    "meetingId": self.meeting_id,
                    "ts": now_ts,
                    "status": llm_res.status,
                    "riskScore": llm_res.risk_score,
                    "confidence": llm_res.confidence,
                    "summaryCount": len(mem_5m),
                },
            )

        # 예전 카운터 필드 제거(있으면)
        if any(k in st for k in ("low_count", "high_count", "gate_score")):
            await self.redis.hdel(self.state_key, "low_count", "high_count", "gate_score")

        # --- (E) 상태 저장 ---
        state_updates = {
            "state": new_state,
            "last_checked_ts": str(now_ts),
            "sensitivity": self.sensitivity,
            "summary_count": str(len(mem_5m)),
            "last_llm_status": llm_res.status,
            "last_llm_risk": str(llm_res.risk_score),
            "last_llm_confidence": f"{llm_res.confidence:.3f}",
            "agenda_checklist_source": "LIVE" if self.agenda_checklist_live else "FILE",

            # ✅ version 대신 msg_id 저장
            "agenda_msg_id_seen": current_msg_id,

            # 디버깅/표시용(있으면 편함)
            "agenda_title_seen": agenda_title,
        }
        await self._set_state(state_updates)

        # --- (F) 상태 전이 이벤트 ---
        if new_state != prev_state:
            payload = {
                "type": "AGENDA_DRIFT",
                "meetingId": self.meeting_id,

                # 지금 구조에서는 사실상 "현재 안건 문자열"
                "agendaId": agenda_id,

                "state": new_state,
                "prevState": prev_state,
                "ts": now_ts,
                "sensitivity": self.sensitivity,
                "summaryCount": len(mem_5m),

                "status": llm_res.status,
                "riskScore": llm_res.risk_score,
                "confidence": llm_res.confidence,
                "reason": llm_res.reason,
                "message": llm_res.message,
                "currentTopic": llm_res.current_topic,
                "recoverySuggestion": llm_res.recovery_suggestion,
                "offTopic": llm_res.status == "OFF_TOPIC",

                "agendaTitle": agenda_title,
                "agendaDesc": agenda_desc,
                "agendaLiveMeta": self.agenda_live_meta,
            }
            await self._publish_event(payload)
            if new_state == "OFF_TRACK" or prev_state == "OFF_TRACK":
                await self._record_transition_event(payload)


    async def run_forever(self):
        # ✅ 아젠다 스트림 감시 태스크를 함께 실행
        agenda_task = asyncio.create_task(self.watch_agenda_stream())
        try:
            while True:
                try:
                    await self.tick_once()
                except Exception as e:
                    print("[drift-check] error:", repr(e))
                await asyncio.sleep(self.every_sec)
        finally:
            agenda_task.cancel()
            try:
                await agenda_task
            except Exception:
                pass


async def main():
    # redis = Redis(host="localhost", port=6379, decode_responses=True)
    redis = Redis.from_url(
        os.environ["REDIS_URL"],
        decode_responses=False
    )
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
