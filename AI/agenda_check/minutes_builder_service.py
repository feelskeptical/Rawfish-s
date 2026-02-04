import os
import json
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import httpx
from redis.asyncio import Redis


# -------------------------
# 모델
# -------------------------
@dataclass
class TranscriptSeg:
    ts: int
    speaker: str
    text: str


# -------------------------
# LLM (OpenAI-compatible)
# -------------------------
class OpenAICompatLLMClient:
    def __init__(self, base_url: str, api_key: str, model: str, timeout_sec: float = 60.0):
        if not base_url:
            raise ValueError("base_url is empty")
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout_sec = timeout_sec

    async def chat(self, system: str, user: str, temperature: float = 0.2) -> str:
        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "temperature": temperature,
        }

        async with httpx.AsyncClient(timeout=self.timeout_sec) as client:
            r = await client.post(url, headers=headers, json=payload)
            r.raise_for_status()
            data = r.json()

        return data["choices"][0]["message"]["content"]


# -------------------------
# 회의록 빌더 (서비스)
# -------------------------
class MinutesBuilder:
    MINUTES_SCHEMA_HINT = """
출력은 반드시 JSON 하나만.
키는 다음을 포함:
- meeting_title: string
- date: string (YYYY-MM-DD)
- participants: string[] (모르면 빈 배열)
- agenda: string[] (추론 가능하면 나눠서)
- discussion_summary: string (문단)
- decisions: string[] (결정 사항)
- action_items: [{ "owner": string, "task": string, "due": string }] (모르면 due는 "" / owner는 "unknown")
- risks_or_open_questions: string[]
- raw_quality_note: string (STT 누락/잡음 있으면 여기에 적어)
""".strip()

    CHUNK_SYSTEM = """너는 회의 기록 정리 도구다.
입력은 회의 발언 일부다. 핵심만 남기고, 결정/할일/쟁점 위주로 압축해라.
불필요한 미사여구 금지. 추측은 "추정"이라고 표시.
출력은 한국어.
""".strip()

    def __init__(
        self,
        redis: Redis,
        llm: OpenAICompatLLMClient,
        chunk_chars: int = 6000,
        out_stream_maxlen: int = 1000,
    ):
        self.redis = redis
        self.llm = llm
        self.chunk_chars = chunk_chars
        self.out_stream_maxlen = out_stream_maxlen

    # ---------- public API ----------
    async def build_and_store(
        self,
        meeting_id: str,
        stt_stream_key: Optional[str] = None,
        out_key: Optional[str] = None,
        out_stream_key: Optional[str] = None,
    ) -> Dict[str, Any]:
        stt_stream_key = stt_stream_key or f"stt:{meeting_id}:final:stream"
        out_key = out_key or f"meeting:{meeting_id}:minutes"
        out_stream_key = out_stream_key or f"meeting:{meeting_id}:minutes:stream"

        items = await self._read_all_stream(stt_stream_key, batch=1000)
        if not items:
            raise RuntimeError(f"STT stream 비었음: {stt_stream_key}")

        segs = self._parse_transcripts(items)
        if not segs:
            raise RuntimeError("파싱 후 유효한 text가 없음 (fields에 text가 없거나 전부 공백)")

        lines = self._build_transcript_lines(segs)
        chunks = self._chunk_by_chars(lines, max_chars=self.chunk_chars)

        chunk_summaries: List[str] = []
        for i, ch in enumerate(chunks, start=1):
            user_prompt = f"""[chunk {i}/{len(chunks)}]
다음 발언을 요약해라.
- 핵심 논점 bullet
- 결정 사항 bullet
- 액션아이템 bullet(담당/할일/기한 없으면 비워)
- 미해결 쟁점 bullet

발언:
{ch}
"""
            s = await self.llm.chat(system=self.CHUNK_SYSTEM, user=user_prompt)
            chunk_summaries.append(s.strip())

        final_system = f"""너는 회의록 작성기다.
여러 chunk 요약을 받아 최종 회의록을 만든다.
{self.MINUTES_SCHEMA_HINT}
""".strip()

        final_user = """다음은 회의 발언을 나눈 chunk 요약들이다.
이걸 합쳐 최종 회의록 JSON을 만들어라.

chunk_summaries:
""" + "\n\n---\n\n".join(chunk_summaries)

        final_text = await self.llm.chat(system=final_system, user=final_user)
        minutes_json = self._extract_json(final_text)

        await self.redis.set(out_key, json.dumps(minutes_json, ensure_ascii=False))
        if out_stream_key:
            await self.redis.xadd(
                out_stream_key,
                {"minutes": json.dumps(minutes_json, ensure_ascii=False)},
                maxlen=self.out_stream_maxlen,
                approximate=True,
            )

        return minutes_json

    # ---------- internals ----------
    async def _read_all_stream(
        self, stream_key: str, batch: int = 1000
    ) -> List[Tuple[str, Dict[str, Any]]]:
        out: List[Tuple[str, Dict[str, Any]]] = []
        last_id = "0-0"

        while True:
            items = await self.redis.xrange(stream_key, min=last_id, max="+", count=batch)
            if not items:
                break

            for _id, fields in items:
                sid = _id.decode() if isinstance(_id, (bytes, bytearray)) else str(_id)
                if sid == last_id:
                    continue
                out.append((sid, fields))

            last_id = out[-1][0]

            if len(items) < batch:
                break

        return out

    def _b2s(self, x: Any) -> str:
        if x is None:
            return ""
        if isinstance(x, (bytes, bytearray)):
            return x.decode("utf-8", errors="ignore")
        return str(x)

    def _parse_transcripts(self, items: List[Tuple[str, Dict[str, Any]]]) -> List[TranscriptSeg]:
        segs: List[TranscriptSeg] = []

        for _id, fields in items:
            def pick(*keys: str) -> Optional[str]:
                for k in keys:
                    if k in fields:
                        return self._b2s(fields.get(k))
                    bk = k.encode("utf-8")
                    if bk in fields:
                        return self._b2s(fields.get(bk))
                return None

            text = pick("text", "utterance", "final_text") or ""
            if not text.strip():
                continue

            ts_s = pick("ts", "timestamp", "created_ts") or "0"
            speaker = pick("speaker", "speaker_id", "spk") or "unknown"

            try:
                ts = int(float(ts_s))
            except ValueError:
                ts = 0

            segs.append(TranscriptSeg(ts=ts, speaker=str(speaker), text=text.strip()))

        segs.sort(key=lambda x: x.ts)
        return segs

    def _build_transcript_lines(self, segs: List[TranscriptSeg]) -> List[str]:
        return [f"[speaker:{s.speaker}] {s.text}" for s in segs]

    def _chunk_by_chars(self, lines: List[str], max_chars: int) -> List[str]:
        chunks: List[str] = []
        buf: List[str] = []
        total = 0

        for line in lines:
            n = len(line) + 1
            if buf and total + n > max_chars:
                chunks.append("\n".join(buf))
                buf = []
                total = 0
            buf.append(line)
            total += n

        if buf:
            chunks.append("\n".join(buf))
        return chunks

    def _extract_json(self, s: str) -> Dict[str, Any]:
        s = s.strip()
        try:
            obj = json.loads(s)
            if isinstance(obj, dict):
                return obj
        except Exception:
            pass

        l = s.find("{")
        r = s.rfind("}")
        if l == -1 or r == -1 or r <= l:
            raise RuntimeError("LLM 출력에서 JSON 객체를 찾지 못함")

        candidate = s[l : r + 1]
        obj = json.loads(candidate)
        if not isinstance(obj, dict):
            raise RuntimeError("JSON은 맞는데 dict가 아님")
        return obj
