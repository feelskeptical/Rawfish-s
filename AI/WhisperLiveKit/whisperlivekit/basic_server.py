import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

from whisperlivekit import (AudioProcessor, TranscriptionEngine,
                            get_inline_ui_html, parse_args)
import os
import redis.asyncio as redis
from whisperlivekit.redis_client import RedisClient
from WhisperLiveKit.whisperlivekit.stt_stream_publisher_ori import STTStreamPublisher

# redis_client = RedisClient(
#     host=os.getenv("REDIS_HOST", "localhost"),
#     port=int(os.getenv("REDIS_PORT", "6379")),
# )

# 외부 레디스 연결
redis_client = redis.from_url(
    os.environ["REDIS_URL"],
    decode_responses=True
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logging.getLogger().setLevel(logging.WARNING)
logger = logging.getLogger(__name__)
logger.setLevel(logging.DEBUG)

args = parse_args()
transcription_engine = None

@asynccontextmanager
async def lifespan(app: FastAPI):    
    global transcription_engine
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
        # when the results_generator finishes it means all audio has been processed
        logger.info("Results generator finished. Sending 'ready_to_stop' to client.")
        await websocket.send_json({"type": "ready_to_stop"})
    except WebSocketDisconnect:
        logger.info("WebSocket disconnected while handling results (client likely closed connection).")
    except Exception as e:
        logger.exception(f"Error in WebSocket results handler: {e}")


"""
여기서 웹소켓으로 음성 받음
meeting_id는 각 회의 고유번호 넣으면 됨. 이 값으로 redis에 넣을 키 만듬. 지금은 하드코딩으로 박혀있음.
"""
# @app.websocket("/asr")
# async def websocket_endpoint(websocket: WebSocket):
#     global transcription_engine
#     audio_processor = AudioProcessor( 
#         transcription_engine=transcription_engine,
#     )
#     await websocket.accept()
#     logger.info("WebSocket connection opened.")

#     meeting_id = "dev-meeting"  #[수정] TODO: 실제론 쿼리/첫 메시지로 받아라

#     publisher = STTStreamPublisher(
#         redis_client=redis_client,
#         meeting_id=meeting_id,
#         maxlen=20000,
#     )

#     audio_processor = AudioProcessor(stream_publisher=publisher)
#     try:
#         await websocket.send_json({"type": "config", "useAudioWorklet": bool(args.pcm_input)})
#     except Exception as e:
#         logger.warning(f"Failed to send config to client: {e}")
            
#     results_generator = await audio_processor.create_tasks()
#     websocket_task = asyncio.create_task(handle_websocket_results(websocket, results_generator))

#     try:
#         while True:
#             message = await websocket.receive_bytes()
#             await audio_processor.process_audio(message)
#     except KeyError as e:
#         if 'bytes' in str(e):
#             logger.warning(f"Client has closed the connection.")
#         else:
#             logger.error(f"Unexpected KeyError in websocket_endpoint: {e}", exc_info=True)
#     except WebSocketDisconnect:
#         logger.info("WebSocket disconnected by client during message receiving loop.")
#     except Exception as e:
#         logger.error(f"Unexpected error in websocket_endpoint main loop: {e}", exc_info=True)
#     finally:
#         logger.info("Cleaning up WebSocket endpoint...")
#         if not websocket_task.done():
#             websocket_task.cancel()
#         try:
#             await websocket_task
#         except asyncio.CancelledError:
#             logger.info("WebSocket results handler task was cancelled.")
#         except Exception as e:
#             logger.warning(f"Exception while awaiting websocket_task completion: {e}")
            
#         await audio_processor.cleanup()
#         logger.info("WebSocket endpoint cleaned up successfully.")

"""
수정ㅋㅋ
"""
@app.websocket("/asr")
async def websocket_endpoint(websocket: WebSocket):
    global transcription_engine
    
    # 1. 웹소켓 연결 수락 (이때 URL 파라미터를 읽을 수 있음)
    await websocket.accept()
    
    # 2. [수정] URL 쿼리 파라미터에서 meeting_id, speaker_id 추출
    # 예: wss://...?meeting_id=5&speaker_id=4
    meeting_id = websocket.query_params.get("meeting_id", "default-meeting")
    speaker_id = websocket.query_params.get("speaker_id", "unknown-speaker")
    
    logger.info(f"WebSocket connection opened. Meeting: {meeting_id}, Speaker: {speaker_id}")

    # 3. [수정] 추출한 meeting_id로 Publisher 생성
    # (각 연결마다 별도의 publisher가 생성되어 해당 회의방 키로 데이터를 쏨)
    publisher = STTStreamPublisher(
        redis_client=redis_client,
        meeting_id=meeting_id,
        maxlen=20000,
    )

    # 4. [수정] AudioProcessor 생성 (한 번만 생성!)
    # - stream_publisher: 위에서 만든 publisher 주입
    # - transcription_engine: 전역 엔진 주입
    audio_processor = AudioProcessor(
        stream_publisher=publisher,
        transcription_engine=transcription_engine,
    )

    try:
        await websocket.send_json({"type": "config", "useAudioWorklet": bool(args.pcm_input)})
    except Exception as e:
        logger.warning(f"Failed to send config to client: {e}")
            
    # 5. [기존 로직] 프로세서 작업 시작
    results_generator = await audio_processor.create_tasks()
    websocket_task = asyncio.create_task(handle_websocket_results(websocket, results_generator))

    try:
        while True:
            message = await websocket.receive_bytes()
            await audio_processor.process_audio(message)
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
        "host":args.host, 
        "port":args.port, 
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
