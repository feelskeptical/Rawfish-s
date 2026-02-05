import asyncio
import os
from contextlib import asynccontextmanager
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI
from redis.asyncio import Redis

from drift_check_worker import DriftCheckWorker
from meeting_minutes import create_minutes_router
from rollup_5m_bucket_worker2 import Rollup5mBucketWorker

load_dotenv()
redis_client = None

# 백그라운드 태스크 저장용
background_tasks = []


@asynccontextmanager
async def lifespan(app: FastAPI):
    global redis_client
    """
    FastAPI 서버 시작/종료 시 실행되는 lifespan 이벤트 핸들러
    """
    # 서버 시작 시
    print("🚀 Starting FastAPI server with background workers...")
    
    # Redis 연결
    redis_host = os.getenv("REDIS_HOST", "localhost")
    redis_port = int(os.getenv("REDIS_PORT", 6379))
    meeting_id = "999_test"
    
    redis_client = Redis(host=redis_host, port=redis_port, decode_responses=True)
    # 외부 Redis 연결
    # redis_client= Redis.from_url(os.environ["REDIS_URL"], decode_responses=True)
    

    try:
        pong = await redis_client.ping()
        print("[REDIS CHECK] ping =", pong)
    except Exception as e:
        print("[REDIS CHECK] 연결 실패:", e)


    # Rollup 5분 워커 시작
    rollup_worker = Rollup5mBucketWorker(
        redis=redis_client,
        meeting_id=meeting_id,
        tick_every_sec=5,
        # bucket_sec=300,
        bucket_sec=35,
        finalize_delay_sec=5,
    )
    rollup_task = asyncio.create_task(rollup_worker.run_forever())
    background_tasks.append(rollup_task)
    print("✅ Rollup 5m worker started")
    
    # Drift Check 워커 시작
    sensitivity = os.getenv("DRIFT_SENSITIVITY", "medium")
    drift_worker = DriftCheckWorker(
        redis=redis_client,
        meeting_id=meeting_id,
        every_sec=60,
        sensitivity=sensitivity,
        warmup_sec=300,
    )
    drift_task = asyncio.create_task(drift_worker.run_forever())
    background_tasks.append(drift_task)
    print("✅ Drift check worker started")
    
    yield
    
    # 서버 종료 시
    print("🛑 Shutting down background workers...")
    for task in background_tasks:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    
    await redis_client.close()
    print("✅ All workers stopped")


app = FastAPI(lifespan=lifespan)

# meeting_minutes 라우터 추가
app.include_router(create_minutes_router(lambda: redis_client), prefix="")


@app.get("/")
def root():
    return {
        "message": "AI API Server with Background Workers",
        "workers": ["rollup_5m_bucket_worker", "drift_check_worker"],
        "status": "running"
    }


@app.get("/hello")
def hello(name: str = "world"):
    return {"hello": name}


@app.get("/health")
def health_check():
    """헬스 체크 엔드포인트"""
    return {
        "status": "healthy",
        "workers_active": len(background_tasks),
    }


@app.get("/workers/status")
async def workers_status():
    """워커 상태 확인 엔드포인트"""
    tasks_status = []
    for i, task in enumerate(background_tasks):
        worker_name = "rollup_5m_worker" if i == 0 else "drift_check_worker"
        tasks_status.append({
            "worker": worker_name,
            "running": not task.done(),
            "cancelled": task.cancelled(),
        })
    
    return {
        "workers": tasks_status,
        "total_workers": len(background_tasks),
    }


@app.get("/redis-check")
async def redis_check():
    pong = await redis_client.ping()
    keys = await redis_client.keys("*")
    return {
        "ping": pong,
        "key_count": len(keys),
        "sample_keys": keys[:5],
    }


@app.get("/debug/redis")
async def debug_redis():
    # meeting_id = os.getenv("MEETING_ID", "999_test")
    meeting_id ="999_test"
    stt_key = f"meeting:{meeting_id}:stt:stream"
    rollup_key = f"meeting:{meeting_id}:mem:rollup_5m"

    items = await redis_client.xrevrange(stt_key, max="+", min="-", count=1)
    if items:
        _id, fields = items[0]
        start_cs = int(fields.get("start_cs", 0))
        end_cs = int(fields.get("end_cs", 0))
        latest_audio_sec = (end_cs if end_cs else start_cs) // 100
    else:
        latest_audio_sec = 0

    return {
        "ping": await redis_client.ping(),
        "stt_stream_len": await redis_client.xlen(stt_key),
        "rollup_stream_len": await redis_client.xlen(rollup_key),
        "latest_audio_sec": latest_audio_sec,
        "stt_key": stt_key,
        "rollup_key": rollup_key,
    }

