import asyncio
import logging
import os
import time
from contextlib import asynccontextmanager

import redis.asyncio as redis
from dotenv import load_dotenv
from fastapi import FastAPI
from redis.asyncio.retry import Retry
from redis.backoff import ExponentialBackoff

from drift_check_worker import DriftCheckWorker
from meeting_minutes import create_minutes_router
from rollup_5m_bucket_worker2 import Rollup5mBucketWorker

load_dotenv()

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)

# -----------------------------
# Redis keys / conventions
# -----------------------------
# 백엔드가 관리하는 "현재 활성 meeting_id" 목록 (SET 권장)
ACTIVE_KEY = "meeting:active"

# STT stream key convention (너희가 말한 형태)
STT_STREAM_KEY = lambda mid: f"meeting:{mid}:stt:stream"
ROLLUP_STREAM_KEY = lambda mid: f"meeting:{mid}:mem:rollup_5m"


class RedisManager:
    """Redis 연결 관리 및 자동 재연결 처리"""

    def __init__(self):
        self.client = None
        self.is_connected = False
        self._reconnect_task = None

    async def connect(self, url: str = None, max_retries: int = 5):
        """Redis 연결 (재시도 로직 포함)"""
        retry = Retry(ExponentialBackoff(cap=10, base=1), max_retries)

        if url:
            self.client = redis.from_url(
                url,
                decode_responses=True,
                retry=retry,
                retry_on_timeout=True,
                socket_timeout=5.0,
                socket_connect_timeout=5.0,
                health_check_interval=30,  # 30초마다 헬스체크
            )
        else:
            print(f"⚠️ No REDIS_URL provided, using default localhost:6379")
            host = os.getenv("REDIS_HOST", "localhost")
            port = int(os.getenv("REDIS_PORT", "6379"))
            self.client = redis.Redis(
                host=host,
                port=port,
                decode_responses=True,
                retry=retry,
                retry_on_timeout=True,
                socket_timeout=5.0,
                socket_connect_timeout=5.0,
                health_check_interval=30,
            )

        # 초기 연결 확인
        for attempt in range(max_retries):
            try:
                await self.client.ping()
                self.is_connected = True
                logger.info("✅ Redis connection successful")
                return True
            except Exception as e:
                wait_time = min(2**attempt, 30)
                logger.warning(
                    f"⚠️ Redis connection attempt {attempt + 1}/{max_retries} failed: {e}, "
                    f"retrying in {wait_time}s"
                )
                await asyncio.sleep(wait_time)

        logger.error("❌ Redis connection failed after all retries")
        return False

    async def ensure_connected(self):
        """연결 상태 확인 및 재연결"""
        if not self.is_connected or not self.client:
            return False

        try:
            await self.client.ping()
            return True
        except Exception as e:
            logger.warning(f"⚠️ Redis health check failed: {e}")
            self.is_connected = False
            # 백그라운드 재연결 시작
            if not self._reconnect_task or self._reconnect_task.done():
                self._reconnect_task = asyncio.create_task(self._reconnect())
            return False

    async def _reconnect(self):
        """백그라운드 재연결"""
        logger.info("🔄 Starting Redis reconnection...")
        redis_url = os.getenv("REDIS_URL")
        await self.connect(redis_url)

    async def close(self):
        """연결 종료"""
        if self.client:
            await self.client.aclose()
            self.is_connected = False
            logger.info("🛑 Redis connection closed")


