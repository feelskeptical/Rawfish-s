"""
meeting_minutes.py

회의 종료 후 "수동 호출"로만 회의록을 생성하는 FastAPI 라우터 모듈.

- Redis에서 rollup_5m / stt stream / agenda stream을 읽어 회의록 JSON 생성
- LLM 호출은 GMS(OpenAI compatible) chat/completions 사용
- 생성 결과는 (선택) Redis에 저장

사용법(예시):
    # main.py
    from fastapi import FastAPI
    from redis.asyncio import Redis
    from meeting_minutes import create_minutes_router

    app = FastAPI()
    redis_client = Redis.from_url(os.environ["REDIS_URL"], decode_responses=True)

    app.include_router(create_minutes_router(redis_client), prefix="")

엔드포인트:
    POST /meetings/{meeting_id}/minutes?save=true
"""

import json
import os
from typing import Any, Callable, Dict, List, Tuple

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from redis.asyncio import Redis


# -----------------------------
# Output schema
# -----------------------------
from pydantic import BaseModel, Field, ConfigDict

class AgendaSummary(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    agenda_key: str = Field(alias="agendaKey")
    agenda_title: str = Field(alias="agendaTitle")
    summary: str

class ActionItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    agenda_key: str = Field(alias="agendaKey")
    action_item: str = Field(alias="actionItem")

class MeetingMinutes(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    summary: str
    key_decisions: str = Field(alias="keyDecisions")
    agenda_summaries: list[AgendaSummary] = Field(alias="agendaSummaries")
    action_items: list[ActionItem] = Field(alias="actionItems")



# -----------------------------
# Redis key helpers
# -----------------------------
AGENDA_STREAM_KEY = lambda mid: f"meeting:{mid}:current-agenda"
STT_STREAM_KEY = lambda mid: f"meeting:{mid}:stt:stream"
ROLLUP_5M_KEY = lambda mid: f"meeting:{mid}:mem:rollup_5m"
MINUTES_KEY = lambda mid: f"meeting:{mid}:minutes:latest"


async def _read_rollup_5m(redis: Redis, meeting_id: str, limit: int = 2000) -> List[str]:
    """
    meeting:{id}:mem:rollup_5m (Stream) 에서 summary들을 시간순으로 모음
    """
    key = ROLLUP_5M_KEY(meeting_id)
    items = await redis.xrange(key, min="-", max="+", count=limit)
    out: List[str] = []
    for _id, fields in items:
        s = (fields.get("summary") or "").strip()
        if not s:
            continue
        bs = str(fields.get("bucket_start") or "").strip()
        be = str(fields.get("bucket_end") or "").strip()
        if bs and be:
            out.append(f"[{bs}-{be}] {s}")
        else:
            out.append(s)
    return out


async def _read_stt(redis: Redis, meeting_id: str, count: int = None) -> List[str]:
    """
    meeting:{id}:stt:stream (Stream) 에서 STT 데이터를 시간순으로 모음
    - count=None이면 전체 읽기 (rollup이 없을 때 사용)
    - count 지정 시 마지막 N개만 읽기
    """
    key = STT_STREAM_KEY(meeting_id)
    if count is None:
        # 전체 읽기
        items = await redis.xrange(key, min="-", max="+")
    else:
        # 최근 N개만
        items = await redis.xrevrange(key, max="+", min="-", count=count)
        items = list(reversed(items))
    
    if not items:
        return []
    
    lines: List[str] = []
    for _id, fields in items:
        t = (fields.get("stt") or "").strip()
        if t:
            lines.append(t)
    return lines


async def _read_agendas_with_keys(redis: Redis, meeting_id: str, limit: int = 2000) -> List[Tuple[str, str]]:
    """
    meeting:{id}:current-agenda (Stream)에서 agenda를 (agenda_key, agenda_title) 튜플 리스트로 반환.
    - agenda_key: Redis stream entry id (msg_id)
    - agenda_title: fields["agenda"]
    - 연속된 동일 title은 스킵 (중복 최소화)
    """
    key = AGENDA_STREAM_KEY(meeting_id)
    items = await redis.xrange(key, min="-", max="+", count=limit)

    out: List[Tuple[str, str]] = []
    last_title = None
    for _id, fields in items:
        id = str(fields.get("id") or "").strip()
        title = (fields.get("agenda") or "").strip()
        if not title:
            continue
        if title == last_title:
            continue
        out.append((id, title))
        last_title = title

    return out


def _build_minutes_prompt(
    agendas: List[Tuple[str, str]],
    rollups: List[str],
    recent_stt: List[str],
) -> Tuple[str, str]:
    """
    LLM 입력 프롬프트 구성.
    - agendas: [(agendaKey, agendaTitle), ...]
    - keyDecisions는 반드시 '1) ... 2) ...' 형식 강제
    - action_items는 agendaKey(stream msg_id)에만 매핑
    """
    agenda_lines = "\n".join([f"- agenda_key={key} | title={title}" for key, title in agendas]) if agendas else "(없음)"
    rollup_text = "\n".join(rollups) if rollups else "(없음)"
    stt_text = "\n".join(recent_stt) if recent_stt else "(없음)"

    system_prompt = (
        "너는 회의 종료 후 회의록을 작성하는 도우미다.\n"
        "반드시 JSON만 출력한다. 추가 텍스트 출력 금지.\n\n"
        "출력 스키마:\n"
        "{\n"
        '  "summary": "string",\n'
        '  "keyDecisions": "string",\n'
        '  "agendaSummaries": [\n'
        '    {"agendaKey": "string", "agendaTitle": "string", "summary": "string"}\n'
        "  ],\n"
        '  "actionItems": [\n'
        '    {"agendaKey": "string", "actionItem": "string"}\n'
        "  ]\n"
        "}\n\n"
        "규칙:\n"
        "1) summary: 전체 회의 요약 1~2문장.\n"
        "2) keyDecisions: 여러 문장을 하나의 문자열로, 반드시 번호 형식 '1) ... 2) ... 3) ...'로 구분.\n"
        "3) agendaSummaries: 각 안건별로 요약 작성. agendaKey는 제공된 안건 키, agenda_title은 안건 제목, summary는 해당 안건의 논의 내용 요약(2~3문장).\n"
        "4) action_items: agendaKey별로 0~여러개 가능. agendaKey는 반드시 [안건 목록]에 나온 값만 사용.\n"
        "5) 근거가 부족하면 과장하지 말고, 가능한 범위에서만 적는다.\n"
    )

    user_prompt = (
        "[안건 목록]\n"
        f"{agenda_lines}\n\n"
        "[5분 요약들(전체 흐름)]\n"
        f"{rollup_text}\n\n"
        "[최근 발화 일부(보강 자료)]\n"
        f"{stt_text}\n"
    )
    return system_prompt, user_prompt


async def _call_llm_minutes(system_prompt: str, user_prompt: str) -> Dict[str, Any]:
    """
    GMS(OpenAI compatible) endpoint로 회의록 생성.
    환경변수:
        GMS_KEY: Bearer 토큰
    """
    api_key = os.getenv("GMS_KEY")
    if not api_key:
        raise HTTPException(status_code=500, detail="GMS_KEY not set")

    url = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions"
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"}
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
        r = await client.post(url, headers=headers, json=data, timeout=60.0)
        r.raise_for_status()
        content = r.json()["choices"][0]["message"]["content"]

    try:
        parsed = json.loads(content)
        if not isinstance(parsed, dict):
            raise ValueError("not an object")
        return parsed
    except Exception:
        raise HTTPException(status_code=502, detail=f"LLM returned invalid JSON: {content[:200]}")


def create_minutes_router(get_redis_client: Callable[[], Redis]) -> APIRouter:
    """
    main.py에서 include_router로 붙이기 위한 라우터 팩토리.
    """
    router = APIRouter()

    @router.post("/meetings/{meeting_id}/minutes", response_model=MeetingMinutes)
    async def generate_meeting_minutes(meeting_id: str, save: bool = False):
        """
        회의 종료 후 수동 호출로만 회의록 생성.
        - save=true면 Redis에 meeting:{id}:minutes:latest 로 저장(7일 TTL)
        """
        redis_client = get_redis_client()
        if redis_client is None:
            raise HTTPException(status_code=500, detail="Redis client not provided")

        agendas = await _read_agendas_with_keys(redis_client, meeting_id)
        rollups = await _read_rollup_5m(redis_client, meeting_id)
        
        # rollup이 있으면 최근 STT 일부만, 없으면 전체 STT 사용
        if rollups:
            stt_data = await _read_stt(redis_client, meeting_id, count=200)
        else:
            stt_data = await _read_stt(redis_client, meeting_id, count=None)

        if not rollups and not stt_data:
            raise HTTPException(
                status_code=404,
                detail="No data found: rollup_5m and stt stream are empty",
            )

        system_prompt, user_prompt = _build_minutes_prompt(agendas, rollups, stt_data)
        parsed = await _call_llm_minutes(system_prompt, user_prompt)

        try:
            minutes = MeetingMinutes.model_validate(parsed)
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Minutes schema invalid: {repr(e)}")

        if save:
            await redis_client.set(MINUTES_KEY(meeting_id), minutes.model_dump_json(), ex=60 * 60 * 24 * 7)

        return minutes

    return router
