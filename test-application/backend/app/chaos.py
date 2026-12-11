import gc
import logging
import math
import threading
import time
from typing import List

logger = logging.getLogger("ecommerce-backend")

class ChaosEngine:
    """
    Manages active chaos experiments and simulated production faults.
    Allows testing alerts, metrics thresholds, Promtail/Loki log ingestion,
    and automated AI Root Cause Analysis (RCA).
    """
    def __init__(self):
        self.db_failure_active: bool = False
        self.latency_ms: int = 0
        self.memory_buffer: List[bytearray] = []
        self._cpu_stop_event = threading.Event()
        self._cpu_threads: List[threading.Thread] = []

    def inject_db_failure(self):
        """Enable persistent simulated database connection failure."""
        self.db_failure_active = True
        error_msg = (
            'psycopg2.OperationalError: could not connect to server: Connection refused\n'
            '\tIs the server running on host "ecommerce-db" (172.20.0.2) and accepting\n'
            '\tTCP/IP connections on port 5432?'
        )
        try:
            # Raise and catch internally to construct an authentic Python traceback
            import psycopg2
            raise psycopg2.OperationalError(
                'could not connect to server: Connection refused\n'
                '\tIs the server running on host "ecommerce-db" (172.20.0.2) and accepting\n'
                '\tTCP/IP connections on port 5432?'
            )
        except Exception:
            logger.error(
                "CRITICAL Database outage: Failed to establish connection to PostgreSQL primary instance.",
                exc_info=True,
                extra={"endpoint": "/api/chaos/db-failure", "file": "chaos.py", "line": 39}
            )

    def trigger_http_500(self):
        """Simulate an unhandled critical business logic exception."""
        class OrderProcessingPipelineException(RuntimeError):
            pass

        try:
            # Simulate a realistic multi-stage calculation failure
            total = 150.0
            discount = 1.0 - 1.0  # 0.0
            fee_factor = total / discount  # Division by zero
        except Exception as exc:
            logger.error(
                "Unhandled runtime exception in OrderProcessingPipeline: dynamic discount computation failed",
                exc_info=True,
                extra={"endpoint": "/api/chaos/http-500", "file": "chaos.py", "line": 56}
            )
            raise OrderProcessingPipelineException(
                "Fatal internal processing error in OrderProcessingPipeline: zero division during discount computation"
            ) from exc

    def set_latency(self, ms: int):
        """Set artificial delay for API endpoints."""
        self.latency_ms = max(0, ms)
        logger.warning(
            f"Artificial latency configured: {self.latency_ms}ms injected to products and orders endpoints.",
            extra={"endpoint": "/api/chaos/latency", "file": "chaos.py", "line": 67}
        )

    def allocate_memory(self, mb: int) -> float:
        """
        Allocate memory in MB to test container memory thresholds and cAdvisor memory alerts.
        """
        mb = max(1, min(mb, 1024))  # Cap at 1024MB to avoid completely crashing host
        chunk_size = 1024 * 1024  # 1MB
        for _ in range(mb):
            self.memory_buffer.append(bytearray(b"X" * chunk_size))

        current_mb = self.get_allocated_memory_mb()
        logger.warning(
            f"Memory spike injected: allocated {mb}MB (total allocated buffer: {current_mb:.1f}MB).",
            extra={"endpoint": "/api/chaos/memory-spike", "file": "chaos.py", "line": 82}
        )
        return current_mb

    def get_allocated_memory_mb(self) -> float:
        """Return total currently buffered chaos memory in MB."""
        return len(self.memory_buffer) * 1.0

    def spike_cpu(self, seconds: int = 30) -> int:
        """
        Spawn CPU-intensive worker threads across CPU cores to spike container utilization.
        """
        self._stop_cpu_workers()
        self._cpu_stop_event.clear()
        self._cpu_threads = []

        import multiprocessing
        thread_count = max(1, multiprocessing.cpu_count())

        def _cpu_worker(stop_ev: threading.Event, duration: float):
            end_time = time.time() + duration
            while not stop_ev.is_set() and time.time() < end_time:
                # Math calculation loop for 100% core saturation
                for _ in range(100_000):
                    _ = math.sqrt(12345.6789) * math.sin(0.456)
                time.sleep(0.0001)

        for i in range(thread_count):
            t = threading.Thread(
                target=_cpu_worker,
                args=(self._cpu_stop_event, float(seconds)),
                daemon=True,
                name=f"chaos-cpu-worker-{i}"
            )
            t.start()
            self._cpu_threads.append(t)

        logger.warning(
            f"CPU spike triggered across {thread_count} threads for {seconds} seconds.",
            extra={"endpoint": "/api/chaos/cpu-spike", "file": "chaos.py", "line": 122}
        )
        return thread_count

    def _stop_cpu_workers(self):
        """Signal and cleanup running CPU threads."""
        self._cpu_stop_event.set()
        self._cpu_threads.clear()

    def reset(self):
        """Clear all active faults, free memory, reset latencies."""
        self.db_failure_active = False
        self.latency_ms = 0
        self._stop_cpu_workers()

        freed_mb = self.get_allocated_memory_mb()
        self.memory_buffer.clear()
        gc.collect()

        logger.info(
            f"All chaos simulations reset to normal state. Freed {freed_mb:.1f}MB memory buffer.",
            extra={"endpoint": "/api/chaos/reset", "file": "chaos.py", "line": 142}
        )

    def get_status(self) -> dict:
        """Retrieve current chaos engine status."""
        active_cpu = any(t.is_alive() for t in self._cpu_threads) if self._cpu_threads else False
        return {
            "db_failure_active": self.db_failure_active,
            "latency_ms": self.latency_ms,
            "allocated_memory_mb": self.get_allocated_memory_mb(),
            "cpu_spike_active": active_cpu,
            "active_threads": sum(1 for t in self._cpu_threads if t.is_alive()),
        }

chaos_engine = ChaosEngine()
