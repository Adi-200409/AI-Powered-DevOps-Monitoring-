import logging
from fastapi import APIRouter, HTTPException, Query, status
from app.chaos import chaos_engine
from app.schemas import ChaosStatusResponse

router = APIRouter(prefix="/api/chaos", tags=["Chaos Engineering"])
logger = logging.getLogger("ecommerce-backend")

@router.get("/status", response_model=ChaosStatusResponse)
def get_chaos_status():
    """Retrieve current fault injection status."""
    return chaos_engine.get_status()

@router.post("/db-failure")
def force_db_failure():
    """
    Force simulated PostgreSQL connection refused / timeout error (HTTP 503).
    Logs a realistic database stack trace for Promtail/Loki & AI RCA.
    """
    chaos_engine.inject_db_failure()
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=(
            "Simulated Database Connection Failure: psycopg2.OperationalError: "
            "could not connect to server: Connection refused on ecommerce-db:5432"
        )
    )

@router.post("/http-500")
def force_http_500():
    """
    Trigger an unhandled application exception (HTTP 500) with full stack trace.
    """
    chaos_engine.trigger_http_500()

@router.post("/cpu-spike")
def trigger_cpu_spike(
    seconds: int = Query(30, ge=1, le=300, description="Duration in seconds to spike CPU")
):
    """
    Spike container CPU usage across available cores to trigger Prometheus/cAdvisor alerts.
    """
    thread_count = chaos_engine.spike_cpu(seconds=seconds)
    return {
        "status": "CPU_SPIKE_INITIATED",
        "duration_seconds": seconds,
        "threads_spawned": thread_count,
        "message": f"Container CPU saturated across {thread_count} worker threads for {seconds}s."
    }

@router.post("/memory-spike")
def trigger_memory_spike(
    mb: int = Query(200, ge=10, le=1024, description="Megabytes of memory to allocate into RAM")
):
    """
    Allocate memory to test container memory thresholds and OOM behavior in cAdvisor.
    """
    current_allocated = chaos_engine.allocate_memory(mb=mb)
    return {
        "status": "MEMORY_SPIKE_ALLOCATED",
        "allocated_increment_mb": mb,
        "total_chaos_allocated_mb": current_allocated,
        "message": f"Allocated {mb}MB memory buffer. Current total chaos RAM: {current_allocated:.1f}MB."
    }

@router.post("/latency")
def set_artificial_latency(
    ms: int = Query(3000, ge=0, le=30000, description="Latency delay in milliseconds")
):
    """
    Inject artificial latency delay into /api/products and /api/orders endpoints.
    """
    chaos_engine.set_latency(ms=ms)
    return {
        "status": "LATENCY_INJECTED",
        "latency_ms": ms,
        "message": f"Artificial delay of {ms}ms applied to /api/products and /api/orders."
    }

@router.post("/reset")
def reset_all_chaos():
    """
    Clear all active simulated faults, stop CPU spikes, and free allocated memory.
    """
    chaos_engine.reset()
    return {
        "status": "CHAOS_RESET_SUCCESSFUL",
        "current_status": chaos_engine.get_status(),
        "message": "All faults cleared. System returned to normal operating baseline."
    }
