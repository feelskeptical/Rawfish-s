# rollup_1m_worker.py
import asyncio
import json
import time
import os
import httpx
from dataclasses import dataclass
from typing import List, Optional, Tuple
from dotenv import load_dotenv

# redis-py asyncio 사용: pip install redis
from redis.asyncio import Redis

# .env 파일 로드
load_dotenv()


@dataclass
class FinalSeg:
    ts: int
    speaker: int
    start_cs: int
    end_cs: int
    text: str


def _safe_int(v, default=0) -> int:
    try:
        return int(v)
    except Exception:
        return default


def _decode(x) -> str:
    # redis-py는 bytes로 줄 수 있음
    if isinstance(x, (bytes, bytearray)):
        return x.decode("utf-8", errors="ignore")
    return str(x)


def build_context_window_text(segs: List[FinalSeg], max_chars: int = 2000) -> str:
    """
    최근 segs(시간순)에서 뒤에서부터 max_chars만큼 텍스트 누적
    """
    buf: List[str] = []
    total = 0
    for s in reversed(segs):
        t = s.text.strip()
        if not t:
            continue
        total += len(t)
        buf.append(t)
        if total >= max_chars:
            break
    return "\n".join(reversed(buf))


async def summarize_text_stub(text: str) -> Tuple[str, List[str]]:
    """
    LLM API 호출로 요약 및 키워드 추출
    """
    text = text.strip()
    if not text:
        return "", []

    try:
        api_key = os.getenv('GMS_KEY')
        if not api_key:
            raise ValueError("GMS_KEY not found in environment variables")
        
        url = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        }
        # data = {
        #     "model": "gpt-4o-mini",
        #     "messages": [
        #         {"role": "developer", "content": "You are a helpful assistant. Summarize the following text in 1-2 sentences and provide 5-8 keywords."},
        #         {"role": "user", "content": text}
        #     ]
        # }
        data = {
            "model": "gpt-4o-mini",
            "messages": [
                {
                    "role": "developer",
                    "content": (
                        "You must follow the output format exactly.\n\n"
                        "Output format:\n"
                        "SUMMARY:\n"
                        "<2-3 sentence summary>\n\n"
                        "**Keywords:** <comma-separated list of 8-12 keywords>\n\n"
                        "Do not add any extra text."
                    )
                },
                {
                    "role": "user",
                    "content": text
                }
            ]
        }
        
        async with httpx.AsyncClient() as client:
            response = await client.post(url, headers=headers, json=data, timeout=30.0)
            response.raise_for_status()
            result = response.json()
            content = result['choices'][0]['message']['content']

            if "**Keywords:**" in content:
                summary_part, keywords_part = content.split("**Keywords:**", 1)
                summary = summary_part.strip()
                keywords = keywords_part.strip()
            else:
                summary = content.strip()
                keywords = ""
            print(f"result: {result}")
            print(f"summary: {summary}")
            
            
            # 키워드 추출: 응답에서 간단히 공백으로 나눔
            keywords = [word.strip() for word in summary.split() if word.strip()][:8]
            return summary, keywords
    except Exception as e:
        print(f"[summarize_text_stub] API error: {repr(e)}")
        # 에러 시 원본 테스트에서 기본 키워드 추출
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        summary = " / ".join(lines[:2])[:300]
        words = []
        for ln in lines:
            for w in ln.replace(",", " ").replace(".", " ").split():
                w = w.strip()
                if len(w) >= 2:
                    words.append(w)
        keywords = list(dict.fromkeys(words))[:8]
        return summary, keywords


