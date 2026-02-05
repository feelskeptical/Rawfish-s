# rollup_5m_bucket_worker.py
import asyncio
import os
import time
import os
import httpx
from dataclasses import dataclass
from typing import List, Tuple, Optional

import httpx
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
    5분 구간 텍스트를 길이 제한(max_chars) 내에서 구성한다.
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
        api_key = os.getenv("GMS_KEY")
        if not api_key:
            raise ValueError("GMS_KEY not found in environment variables")
        # print(f"5분 요약 api호출!!! {datetime.now().isoformat()}")
        global api_call_time
        api_call_time += 1
        # print(f"[5분 요약] API Call Count: {api_call_time}")
        
        
        url = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions"
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        }
        data = {
            "model": "gpt-4o-mini",
            "messages": [
                {
                    "role": "developer",
                    "content": (
                        "출력 형식을 반드시 지켜라.\n\n"
                        "출력 형식:\n"
                        "SUMMARY:\n"
                        "<2~3문장 요약>\n\n"
                        "**Keywords:** <쉼표로 구분된 8~12개 키워드>\n\n"
                        "추가 텍스트는 출력하지 마라."
                    ),
                },
                {"role": "user", "content": text},
            ],
        }

        async with httpx.AsyncClient() as client:
            response = await client.post(url, headers=headers, json=data, timeout=30.0)
            response.raise_for_status()
            result = response.json()
            content = result["choices"][0]["message"]["content"]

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

            # print(f"result: {result}")
            # print(f"summary: {summary}")

            return summary, keywords
    except Exception as e:
        print(f"[summarize_text_stub] API error: {repr(e)}")
        # 오류 시 간단한 요약/키워드 추출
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
    - 5분 버킷(회의 시간 기준)을 만들고 요약한다.
    - 버킷 종료 후 finalize_delay_sec 동안 추가 유입이 없으면 요약을 확정한다.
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

        self.final_stream_key = f"meeting:{meeting_id}:stt:stream"
        self.rollup_5m_key = f"meeting:{meeting_id}:mem:rollup_5m"
        self.offtopic_stream_key = f"meeting:{meeting_id}:drift:offtopic:stream"

        # 마지막으로 확정된 버킷 시작 시각(회의 시간, 초)
        # 최초 버킷(0~bucket_sec)을 건너뛰지 않도록 음수로 초기화
        self._last_finalized_bucket_start: int = -self.bucket_sec

    def _bucket_start(self, ts_sec: int) -> int:
        return (ts_sec // self.bucket_sec) * self.bucket_sec

    def _audio_sec_from_fields(self, fields) -> int:
        start_raw = fields.get(b"start_cs") if b"start_cs" in fields else fields.get("start_cs")
        end_raw = fields.get(b"end_cs") if b"end_cs" in fields else fields.get("end_cs")
        # print(f"start_raw: {start_raw}, end_raw: {end_raw}")

        start_cs = _to_int(_decode(start_raw), 0)
        end_cs = _to_int(_decode(end_raw), 0)
        # print(f"start_cs: {start_cs}, end_cs: {end_cs}")

        audio_cs = end_cs if end_cs > 0 else start_cs
        if audio_cs <= 0:
            return 0
        return int(audio_cs // 100)

    async def _get_latest_audio_and_ingest_ts(self) -> Tuple[int, int]:
        # print("최신 오디오 및 수신 타임스탬프 가져오기")
        # print(f"DEBUG: 요청하려는 키 = '{self.final_stream_key}'") # 따옴표 필수
        exists = await self.redis.exists(self.final_stream_key)
        # print(f"DEBUG: 해당 키 존재 여부 (1=있음, 0=없음) = {exists}")
        type_chk = await self.redis.type(self.final_stream_key)
        # print(f"DEBUG: 해당 키의 타입 = {type_chk}")

        items = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=1)
        if not items:
            print("No items found in final stream")
            return 0, 0
        _id, fields = items[0]
        ts_raw = fields.get(b"ts") if b"ts" in fields else fields.get("ts")
        # print(f"ts_raw: {ts_raw}")
        ingest_ts = _to_int(_decode(ts_raw), 0)
        audio_sec = self._audio_sec_from_fields(fields)
        return audio_sec, ingest_ts

    def _merge_intervals(self, intervals: List[Tuple[int, int]]) -> List[Tuple[int, int]]:
        if not intervals:
            return []
        intervals.sort(key=lambda x: x[0])
        merged: List[Tuple[int, int]] = []
        cur_start, cur_end = intervals[0]
        for start, end in intervals[1:]:
            if start <= cur_end:
                cur_end = max(cur_end, end)
            else:
                merged.append((cur_start, cur_end))
                cur_start, cur_end = start, end
        merged.append((cur_start, cur_end))
        return merged

    async def _get_offtopic_intervals(self, bucket_start: int, bucket_end: int) -> List[Tuple[int, int]]:
        items = await self.redis.xrevrange(self.offtopic_stream_key, max="+", min="-", count=2000)
        intervals: List[Tuple[int, int]] = []
        for _id, fields in items:
            start_raw = fields.get(b"start_sec") if b"start_sec" in fields else fields.get("start_sec")
            end_raw = fields.get(b"end_sec") if b"end_sec" in fields else fields.get("end_sec")
            start_sec = _to_int(_decode(start_raw), 0)
            end_sec = _to_int(_decode(end_raw), 0)
            if start_sec <= 0 or end_sec <= 0:
                continue
            if end_sec <= bucket_start or start_sec >= bucket_end:
                continue
            intervals.append((start_sec, end_sec))
        return self._merge_intervals(intervals)

    def _is_offtopic(self, audio_sec: int, intervals: List[Tuple[int, int]]) -> bool:
        for start, end in intervals:
            if start <= audio_sec <= end:
                return True
        return False

    async def _fetch_bucket_segs(
        self,
        bucket_start: int,
        bucket_end: int,
        offtopic_intervals: List[Tuple[int, int]],
    ) -> List[FinalSeg]:
        """
        bucket_start <= audio_sec < bucket_end 범위의 final 세그먼트만 수집.
        - XREVRANGE로 최신부터 훑고, audio_sec가 bucket_start보다 작아지면 중단.
        """
        entries = await self.redis.xrevrange(self.final_stream_key, max="+", min="-", count=self.max_read)

        segs: List[FinalSeg] = []
        for _id, fields in entries:
            audio_sec = self._audio_sec_from_fields(fields)
            if audio_sec == 0:
                continue

            if audio_sec < bucket_start:
                break
            if audio_sec >= bucket_end:
                continue
            # if offtopic_intervals and self._is_offtopic(audio_sec, offtopic_intervals):
            #     continue

            speaker_raw = fields.get(b"userId") if b"userId" in fields else fields.get("userId")
            start_raw = fields.get(b"start_cs") if b"start_cs" in fields else fields.get("start_cs")
            end_raw = fields.get(b"end_cs") if b"end_cs" in fields else fields.get("end_cs")
            text_raw = fields.get(b"stt") if b"stt" in fields else fields.get("stt")
            is_off = offtopic_intervals and self._is_offtopic(audio_sec, offtopic_intervals)

            text = _decode(text_raw).strip()
            if not text:
                continue

            if is_off:
                text = f"[OFF_TOPIC] {text}"


            segs.append(
                FinalSeg(
                    ts=audio_sec,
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
        중복 요약 방지: 마지막 확정 버킷 시작 시각만 in-memory로 저장.
        멀티 인스턴스 환경이면 Redis 상태로 확장 필요.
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
        # print("[rollup검증확인용] latest_audio_sec, latest_ingest_ts =", latest_audio_sec, latest_ingest_ts)
        # print("[rollup검증확인용] current_bucket_end =", current_bucket_end)
        # print("[rollup검증확인용] now_ts =", now_ts, "finalize_gate =", (latest_ingest_ts + self.finalize_delay_sec if latest_ingest_ts else None))


        # 최신 세그먼트의 오디오 시간 기준으로 버킷을 계산한다.
        latest_audio_sec, latest_ingest_ts = await self._get_latest_audio_and_ingest_ts()
        if latest_audio_sec <= 0:
            # print("[rollup] no latest audio_sec")
            return

        current_bucket_end = self._bucket_start(latest_audio_sec)
        if current_bucket_end <= 0:
            # print("[rollup] no valid current_bucket_end")
            return

        just_finished_bucket_end = current_bucket_end
        just_finished_bucket_start = just_finished_bucket_end - self.bucket_sec

        # 최근 유입 이후 일정 시간이 지나야 확정
        if latest_ingest_ts and now_ts < latest_ingest_ts + self.finalize_delay_sec:
            # print("[rollup] waiting finalize gate", now_ts, latest_ingest_ts)
            return

        # 중복 방지
        if await self._already_finalized(just_finished_bucket_start):
            # print("[rollup] already finalized", just_finished_bucket_start)
            return

        offtopic_intervals = await self._get_offtopic_intervals(just_finished_bucket_start, just_finished_bucket_end)
        segs = await self._fetch_bucket_segs(
            just_finished_bucket_start,
            just_finished_bucket_end,
            offtopic_intervals,
        )
        if not segs:
            # 빈 버킷이면 확정만 하고 종료
            self._last_finalized_bucket_start = just_finished_bucket_start
            return

        context = build_context_window_text(segs, max_chars=self.max_chars)
        if not context.strip():
            self._last_finalized_bucket_start = just_finished_bucket_start
            return
        
        # print(f"요약전 원본: {context}")  # 디버그용 출력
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
        print("5분 요약 시작했다!!!!")
        while True:
            try:
                await self.tick_once()
            except Exception as e:
                print("[rollup-5m-bucket] error:", repr(e))
            await asyncio.sleep(self.tick_every_sec)


# async def main():
#     redis = Redis(host="localhost", port=6379, decode_responses=False)
#     # redis= Redis.from_url(
#     #     os.environ["REDIS_URL"],
#     #     decode_responses=False
#     # )
#     worker = Rollup5mBucketWorker(
#         redis,
#         meeting_id="888_test",
#         tick_every_sec=5,
#         bucket_sec=35,
#         finalize_delay_sec=5,
#     )
#     await worker.run_forever()


# if __name__ == "__main__":
#     asyncio.run(main())
