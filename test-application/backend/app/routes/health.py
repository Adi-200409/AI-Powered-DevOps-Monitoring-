from datetime import datetime, timezone
import logging
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.database import get_db
from app.schemas import HealthResponse
from app.config import settings
from app.chaos import chaos_engine

router = APIRouter(tags=["Health"])
logger = logging.getLogger("ecommerce-backend")

@router.get("/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)):
    """
    Active health check endpoint.
    Performs live query against PostgreSQL database.
    Returns 200 OK when fully operational, or 503 Service Unavailable when DB is down.
    """
    iso_now = datetime.now(timezone.utc).isoformat()

    # Check if simulated chaos DB failure is active
    if chaos_engine.db_failure_active:
        logger.error(
            "Health check failed: PostgreSQL database is unreachable (simulated DB failure active)",
            extra={"endpoint": "/health", "file": "health.py", "line": 26}
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": "UNHEALTHY",
                "timestamp": iso_now,
                "service": settings.SERVICE_NAME,
                "database": "UNREACHABLE",
                "error": "psycopg2.OperationalError: connection to server at 'ecommerce-db' (5432) failed",
            }
        )

    try:
        # Actively execute simple query against DB
        result = db.execute(text("SELECT 1")).scalar()
        if result == 1:
            return {
                "status": "HEALTHY",
                "timestamp": iso_now,
                "service": settings.SERVICE_NAME,
                "database": "CONNECTED",
                "details": {
                    "environment": settings.ENVIRONMENT,
                    "pool_status": "OK",
                    "chaos_state": chaos_engine.get_status()
                }
            }
        else:
            raise Exception("Database query did not return expected result")

    except Exception as e:
        logger.error(
            f"Health check failed: Database ping exception: {str(e)}",
            exc_info=True,
            extra={"endpoint": "/health", "file": "health.py", "line": 59}
        )
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "status": "UNHEALTHY",
                "timestamp": iso_now,
                "service": settings.SERVICE_NAME,
                "database": "DISCONNECTED",
                "error": str(e),
            }
        )
