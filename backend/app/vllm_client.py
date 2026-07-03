from __future__ import annotations

import json
import time
from collections.abc import AsyncGenerator
from typing import Any

import httpx

from .config import get_settings


async def stream_vllm_chat(
    messages: list[dict[str, str]],
) -> AsyncGenerator[str, None]:
    settings = get_settings()
    url = f"{settings.vllm_base_url.rstrip('/')}/chat/completions"
    headers = {"Authorization": f"Bearer {settings.vllm_api_key}"}
    payload: dict[str, Any] = {
        "model": settings.vllm_model,
        "messages": messages,
        "temperature": 0.2,
        "stream": True,
    }
    timeout = httpx.Timeout(connect=10.0, read=None, write=30.0, pool=10.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream("POST", url, headers=headers, json=payload) as response:
            response.raise_for_status()
            async for line in response.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = line.removeprefix("data:").strip()
                if data == "[DONE]":
                    break
                try:
                    event = json.loads(data)
                except json.JSONDecodeError:
                    continue
                delta = event.get("choices", [{}])[0].get("delta", {})
                content = delta.get("content")
                if content:
                    yield content


async def check_vllm_health() -> bool:
    settings = get_settings()
    url = f"{settings.vllm_base_url.rstrip('/')}/models"
    headers = {"Authorization": f"Bearer {settings.vllm_api_key}"}
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            response = await client.get(url, headers=headers)
            return response.status_code < 500
    except Exception:
        return False


def estimate_tokens(text: str) -> int:
    return max(1, len(text.split()) * 4 // 3) if text.strip() else 0


def now_ms(start: float) -> int:
    return int((time.perf_counter() - start) * 1000)

