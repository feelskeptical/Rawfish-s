# llm_client.py
import json
import os
import time
from dataclasses import dataclass
from typing import Any, Dict, Optional
from pathlib import Path
import requests

# .env 파일 로드 (안건탐지 디렉토리 기준)
try:
    from dotenv import load_dotenv
    env_path = Path(__file__).parent.parent / ".env"
    load_dotenv(env_path)
except ImportError:
    pass

api_call_time = 0

@dataclass
class LLMConfig:
    api_key: str
    base_url: str = "https://gms.ssafy.io/gmsapi/api.openai.com/v1/chat/completions"
    model: str = "gpt-4o-mini"
    timeout_sec: int = 30


class LLMClient:
    """
    OpenAI Chat Completions REST 호출.
    - 네가 이미 쓰던 방식(요청 payload) 유지.
    - 응답은 JSON 문자열을 강제하도록 프롬프트에서 통제할 것.
    """

    def __init__(self, cfg: LLMConfig):
        self.cfg = cfg

    def chat_json(self, system: str, user: str) -> Dict[str, Any]:
        global api_call_time
        api_call_time += 1
        print(f"[LLMClient] API Call Count: {api_call_time}")
        
        headers = {
            "Authorization": f"Bearer {self.cfg.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": self.cfg.model,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user},
            ],
            "temperature": 0.2,
        }
        r = requests.post(self.cfg.base_url, headers=headers, json=payload, timeout=self.cfg.timeout_sec)
        r.raise_for_status()
        data = r.json()
        content = data["choices"][0]["message"]["content"]

        # 모델이 코드블록으로 감싸도 벗겨냄
        content = content.strip()
        if content.startswith("```"):
            content = content.split("\n", 1)[1]
            if content.endswith("```"):
                content = content[:-3]
            content = content.strip()

        return json.loads(content)


def now_ts() -> int:
    return int(time.time())


def clamp_text(s: str, max_chars: int) -> str:
    s = (s or "").strip()
    if len(s) <= max_chars:
        return s
    return s[:max_chars] + "…"


def join_lines(lines, sep="\n", max_chars: int = 6000) -> str:
    """
    lines: List[str]
    전체 길이 제한 걸어서 LLM 입력 폭발 방지
    """
    buf = []
    total = 0
    for line in lines:
        line = (line or "").strip()
        if not line:
            continue
        if total + len(line) + len(sep) > max_chars:
            break
        buf.append(line)
        total += len(line) + len(sep)
    return sep.join(buf)


def env_llm_config() -> LLMConfig:
    # 환경 변수 재확인 (혹시 모를 로딩 순서 문제 방지)
    key = os.getenv("GMS_KEY", "")
    if not key:
        # .env 다시 시도
        try:
            from dotenv import load_dotenv
            env_path = Path(__file__).parent.parent / ".env"
            load_dotenv(env_path, override=True)
            key = os.getenv("GMS_KEY", "")
        except ImportError:
            pass
    
    if not key:
        raise RuntimeError("GMS_KEY env is missing. Check .env file location.")
    
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
    
    # 디버그 출력 추가
    print(f"[env_llm_config] API Key loaded: {key[:10]}... (length: {len(key)})")
    print(f"[env_llm_config] Model: {model}")
    
    return LLMConfig(api_key=key, model=model)