class MeetingWorkerManager:
    """
    역할:
    - Redis의 ACTIVE_KEY(meeting:active)를 주기적으로 확인한다.
    - active에 새 meeting_id가 들어오면:
        * 그 meeting_id 전용 Rollup / Drift 워커를 각각 1개씩 시작한다.
    - active에서 meeting_id가 빠지면:
        * 해당 meeting_id 전용 워커 태스크를 cancel해서 내린다.

    주의:
    - FastAPI 서버 프로세스 자체를 껐다 켜지 않는다.
      (프로세스는 계속 떠 있고, meeting별 워커만 증감)
    """

    def __init__(self, redis: redis):
        self.redis = redis

        # meeting_id -> {"rollup": Task, "drift": Task}
        self.tasks: dict[str, dict[str, asyncio.Task]] = {}

        # run() 루프 종료 플래그
        self._stop = asyncio.Event()

    async def run(self):
        """매니저 메인 루프: active meeting을 감시하며 워커를 올리고/내린다."""
        while not self._stop.is_set():
            active_meetings = await self.redis.smembers(ACTIVE_KEY)

            # 1) 새로 생긴 meeting -> 워커 시작
            for meeting_id in active_meetings:
                if meeting_id not in self.tasks:
                    self.tasks[meeting_id] = {}
                    await self._start_workers(meeting_id)

            # 2) 사라진 meeting -> 워커 종료
            for meeting_id in list(self.tasks.keys()):
                if meeting_id not in active_meetings:
                    await self._stop_workers(meeting_id)
                    self.tasks.pop(meeting_id, None)

            # polling 주기
            await asyncio.sleep(1)

    async def stop(self):
        """FastAPI 종료 시 호출: 매니저 루프 정지 + 모든 meeting 워커 정리."""
        self._stop.set()

        # 남아있는 모든 meeting 워커를 종료
        for meeting_id in list(self.tasks.keys()):
            await self._stop_workers(meeting_id)
            self.tasks.pop(meeting_id, None)

    async def _start_workers(self, meeting_id: str):
        """meeting_id 전용 워커 2개(rollup/drift) 생성 및 실행."""
        print(f"✅ [manager] start workers for meeting_id={meeting_id}")

        # # (선택) meeting 시작 시점 기록
        # await self.redis.hset(
        #     f"meeting:{meeting_id}:ai:meta",
        #     mapping={"started_ts": str(int(time.time()))},
        # )

        # 1) Rollup 5분 워커
        rollup_worker = Rollup5mBucketWorker(
            redis=self.redis,
            meeting_id=meeting_id,
            tick_every_sec=5,
            # bucket_sec=300,  # 운영값
            bucket_sec=300,
            finalize_delay_sec=5,
        )
        rollup_task = asyncio.create_task(rollup_worker.run_forever())
        self.tasks[meeting_id]["rollup"] = rollup_task

        # 2) Drift Check 워커
        sensitivity = os.getenv("DRIFT_SENSITIVITY", "medium")
        drift_worker = DriftCheckWorker(
            redis=self.redis,
            meeting_id=meeting_id,
            every_sec=60,
            sensitivity=sensitivity,
            warmup_sec=300,
        )
        drift_task = asyncio.create_task(drift_worker.run_forever())
        self.tasks[meeting_id]["drift"] = drift_task

    async def _stop_workers(self, meeting_id: str):
        """meeting_id 전용 워커 태스크 cancel + 종료 대기."""
        print(f"🛑 [manager] stop workers for meeting_id={meeting_id}")
        task_map = self.tasks.get(meeting_id, {})

        # cancel 요청
        for t in task_map.values():
            t.cancel()

        # cancel된 태스크가 실제로 끝날 때까지 기다림
        await asyncio.gather(*task_map.values(), return_exceptions=True)


redis_manager: RedisManager | None = None
manager_task: asyncio.Task | None = None
manager: MeetingWorkerManager | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """FastAPI 서버 시작/종료 시 실행되는 lifespan 이벤트 핸들러"""
    global redis_manager, manager_task, manager

    logger.info("🚀 Starting FastAPI server with meeting worker manager...")

    # Redis 연결 (재연결 로직 포함)
    redis_manager = RedisManager()
    redis_url = os.getenv("REDIS_URL")
    connected = await redis_manager.connect(redis_url)

    if not connected:
        logger.error("❌ Failed to connect to Redis, some features may not work")
        # Redis 없이도 서버는 실행되지만, 워커는 동작하지 않음
        app.state.redis = redis_manager
        yield
        return

    # FastAPI app state에 저장
    app.state.redis = redis_manager

    # meeting worker manager 시작
    manager = MeetingWorkerManager(redis_manager.client)
    manager_task = asyncio.create_task(manager.run())

    try:
        yield
    finally:
        logger.info("🛑 Shutting down meeting worker manager...")

        if manager is not None:
            await manager.stop()

        if manager_task is not None:
            manager_task.cancel()
            await asyncio.gather(manager_task, return_exceptions=True)

        if redis_manager is not None:
            await redis_manager.close()

        logger.info("✅ Server shutdown complete")


