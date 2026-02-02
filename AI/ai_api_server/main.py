import asyncio
import os
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI
from redis.asyncio import Redis
from dotenv import load_dotenv

from drift_check_worker import DriftCheckWorker
from rollup_5m_bucket_worker2 import Rollup5mBucketWorker

load_dotenv()

# 백그라운드 태스크 저장용
background_tasks = []


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    FastAPI 서버 시작/종료 시 실행되는 lifespan 이벤트 핸들러
    """
    # 서버 시작 시
    print("🚀 Starting FastAPI server with background workers...")
    
    # Redis 연결
    redis_host = os.getenv("REDIS_HOST", "localhost")
    redis_port = int(os.getenv("REDIS_PORT", 6379))
    meeting_id = os.getenv("MEETING_ID", "dev-meeting")
    
    redis_client = Redis(host=redis_host, port=redis_port, decode_responses=True)
    
    # Rollup 5분 워커 시작
    rollup_worker = Rollup5mBucketWorker(
        redis=redis_client,
        meeting_id=meeting_id,
        tick_every_sec=5,
        bucket_sec=300,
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
