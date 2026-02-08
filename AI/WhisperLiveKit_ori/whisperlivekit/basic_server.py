import asyncio
import logging
import json
import base64
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

from whisperlivekit import (AudioProcessor, TranscriptionEngine,
                            get_inline_ui_html, parse_args)
import os
import redis.asyncio as redis
from whisperlivekit.redis_client import RedisClient
from whisperlivekit.stt_stream_publisher import STTStreamPublisher
# from dotenv import load_dotenv

# 외부 레디스 연결
# load_dotenv()


redis_client = None  # lifespan에서 초기화


logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logging.getLogger().setLevel(logging.WARNING)
logger = logging.getLogger(__name__)
logger.setLevel(logging.DEBUG)

args = parse_args()
transcription_engine = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    global transcription_engine, redis_client
    
    # Redis 클라이언트 초기화
    # redis_client = RedisClient(
    #     host="redis",
    #     port=int("6379"),
    # )

    redis_client = redis.from_url(
        os.environ["REDIS_URL"],
        decode_responses=True
    )
    
    # Redis 연결 테스트
    try:
        if await redis_client.ping():
            logger.info("Redis connection successful")
        else:
            logger.warning("Redis ping failed")
    except Exception as e:
        logger.error(f"Redis connection error: {e}")
    
    transcription_engine = TranscriptionEngine(
        **vars(args),
    )
    yield

app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
async def get():
    return HTMLResponse(get_inline_ui_html())


async def handle_websocket_results(websocket, results_generator):
    """Consumes results from the audio processor and sends them via WebSocket."""
    try:
        async for response in results_generator:
            await websocket.send_json(response.to_dict())
        logger.info("Results generator finished. Sending 'ready_to_stop' to client.")
        await websocket.send_json({"type": "ready_to_stop"})
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected while handling results (client likely closed connection).")
    except Exception as e:
        logger.exception(f"Error in WebSocket results handler: {e}")


@app.websocket("/asr")
async def websocket_endpoint(websocket: WebSocket):
    global transcription_engine

    # 1. 웹소켓 연결 수락
    await websocket.accept()

    # 2. URL 쿼리 파라미터에서 meeting_id, speaker_id 추출
    meeting_id = websocket.query_params.get("meeting_id", "default-meeting")
    speaker_id = websocket.query_params.get("speaker_id", "unknown-speaker")
    # meeting_id = "default-meeting"
    # speaker_id = "unknown-speaker"

    logger.info(f"WebSocket connection opened. Meeting: {meeting_id}, Speaker: {speaker_id}")
    
    # Redis 연결 확인
    if redis_client is None:
        logger.error("Redis client is not initialized")
        await websocket.close(code=1011, reason="Redis not available")
        return



    # 3. Publisher 생성
    logger.info(f"Creating STTStreamPublisher for meeting={meeting_id}, speaker={speaker_id}")
    publisher = STTStreamPublisher(
        redis_client=redis_client,
        meeting_id=meeting_id,
        speaker_id=speaker_id,
        maxlen=20000,
    )
    logger.info(f"✅ Publisher created. Stream key: meeting:{meeting_id}:stt:stream")

    # 4. AudioProcessor 생성
    logger.info("Creating AudioProcessor with stream_publisher")
    audio_processor = AudioProcessor(
        stream_publisher=publisher,
        transcription_engine=transcription_engine,
    )

    try:
        await websocket.send_json({"type": "config", "useAudioWorklet": bool(args.pcm_input)})
    except Exception as e:
        logger.warning(f"Failed to send config to client: {e}")

    # 5. 프로세서 작업 시작
    results_generator = await audio_processor.create_tasks()
    websocket_task = asyncio.create_task(handle_websocket_results(websocket, results_generator))

    try:
        while True:
            # [수정] JSON 또는 바이너리 둘 다 처리
            message = await websocket.receive()

            audio_data = None
            relative_time = 0

            if "bytes" in message:
                # 바이너리 직접 수신 (기존 방식 호환)
                audio_data = message["bytes"]
                logger.debug(f"Received binary audio: {len(audio_data)} bytes")

            elif "text" in message:
                # JSON 형식 수신 (프론트엔드 새 방식)
                try:
                    data = json.loads(message["text"])

                    # audio 필드에서 base64 디코딩
                    if "audio" in data:
                        audio_data = base64.b64decode(data["audio"])
                        relative_time = data.get("relativeTime", 0)
                        logger.debug(f"Received JSON audio: {len(audio_data)} bytes, relativeTime: {relative_time}")
                    else:
                        logger.warning(f"JSON message without audio field: {data}")
                        continue

                except json.JSONDecodeError as e:
                    logger.warning(f"Invalid JSON received: {e}")
                    continue
                except Exception as e:
                    logger.error(f"Error processing JSON message: {e}")
                    continue
            else:
                logger.warning("Received message with unknown format")
                continue

            # 오디오 데이터 처리
            if audio_data:
                await audio_processor.process_audio(audio_data)

    except KeyError as e:
        if 'bytes' in str(e):
            logger.warning(f"Client has closed the connection.")
        else:
            logger.error(f"Unexpected KeyError in websocket_endpoint: {e}", exc_info=True)
    except WebSocketDisconnect:
        logger.info(f"WebSocket disconnected. Meeting: {meeting_id}, Speaker: {speaker_id}")
    except Exception as e:
        logger.error(f"Unexpected error in websocket_endpoint main loop: {e}", exc_info=True)
    finally:
        logger.info("Cleaning up WebSocket endpoint...")
        if not websocket_task.done():
            websocket_task.cancel()
        try:
            await websocket_task
        except asyncio.CancelledError:
            logger.info("WebSocket results handler task was cancelled.")
        except Exception as e:
            logger.warning(f"Exception while awaiting websocket_task completion: {e}")

        await audio_processor.cleanup()
        logger.info("WebSocket endpoint cleaned up successfully.")

def main():
    """Entry point for the CLI command."""
    import uvicorn

    uvicorn_kwargs = {
        "app": "whisperlivekit.basic_server:app",
        "host": args.host,
        "port": args.port,
        "reload": False,
        "log_level": "info",
        "lifespan": "on",
    }

    ssl_kwargs = {}
    if args.ssl_certfile or args.ssl_keyfile:
        if not (args.ssl_certfile and args.ssl_keyfile):
            raise ValueError("Both --ssl-certfile and --ssl-keyfile must be specified together.")
        ssl_kwargs = {
            "ssl_certfile": args.ssl_certfile,
            "ssl_keyfile": args.ssl_keyfile
        }

    if ssl_kwargs:
        uvicorn_kwargs = {**uvicorn_kwargs, **ssl_kwargs}
    if args.forwarded_allow_ips:
        uvicorn_kwargs = { **uvicorn_kwargs, "forwarded_allow_ips" : args.forwarded_allow_ips }

    uvicorn.run(**uvicorn_kwargs)

if __name__ == "__main__":
    main()