app = FastAPI(lifespan=lifespan)

# meeting_minutes 라우터 추가
app.include_router(create_minutes_router(lambda: redis_manager.client if redis_manager else None), prefix="")


@app.get("/")
def root():
    return {
        "message": "AI API Server with per-meeting background workers",
        "active_key": ACTIVE_KEY,
        "workers": ["rollup_5m_bucket_worker", "drift_check_worker"],
        "status": "running",
    }


@app.get("/health")
async def health_check():
    """헬스 체크 엔드포인트"""
    redis_status = "disconnected"
    active = []

    if redis_manager and await redis_manager.ensure_connected():
        redis_status = "connected"
        active = await redis_manager.client.smembers(ACTIVE_KEY)

    running_meetings = list(manager.tasks.keys()) if manager else []

    return {
        "status": "healthy" if redis_status == "connected" else "degraded",
        "redis_status": redis_status,
        "active_meeting_count": len(active),
        "worker_meeting_count": len(running_meetings),
        "active_meetings": list(active)[:10],
        "worker_meetings": running_meetings[:10],
    }


@app.get("/workers/status")
async def workers_status():
    """워커 상태 확인 엔드포인트 (meeting별)"""
    if manager is None:
        return {"workers": [], "total_meetings": 0}

    out = []
    for meeting_id, tmap in manager.tasks.items():
        out.append(
            {
                "meeting_id": meeting_id,
                "rollup_running": ("rollup" in tmap) and (not tmap["rollup"].done()),
                "drift_running": ("drift" in tmap) and (not tmap["drift"].done()),
            }
        )

    return {
        "workers": out,
        "total_meetings": len(manager.tasks),
    }


@app.get("/redis-check")
async def redis_check():
    if not redis_manager or not await redis_manager.ensure_connected():
        return {
            "status": "disconnected",
            "error": "Redis connection not available",
        }

    pong = await redis_manager.client.ping()
    keys = await redis_manager.client.keys("*")
    return {
        "status": "connected",
        "ping": pong,
        "key_count": len(keys),
        "sample_keys": keys[:10],
    }


@app.get("/debug/redis")
async def debug_redis(meeting_id: str):
    """
    meeting_id를 쿼리로 받아서 해당 meeting의 STT/rollup 상태를 확인.

    호출 예:
    - /debug/redis?meeting_id=999_test
    """
    if not redis_manager or not await redis_manager.ensure_connected():
        return {
            "error": "Redis connection not available",
            "meeting_id": meeting_id,
        }

    stt_key = STT_STREAM_KEY(meeting_id)
    rollup_key = ROLLUP_STREAM_KEY(meeting_id)

    items = await redis_manager.client.xrevrange(stt_key, max="+", min="-", count=1)
    if items:
        _id, fields = items[0]
        start_cs = int(fields.get("start_cs", 0))
        end_cs = int(fields.get("end_cs", 0))
        latest_audio_sec = (end_cs if end_cs else start_cs) // 100
    else:
        latest_audio_sec = 0

    return {
        "ping": await redis_manager.client.ping(),
        "meeting_id": meeting_id,
        "stt_stream_len": await redis_manager.client.xlen(stt_key),
        "rollup_stream_len": await redis_manager.client.xlen(rollup_key),
        "latest_audio_sec": latest_audio_sec,
        "stt_key": stt_key,
        "rollup_key": rollup_key,
    }
