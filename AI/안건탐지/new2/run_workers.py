# run_workers.py
import asyncio
import os
from redis.asyncio import Redis

from drift_check_worker import DriftCheckWorker
from rollup_5m_bucket_worker import Rollup5mBucketWorker


async def main():
    meeting_id = os.getenv("MEETING_ID", "dev-meeting")
    # redis_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")

    # redis = Redis.from_url(redis_url, decode_responses=False)
    redis = Redis(host="localhost", port=6379, decode_responses=False)

    drift = DriftCheckWorker(redis, meeting_id=meeting_id, every_sec=60)
    rollup = Rollup5mBucketWorker(redis, meeting_id=meeting_id, every_sec=5)

    await asyncio.gather(
        drift.run_forever(),
        rollup.run_forever(),
    )


if __name__ == "__main__":
    asyncio.run(main())
