from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse, urlunparse

import httpx

from .config import get_settings


def _metrics_url() -> str:
    settings = get_settings()
    if settings.vllm_metrics_url:
        return settings.vllm_metrics_url

    parsed = urlparse(settings.vllm_base_url)
    path = parsed.path.rstrip("/")
    if path.endswith("/v1"):
        path = path[:-3]
    return urlunparse(parsed._replace(path=f"{path}/metrics", params="", query="", fragment=""))


def _metric_value(text: str, metric_name: str, label_filter: dict[str, str] | None = None) -> float | None:
    for line in text.splitlines():
        if line.startswith("#") or not line.startswith(metric_name):
            continue
        remainder = line[len(metric_name):]
        if remainder and not remainder.startswith("{") and not remainder.startswith(" "):
            continue
        if label_filter and not all(f'{key}="{value}"' in line for key, value in label_filter.items()):
            continue
        parts = line.split()
        if not parts:
            continue
        try:
            return float(parts[-1])
        except ValueError:
            continue
    return None


def _histogram_average(text: str, base_name: str) -> float:
    total = _metric_value(text, f"{base_name}_sum")
    count = _metric_value(text, f"{base_name}_count")
    if total is None or not count:
        return 0.0
    return total / count


def _label_value(text: str, metric_name: str, label_name: str) -> str | None:
    prefix = f"{metric_name}{{"
    for line in text.splitlines():
        if not line.startswith(prefix):
            continue
        label_prefix = f'{label_name}="'
        start = line.find(label_prefix)
        if start == -1:
            continue
        start += len(label_prefix)
        end = line.find('"', start)
        if end != -1:
            return line[start:end]
    return None


def _first_metric(text: str, metric_names: tuple[str, ...]) -> float | None:
    for metric_name in metric_names:
        value = _metric_value(text, metric_name)
        if value is not None:
            return value
    return None


def _metric_total(text: str, metric_name: str) -> float | None:
    total = 0.0
    found = False
    for line in text.splitlines():
        if line.startswith("#") or not line.startswith(metric_name):
            continue
        remainder = line[len(metric_name):]
        if remainder and not remainder.startswith("{") and not remainder.startswith(" "):
            continue
        parts = line.split()
        if not parts:
            continue
        try:
            total += float(parts[-1])
            found = True
        except ValueError:
            continue
    return total if found else None


def _first_counter(text: str, metric_names: tuple[str, ...]) -> float:
    for metric_name in metric_names:
        value = _metric_total(text, metric_name)
        if value is not None:
            return value
    return 0.0


async def fetch_vllm_metrics() -> dict[str, Any]:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=3.0) as client:
        response = await client.get(_metrics_url())
        response.raise_for_status()
        text = response.text

    model_name = (
        _label_value(text, "vllm:num_requests_running", "model_name")
        or _label_value(text, "vllm:num_requests_waiting", "model_name")
        or settings.vllm_model
    )
    gpu_cache_usage = _first_metric(
        text,
        (
            "vllm:kv_cache_usage_perc",
            "vllm:gpu_cache_usage_perc",
            "vllm:gpu_cache_usage_perc_total",
        ),
    )
    gpu_cache_usage = max(0.0, min(gpu_cache_usage or 0.0, 1.0))

    total_vram = 18 * 1024**3
    kv_cache_memory = int(total_vram * gpu_cache_usage)
    running_requests = int(_metric_value(text, "vllm:num_requests_running") or 0)
    waiting_requests = int(_metric_value(text, "vllm:num_requests_waiting") or 0)
    cache_hits = _first_metric(
        text,
        (
            "vllm:prefix_cache_hits_total",
            "vllm:gpu_prefix_cache_hit_total",
        ),
    ) or 0.0
    cache_queries = _first_metric(
        text,
        (
            "vllm:prefix_cache_queries_total",
            "vllm:gpu_prefix_cache_query_total",
        ),
    ) or 0.0
    prompt_tokens = _first_counter(
        text,
        (
            "vllm:prompt_tokens_total",
            "vllm:tokens_prompt_total",
        ),
    )
    generation_tokens = _first_counter(
        text,
        (
            "vllm:generation_tokens_total",
            "vllm:tokens_generated_total",
        ),
    )
    generation_seconds = _histogram_average(text, "vllm:request_time_per_output_token_seconds")
    latency_seconds = _histogram_average(text, "vllm:e2e_request_latency_seconds") or _histogram_average(
        text,
        "vllm:time_to_first_token_seconds",
    )

    return {
        "gpuName": f"vLLM {model_name}",
        "totalVRAM": total_vram,
        "usedVRAM": kv_cache_memory,
        "freeVRAM": max(total_vram - kv_cache_memory, 0),
        "modelMemory": 0,
        "kvCacheMemory": kv_cache_memory,
        "runningRequests": running_requests,
        "waitingRequests": waiting_requests,
        "activeRequests": running_requests + waiting_requests,
        "prefixCacheHitRate": cache_hits / cache_queries if cache_queries > 0 else 0.0,
        "tokensPerSecond": 1 / generation_seconds if generation_seconds > 0 else generation_tokens,
        "promptTokensTotal": int(prompt_tokens),
        "generationTokensTotal": int(generation_tokens),
        "averageLatency": latency_seconds * 1000,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
