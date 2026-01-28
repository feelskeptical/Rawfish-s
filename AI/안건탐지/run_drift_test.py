import argparse
import asyncio
import os
import random
import time
from pathlib import Path
import sys

from dotenv import load_dotenv
from redis.asyncio import Redis

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from drift_check_worker import DriftCheckWorker
from rollup_5m_bucket_worker import Rollup5mBucketWorker

load_dotenv()


SAMPLE_LINES = [
    "Let's clarify the agenda scope first.",
    "We should keep 5-minute summaries for context.",
    "Redis Stream fields are ready; I'll tidy them up.",
    "Drift sensitivity should be low, medium, and high.",
    "UI notification could be a simple toast message.",
    "Quick tangent: what should we eat for lunch?",
    "We may need to adjust the sprint schedule.",
    "Next step is to write the test scenarios.",
]


async def seed_fake_final_stream(
    redis: Redis,
    meeting_id: str,
    duration_sec: int,
    interval_sec: float,
) -> None:
    stream_key = f"stt:{meeting_id}:final:stream"
    start = time.time()
    idx = 0
    while time.time() - start < duration_sec:
        now_ts = int(time.time())
        text = random.choice(SAMPLE_LINES)
        payload = {
            "event": "final",
            "meeting_id": meeting_id,
            "speaker": "0",
            "start_cs": str(idx * 100),
            "end_cs": str(idx * 100 + 50),
            "text": text,
            "status": "final",
            "ts": str(now_ts),
        }
        await redis.xadd(stream_key, payload, maxlen=20000, approximate=True)
        idx += 1
        await asyncio.sleep(interval_sec)


async def run_workers(
    meeting_id: str,
    warmup_sec: int,
    sensitivity: str,
    seed_fake: bool,
    seed_duration_sec: int,
    seed_interval_sec: float,
    bucket_sec: int,
    finalize_delay_sec: int,
) -> None:
    redis = Redis(host="localhost", port=6379, decode_responses=False)

    rollup_worker = Rollup5mBucketWorker(
        redis,
        meeting_id=meeting_id,
        tick_every_sec=5,
        bucket_sec=bucket_sec,
        finalize_delay_sec=finalize_delay_sec,
    )
    drift_worker = DriftCheckWorker(
        redis,
        meeting_id=meeting_id,
        every_sec=30,
        sensitivity=sensitivity,
        warmup_sec=warmup_sec,
    )

    tasks = [
        asyncio.create_task(rollup_worker.run_forever()),
        asyncio.create_task(drift_worker.run_forever()),
    ]

    if seed_fake:
        tasks.append(
            asyncio.create_task(
                seed_fake_final_stream(
                    redis,
                    meeting_id=meeting_id,
                    duration_sec=seed_duration_sec,
                    interval_sec=seed_interval_sec,
                )
            )
        )

    await asyncio.gather(*tasks)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Drift detection local runner")
    parser.add_argument("--meeting-id", default="dev-meeting")
    parser.add_argument("--sensitivity", default=os.getenv("DRIFT_SENSITIVITY", "medium"))
    parser.add_argument("--warmup-sec", type=int, default=300)
    parser.add_argument("--bucket-sec", type=int, default=300)
    parser.add_argument("--finalize-delay-sec", type=int, default=5)
    parser.add_argument("--seed-fake", action="store_true")
    parser.add_argument("--seed-duration-sec", type=int, default=600)
    parser.add_argument("--seed-interval-sec", type=float, default=3.0)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    asyncio.run(
        run_workers(
            meeting_id=args.meeting_id,
            warmup_sec=args.warmup_sec,
            sensitivity=args.sensitivity,
            seed_fake=args.seed_fake,
            seed_duration_sec=args.seed_duration_sec,
            seed_interval_sec=args.seed_interval_sec,
            bucket_sec=args.bucket_sec,
            finalize_delay_sec=args.finalize_delay_sec,
        )
    )


if __name__ == "__main__":
    main()
