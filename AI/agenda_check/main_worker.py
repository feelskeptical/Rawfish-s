# main_worker.py
"""
3개 워커를 동시에 실행:
1. DriftCheckWorker - 안건 이탈 감지
2. Rollup5mBucketWorker - 5분 버킷 요약
3. AgendaPusher - 정기적으로 아젠다 업데이트
"""
import asyncio
import os
import time
from pathlib import Path
from redis.asyncio import Redis

from drift_check_worker import DriftCheckWorker
from agenda_check.rollup_5m_bucket_worker import Rollup5mBucketWorker


# class AgendaPusher:
#     """비동기로 주기적으로 아젠다를 Redis에 푸시"""
    
#     def __init__(
#         self,
#         redis: Redis,
#         meeting_id: str,
#         agendas: list,
#         interval_sec: int = 10,
#     ):
#         self.redis = redis
#         self.meeting_id = meeting_id
#         self.agendas = agendas
#         self.interval_sec = interval_sec
#         self.idx = 0
        
#         self.agenda_stream_key = f"meeting:{meeting_id}:agenda:stream"

#     async def run_forever(self):
#         while True:
#             try:
#                 await self.push_agenda()
#             except Exception as e:
#                 print("[agenda-pusher] error:", repr(e))
#             await asyncio.sleep(self.interval_sec)

#     async def push_agenda(self):
#         agenda = self.agendas[self.idx % len(self.agendas)]
#         self.idx += 1
        
#         # Redis Stream에 아젠다 추가
#         await self.redis.xadd(
#             self.agenda_stream_key,
#             {
#                 "agenda": agenda,
#                 "ts": int(time.time()),
#             },
#         )
#         print(f"[agenda-pusher] 아젠다 업데이트: {agenda}")


async def main():
    meeting_id = os.getenv("MEETING_ID", "dev-meeting")
    redis_url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    sensitivity = os.getenv("DRIFT_SENSITIVITY", "medium")

    redis = Redis.from_url(redis_url, decode_responses=False)

    # 3개 워커 생성
    drift = DriftCheckWorker(
        redis,
        meeting_id=meeting_id,
        every_sec=60,
        sensitivity=sensitivity,
        warmup_sec=300,
    )
    
    rollup = Rollup5mBucketWorker(
        redis,
        meeting_id="dev-meeting",
        tick_every_sec=5,
        bucket_sec=300,
        finalize_delay_sec=5,
    )
    

    print("🚀 2개 워커 동시 실행 시작")


    # 3개 워커를 동시에 실행
    await asyncio.gather(
        drift.run_forever(),
        rollup.run_forever(),
    )


if __name__ == "__main__":
    asyncio.run(main())