class Rollup1mWorker:
    """
    1분 단위 롤링 요약:
    - final_stream에서 최근 60초 세그먼트 읽음
    - 텍스트 윈도우 구성
    - 요약 생성
    - rollup:1m 스트림에 저장
    """

    def __init__(
        self,
        redis: Redis,
        meeting_id: str,
        every_sec: int = 60,
        lookback_sec: int = 60,
        max_read: int = 300,
        max_chars: int = 2000,
    ):
        self.redis = redis
        self.meeting_id = meeting_id
        self.every_sec = every_sec
        self.lookback_sec = lookback_sec
        self.max_read = max_read
        self.max_chars = max_chars

        self.final_stream_key = f"stt:{meeting_id}:final:stream"
        self.rollup_1m_key = f"meeting:{meeting_id}:mem:rollup:1m"

        # "중복 요약 저장" 방지용(마지막으로 처리한 ts_end)
        self._last_ts_end: int = 0

    async def _fetch_recent_final(self, now_ts: int) -> List[FinalSeg]:
        """
        final_stream에서 최근 lookback_sec 범위만 추출
        - XREVRANGE로 최근 max_read개 읽고
        - entry field의 ts로 필터링
        """
        # 최근 것부터 가져옴: [(id, {field: value})]
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read)

        segs: List[FinalSeg] = []
        cutoff = now_ts - self.lookback_sec

        for _id, fields in entries:
            # fields는 dict[bytes->bytes]일 수 있음
            # ts 필드가 없으면 정확히 못 자름 => 그냥 다 넣으면 오탐 가능
            ts = _safe_int(_decode(fields.get(b"ts") if b"ts" in fields else fields.get("ts", 0)), 0)
            if ts == 0:
                # ts가 없다면 일단 스킵(권장)
                continue
            if ts < cutoff:
                # 더 오래된 건 그만 (XREVRANGE는 최신->과거라 여기서 break 가능)
                break

            speaker = _safe_int(_decode(fields.get(b"speaker") if b"speaker" in fields else fields.get("speaker", -1)), -1)
            start_cs = _safe_int(_decode(fields.get(b"start_cs") if b"start_cs" in fields else fields.get("start_cs", 0)), 0)
            end_cs = _safe_int(_decode(fields.get(b"end_cs") if b"end_cs" in fields else fields.get("end_cs", 0)), 0)
            text = _decode(fields.get(b"text") if b"text" in fields else fields.get("text", "")).strip()

            if not text:
                continue

            segs.append(FinalSeg(ts=ts, speaker=speaker, start_cs=start_cs, end_cs=end_cs, text=text))

        # 시간순으로 정렬(과거->현재)
        segs.sort(key=lambda s: s.ts)
        return segs

    async def _write_rollup(self, ts_start: int, ts_end: int, summary: str, keywords: List[str], raw_chars: int):
        payload = {
            "ts_start": str(ts_start),
            "ts_end": str(ts_end),
            "summary": summary,
            "keywords": ",".join(keywords),
            "raw_chars": str(raw_chars),
        }
        # Stream에 저장
        await self.redis.xadd(self.rollup_1m_key, payload, maxlen=2000, approximate=True)

    async def tick_once(self):
        now_ts = int(time.time())
        print("[rollup-1m] tick", now_ts)  # 추가
        ts_end = now_ts
        ts_start = now_ts - self.lookback_sec

        # 중복 실행 방지(같은 window를 여러 번 저장하지 않게)
        if ts_end <= self._last_ts_end:
            return

        segs = await self._fetch_recent_final(now_ts)
        if not segs:
            # 최근 60초에 final이 없으면 빈 요약을 저장할지 말지는 취향.
            # 여기선 저장 안 함.
            self._last_ts_end = ts_end
            return

        context = build_context_window_text(segs, max_chars=self.max_chars)
        if not context.strip():
            self._last_ts_end = ts_end
            return

        summary, keywords = await summarize_text_stub(context)

        # 저장
        await self._write_rollup(ts_start, ts_end, summary, keywords, raw_chars=len(context))
        self._last_ts_end = ts_end

    async def run_forever(self):
        while True:
            try:
                await self.tick_once()
            except Exception as e:
                # 운영에서는 logger로 남겨라
                print("[rollup-1m] error:", repr(e))
            await asyncio.sleep(self.every_sec)


async def main():
    # 네 환경에 맞게 수정
    redis = Redis(host="localhost", port=6379, decode_responses=False)
    worker = Rollup1mWorker(redis, meeting_id="dev-meeting", every_sec=60, lookback_sec=60)
    await worker.run_forever()


if __name__ == "__main__":
    asyncio.run(main())
