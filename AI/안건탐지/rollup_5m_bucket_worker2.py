# rollup_5m_bucket_worker.py
import asyncio
import time
import os
import httpx
from dataclasses import dataclass
from typing import List, Tuple, Optional
from dotenv import load_dotenv

from redis.asyncio import Redis

from datetime import datetime

# .env 파일 로드
load_dotenv()

api_call_time = 0

@dataclass
class FinalSeg:
    ts: int
    speaker: int
    start_cs: int
    end_cs: int
    text: str


def _decode(x) -> str:
    if isinstance(x, (bytes, bytearray)):
        return x.decode("utf-8", errors="ignore")
    return str(x)


def _to_int(x, default=0) -> int:
    try:
        return int(x)
    except Exception:
        return default


def build_context_window_text(segs: List[FinalSeg], max_chars: int = 6000) -> str:
    """
    5분 구간의 텍스트를 너무 길지 않게 자르기(LLM 토큰 폭발 방지).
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
        print(f"5분 요약 api호출!!! {datetime.now(timezone.utc).isoformat()}")
        global api_call_time
        api_call_time += 1
        print(f"[Rollup5mBucketWorker] API Call Count: {api_call_time}")
        
        
        url = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        }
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

                # 1. 줄바꿈 제거
                keywords_text = keywords_part.replace("\n", " ")

                # 2. 콤마 기준 분리 → 리스트
                keywords = [k.strip() for k in keywords_text.split(",") if k.strip()]
            else:
                summary = content.strip()
                keywords = ""
                
            print(f"result: {result}")
            print(f"summary: {summary}")

            return summary, keywords
    except Exception as e:
        print(f"[summarize_text_stub] API error: {repr(e)}")
        # 에러 시 원본 테스트에서 기본 키워드 추출
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        summary = " / ".join(lines[:4])[:500]
        words = []
        for ln in lines:
            for w in ln.replace(",", " ").replace(".", " ").split():
                w = w.strip()
                if len(w) >= 2:
                    words.append(w)
        keywords = list(dict.fromkeys(words))[:12]
        return summary, keywords


class Rollup5mBucketWorker:
    """
    - 5분 버킷(정각 기준)을 만들고
    - 버킷 종료 + finalize_delay_sec(5초) 후에 그 버킷을 요약 확정해서 저장
    """

    def __init__(
        self,
        redis: Redis,
        meeting_id: str,
        tick_every_sec: int = 5,
        bucket_sec: int = 300,
        finalize_delay_sec: int = 5,
        max_read: int = 2000,
        max_chars: int = 6000,
    ):
        self.redis = redis
        self.meeting_id = meeting_id
        self.tick_every_sec = tick_every_sec
        self.bucket_sec = bucket_sec
        self.finalize_delay_sec = finalize_delay_sec
        self.max_read = max_read
        self.max_chars = max_chars

        self.final_stream_key = f"stt:{meeting_id}:final:stream"
        self.rollup_5m_key = f"summary:{meeting_id}:mem:rollup:5m"

        # 마지막으로 "확정 저장한 버킷 시작 시각"
        self._last_finalized_bucket_start: int = 0

    def _bucket_start(self, ts: int) -> int:
        return (ts // self.bucket_sec) * self.bucket_sec

    async def _fetch_bucket_segs(self, bucket_start: int, bucket_end: int) -> List[FinalSeg]:
        """
        bucket_start <= ts < bucket_end 범위의 final 세그먼트만 수집.
        - XREVRANGE로 최근부터 읽고 ts가 bucket_start보다 작아지면 break.
        """
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read)

        segs: List[FinalSeg] = []
        for _id, fields in entries:
            ts_raw = fields.get(b"ts") if b"ts" in fields else fields.get("ts")
            ts = _to_int(_decode(ts_raw), 0)
            if ts == 0:
                continue

            if ts < bucket_start:
                break  # 더 과거는 필요 없음
            if ts >= bucket_end:
                continue  # 아직 버킷보다 미래(현재 버킷 이후)의 것은 스킵

            speaker_raw = fields.get(b"speaker") if b"speaker" in fields else fields.get("speaker")
            start_raw = fields.get(b"start_cs") if b"start_cs" in fields else fields.get("start_cs")
            end_raw = fields.get(b"end_cs") if b"end_cs" in fields else fields.get("end_cs")
            text_raw = fields.get(b"text") if b"text" in fields else fields.get("text")

            text = _decode(text_raw).strip()
            if not text:
                continue

            segs.append(
                FinalSeg(
                    ts=ts,
                    speaker=_to_int(_decode(speaker_raw), -1),
                    start_cs=_to_int(_decode(start_raw), 0),
                    end_cs=_to_int(_decode(end_raw), 0),
                    text=text,
                )
            )

        segs.sort(key=lambda s: s.ts)
        return segs

    async def _already_finalized(self, bucket_start: int) -> bool:
        """
        중복 저장 방지: 가장 안전한 방식은 Redis에 'bucket' 필드로 저장하고 조회하는 것.
        MVP에선 in-memory로도 충분하지만, 멀티 인스턴스면 Redis로 체크해야 함.
        여기서는 간단히 in-memory만 사용.
        """
        return bucket_start <= self._last_finalized_bucket_start

    async def _write_rollup(self, bucket_start: int, bucket_end: int, summary: str, keywords: List[str], raw_chars: int):
        payload = {
            "bucket_start": str(bucket_start),
            "bucket_end": str(bucket_end),
            "summary": summary,
            "keywords": ",".join(keywords),
            "raw_chars": str(raw_chars),
        }
        await self.redis.xadd(self.rollup_5m_key, payload, maxlen=2000, approximate=True)

    async def tick_once(self):
        now_ts = int(time.time())

        # "방금 끝난 버킷"을 확정하고 싶다.
        # 예: 현재가 13:10:03이면, 13:05~13:10 버킷을 확정할 타이밍 아님(아직 +5초 안 지남)
        # 확정 가능한 시점: bucket_end + finalize_delay_sec <= now
        current_bucket_start = self._bucket_start(now_ts)
        just_finished_bucket_end = current_bucket_start  # 현재 버킷 시작 시각 = 직전 버킷의 끝
        just_finished_bucket_start = just_finished_bucket_end - self.bucket_sec

        # 아직 지연 시간이 안 지났으면 확정하지 않는다.
        if now_ts < just_finished_bucket_end + self.finalize_delay_sec:
            return

        # 중복 방지
        if await self._already_finalized(just_finished_bucket_start):
            return

        segs = await self._fetch_bucket_segs(just_finished_bucket_start, just_finished_bucket_end)
        if not segs:
            # 빈 버킷이면 저장 안 할지, 빈 요약이라도 저장할지 선택.
            # 여기선 저장 안 하고 finalized만 진행(중복 방지 위해)
            self._last_finalized_bucket_start = just_finished_bucket_start
            return

        context = build_context_window_text(segs, max_chars=self.max_chars)
        if not context.strip():
            self._last_finalized_bucket_start = just_finished_bucket_start
            return
        
        print(f"요약전 원본: {context}")  # 디버그용 출력
        summary, keywords = await summarize_text_stub(context)

        await self._write_rollup(
            just_finished_bucket_start,
            just_finished_bucket_end,
            summary,
            keywords,
            raw_chars=len(context),
        )
        self._last_finalized_bucket_start = just_finished_bucket_start

    async def run_forever(self):
        while True:
            try:
                await self.tick_once()
            except Exception as e:
                print("[rollup-5m-bucket] error:", repr(e))
            await asyncio.sleep(self.tick_every_sec)


async def main():
    redis = Redis(host="localhost", port=6379, decode_responses=False)
    worker = Rollup5mBucketWorker(
        redis,
        meeting_id="dev-meeting",
        tick_every_sec=5,
        bucket_sec=300,
        finalize_delay_sec=5,
    )
    await worker.run_forever()


if __name__ == "__main__":
    asyncio.run(main())
