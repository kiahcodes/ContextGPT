import asyncio
from textual.app import App, ComposeResult
from textual.widgets import Header, Footer, Static
from textual.containers import Grid
import psutil
import nvitop
import aiohttp
import time
import json
from datetime import datetime
from pathlib import Path

LOG_FILE = Path("metrics.jsonl")


class CPUPanel(Static):
    def on_mount(self):
        self.update_stats()
        self.set_interval(1, self.update_stats)

    def update_stats(self):
        cpu = psutil.cpu_percent(interval=None)
        mem = psutil.virtual_memory()
        self.update(
            f"CPU: {cpu}%\n"
            f"RAM: {mem.percent}% ({mem.used // (1024**3)}/{mem.total // (1024**3)} GiB)"
        )


class GPUPanel(Static):
    def on_mount(self):
        self.update_stats()
        self.set_interval(1, self.update_stats)

    def update_stats(self):
        devices = nvitop.Device.all()
        if devices:
            d = devices[0]
            # Fix: correct method name is gpu_utilization(), not utilization_gpu()
            util = d.gpu_utilization()
            mem_used = d.memory_used() // (1024**2)   # bytes -> MiB
            mem_total = d.memory_total() // (1024**2)
            temp = d.temperature()
            self.update(
                f"Updated: {time.strftime('%H:%M:%S')}\n"
                f"GPU util: {util}%\n"
                f"VRAM: {mem_used}/{mem_total} MiB\n"
                f"Temp: {temp}°C"
            )
        else:
            self.update("No GPU found")


class VLLMPanel(Static):
    async def on_mount(self):
        self.session = aiohttp.ClientSession()
        self.set_interval(2, self.update_stats)

    async def on_unmount(self):
        await self.session.close()

    async def update_stats(self):
        url = "http://localhost:8080/metrics"

        try:
            async with self.session.get(
                url,
                timeout=aiohttp.ClientTimeout(total=2)
            ) as resp:
                text = await resp.text()

            running = self._extract(text, "vllm:num_requests_running")
            waiting = self._extract(text, "vllm:num_requests_waiting")

            # Updated for current vLLM metric names
            kv_usage = self._extract(text, "vllm:kv_cache_usage_perc")

            if kv_usage == "?":
                kv_usage = self._extract(text, "vllm:gpu_cache_usage_perc")

            if kv_usage == "?":
                kv_usage = self._extract(
                    text,
                    "vllm:gpu_cache_usage_perc_total"
                )

            # Histogram averages
            ttft_avg = self._avg(
                text,
                "vllm:time_to_first_token_seconds"
            )

            tpot_avg = self._avg(
                text,
                "vllm:request_time_per_output_token_seconds"
            )
            
            hits = self._extract(
                text,
                "vllm:prefix_cache_hits_total"
            )

            queries = self._extract(
                text,
                "vllm:prefix_cache_queries_total"
            )

            try:
                hit_rate = (
                    float(hits) / float(queries) * 100
                    if float(queries) > 0
                    else 0
                )
                hit_rate_str = f"{hit_rate:.1f}"
            except Exception:
                hit_rate_str = "?"
    
            record = {
                "timestamp": datetime.now().isoformat(),
                "running": running,
                "waiting": waiting,
                "kv_cache": kv_usage,
                "prefix_hit_rate": hit_rate_str,
                "ttft": ttft_avg,
                "tpot": tpot_avg,
            }

            with open(LOG_FILE, "a") as f:
                f.write(json.dumps(record) + "\n")
    
            self.update(
                f"Running: {running}  Waiting: {waiting}\n"
                f"KV cache: {kv_usage}%\n"
                f"Prefix hit rate: {hit_rate_str}%\n"
                f"TTFT avg: {ttft_avg}s\n"
                f"TPOT avg: {tpot_avg}s"
            )

        except asyncio.TimeoutError:
            self.update("vLLM metrics: timeout")

        except Exception as e:
            self.update(
                f"vLLM metrics unreachable\n"
                f"{type(e).__name__}"
            )

    def _extract(self, text: str, metric_name: str) -> str:
        """Extract a scalar/gauge metric value from Prometheus text format."""
        for line in text.splitlines():
            if line.startswith(metric_name) and not line.startswith("#"):
                remainder = line[len(metric_name):]

                if (
                    remainder == ""
                    or remainder.startswith("{")
                    or remainder.startswith(" ")
                ):
                    parts = line.split()
                    return parts[-1] if parts else "?"

        return "?"

    def _avg(self, text: str, base_name: str) -> str:
        """Compute mean from histogram _sum / _count."""
        s = self._extract(text, base_name + "_sum")
        c = self._extract(text, base_name + "_count")

        try:
            count = float(c)

            if count == 0:
                return "0.000"

            return f"{float(s) / count:.3f}"

        except (ValueError, TypeError):
            return "?"


class MonitorApp(App):
    CSS = """
    Grid {
        grid-size: 3 1;
        height: 1fr;
    }
    Static {
        border: solid green;
        padding: 1 2;
        height: 100%;
    }
    """

    def compose(self) -> ComposeResult:
        yield Header()
        with Grid():
            yield CPUPanel()
            yield GPUPanel()
            yield VLLMPanel()
        yield Footer()


if __name__ == "__main__":
    app = MonitorApp()
    app.run()