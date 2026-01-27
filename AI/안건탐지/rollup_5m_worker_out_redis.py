# rollup_5m_worker.py
import asyncio
import time
import os
import httpx
from dataclasses import dataclass
from typing import List, Tuple
from dotenv import load_dotenv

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


def _decode(x) -> str:
    if isinstance(x, (bytes, bytearray)):
        return x.decode("utf-8", errors="ignore")
    return str(x)


def _to_int(x, default=0) -> int:
    try:
        return int(x)
    except Exception:
        return default


def build_context_window_text(segs: List[FinalSeg], max_chars: int = 4000) -> str:
    """
    segs(시간순)에서 뒤에서부터 max_chars만큼 누적.
    5분은 1분보다 텍스트가 길어질 확률이 높아서 max_chars를 좀 키움.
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


class Rollup5mWorker:
    """
    5분 구간 요약:
    - final_stream에서 최근 300초(5분) 텍스트 수집
    - 요약 생성
    - meeting:{m}:mem:rollup:5m 스트림에 저장
    - '5분 버킷' 기준으로 중복 저장 방지
    """

    def __init__(
        self,
        redis: Redis,
        meeting_id: str,
        every_sec: int = 30,
        lookback_sec: int = 300,
        max_read: int = 1000,
        max_chars: int = 6000,
    ):
        self.redis = redis
        self.meeting_id = meeting_id
        self.every_sec = every_sec
        self.lookback_sec = lookback_sec
        self.max_read = max_read
        self.max_chars = max_chars

        self.final_stream_key = f"stt:{meeting_id}:final:stream"
        self.rollup_5m_key = f"summary:{meeting_id}:mem:rollup:5m"

        # 마지막으로 저장한 "5분 버킷 시작 시각"
        self._last_bucket_start: int = 0

    @staticmethod
    def _bucket_start(ts: int, bucket_sec: int) -> int:
        # 예: 5분 버킷이면 ts를 300으로 나눈 몫 * 300
        return (ts // bucket_sec) * bucket_sec

    async def _fetch_recent_final(self, now_ts: int) -> List[FinalSeg]:
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read)

        cutoff = now_ts - self.lookback_sec
        segs: List[FinalSeg] = []

        for _id, fields in entries:
            # bytes 키 대응
            ts_raw = fields.get(b"ts") if b"ts" in fields else fields.get("ts")
            ts = _to_int(_decode(ts_raw), 0)

            # ts 없으면 정확히 window 못 잡으니 스킵(권장)
            if ts == 0:
                continue

            if ts < cutoff:
                break

            speaker_raw = fields.get(b"speaker") if b"speaker" in fields else fields.get("speaker")
            start_raw = fields.get(b"start_cs") if b"start_cs" in fields else fields.get("start_cs")
            end_raw = fields.get(b"end_cs") if b"end_cs" in fields else fields.get("end_cs")
            text_raw = fields.get(b"text") if b"text" in fields else fields.get("text")

            speaker = _to_int(_decode(speaker_raw), -1)
            start_cs = _to_int(_decode(start_raw), 0)
            end_cs = _to_int(_decode(end_raw), 0)
            text = _decode(text_raw).strip()

            if not text:
                continue

            segs.append(FinalSeg(ts=ts, speaker=speaker, start_cs=start_cs, end_cs=end_cs, text=text))

        segs.sort(key=lambda s: s.ts)
        return segs

    async def _write_rollup(self, ts_start: int, ts_end: int, summary: str, keywords: List[str], raw_chars: int):
        payload = {
            "ts_start": str(ts_start),
            "ts_end": str(ts_end),
            "summary": summary,
            "keywords": ",".join(keywords),
            "raw_chars": str(raw_chars),
            "bucket": str(ts_start),  # 5분 버킷 시작
        }
        await self.redis.xadd(self.rollup_5m_key, payload, maxlen=2000, approximate=True)

    async def tick_once(self):
        now_ts = int(time.time())

        # 5분 버킷 계산: 이 버킷은 [bucket_start, bucket_start+300)
        bucket_start = self._bucket_start(now_ts, self.lookback_sec)
        bucket_end = bucket_start + self.lookback_sec

        # 아직 같은 버킷이면 저장하지 않음 (중복 방지)
        if bucket_start == self._last_bucket_start:
            return

        segs = await self._fetch_recent_final(now_ts)
        if not segs:
            # 데이터 없으면 버킷만 갱신할지/말지 선택 문제.
            # 여기선 "빈 요약은 저장 안 하고" 버킷만 갱신해 중복 반복을 막는다.
            self._last_bucket_start = bucket_start
            return

        context = build_context_window_text(segs, max_chars=self.max_chars)
        print(f"요약전 원본: {context}")  # 디버그용 출력
        if not context.strip():
            self._last_bucket_start = bucket_start
            return

        summary, keywords = await summarize_text_stub(context)

        # 저장: ts_start=버킷 시작, ts_end=버킷 끝(형식적으로)
        await self._write_rollup(bucket_start, bucket_end, summary, keywords, raw_chars=len(context))
        self._last_bucket_start = bucket_start

    async def run_forever(self):
        while True:
            try:
                await self.tick_once()
            except Exception as e:
                print("[rollup-5m] error:", repr(e))
            await asyncio.sleep(self.every_sec)


async def main():
    # 외부레디스
    # redis = Redis.from_url(
    #     os.environ["REDIS_URL"],
    #     decode_responses=False
    # )

    # 내부레디스
    redis = Redis(host="localhost", port=6379, decode_responses=False)

    worker = Rollup5mWorker(
        redis,
        meeting_id="dev-meeting",
        every_sec=10
    )
    await worker.run_forever()


if __name__ == "__main__":
    asyncio.run(main())
