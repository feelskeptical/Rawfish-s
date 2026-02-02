
import logging

logger = logging.getLogger(__name__)

def load_file(warmup_file=None, timeout=5):
    import os
    import tempfile
    import urllib.request

    import librosa

    if warmup_file == "":
        logger.info(f"Skipping warmup.")
        return None

    # [수정됨] 기본 웜업 파일로 로컬 한국어 파일 사용
    if warmup_file is None:
        # 현재 스크립트 실행 위치(프로젝트 루트)에서 파일 찾기
        warmup_file = "warmup.wav" 
        
        # 만약 파일을 못 찾으면 경고 로그 출력
        if not os.path.exists(warmup_file):
            logger.warning(f"기본 웜업 파일 '{warmup_file}'을 찾을 수 없습니다. 경로를 확인해주세요.")
            return None

    # Validate file and load
    if not os.path.exists(warmup_file) or os.path.getsize(warmup_file) == 0:
        logger.warning(f"Warmup file {warmup_file} is invalid or missing.")
        return None

    try:
        audio, _ = librosa.load(warmup_file, sr=16000)
        return audio
    except Exception as e:
        logger.warning(f"Failed to load warmup file: {e}")
        return None

def warmup_asr(asr, warmup_file=None, timeout=5):
    """
    Warmup the ASR model by transcribing a short audio file.
    """
    audio = load_file(warmup_file=warmup_file, timeout=timeout)
    if audio is None:
        logger.warning("Warmup file unavailable. Skipping ASR warmup.")
        return
    asr.transcribe(audio)
    logger.info("ASR model is warmed up.")