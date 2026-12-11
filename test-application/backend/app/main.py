import time
from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from prometheus_fastapi_instrumentator import Instrumentator

from app.config import settings
from app.logging_config import setup_logging
from app.database import engine, Base, SessionLocal
from app.seed import seed_products
from app.routes import products, orders, health, chaos

# Initialize single-line structured JSON logger
logger = setup_logging(service_name=settings.SERVICE_NAME)

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan: database initialization and product seeding."""
    logger.info(
        f"Starting {settings.SERVICE_NAME} in {settings.ENVIRONMENT} mode...",
        extra={"endpoint": "lifecycle", "file": "main.py", "line": 23}
    )
    # Ensure database schema is created
    try:
        Base.metadata.create_all(bind=engine)
        logger.info(
            "Database schema verified/created successfully.",
            extra={"endpoint": "lifecycle", "file": "main.py", "line": 29}
        )
        # Seed initial catalog if empty
        db = SessionLocal()
        try:
            seed_products(db)
        finally:
            db.close()
    except Exception as e:
        logger.error(
            f"Database initialization warning (will retry on next request): {str(e)}",
            exc_info=True,
            extra={"endpoint": "lifecycle", "file": "main.py", "line": 40}
        )

    yield

    logger.info(
        f"Shutting down {settings.SERVICE_NAME}...",
        extra={"endpoint": "lifecycle", "file": "main.py", "line": 46}
    )

app = FastAPI(
    title="CloudScale E-Commerce API",
    description="High-performance e-commerce backend with Prometheus metrics, JSON logging, and Chaos Engineering.",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS configuration
origins = [origin.strip() for origin in settings.CORS_ORIGINS.split(",") if origin.strip()]
if not origins:
    origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins if "*" not in origins else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Prometheus FastAPI Instrumentator
instrumentator = Instrumentator(
    should_group_status_codes=False,
    should_ignore_untemplated=True,
    should_respect_env_var=False,
    should_instrument_requests_inprogress=True,
    excluded_handlers=["/metrics"],
    env_var_name="ENABLE_METRICS",
    inprogress_name="http_requests_inprogress",
    inprogress_labels=True,
)
instrumentator.instrument(app).expose(app, endpoint="/metrics")

# Structured HTTP Request Logging Middleware
@app.middleware("http")
async def log_requests_middleware(request: Request, call_next):
    start_time = time.perf_counter()
    path = request.url.path
    method = request.method
    client_ip = request.client.host if request.client else "unknown"

    try:
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start_time) * 1000, 2)

        # Do not flood logs with Prometheus scraping requests
        if path != "/metrics":
            log_level = logging.INFO if response.status_code < 400 else (
                logging.WARNING if response.status_code < 500 else logging.ERROR
            )
            logger.log(
                log_level,
                f"HTTP {method} {path} - {response.status_code} ({duration_ms}ms)",
                extra={
                    "endpoint": path,
                    "method": method,
                    "status_code": response.status_code,
                    "duration_ms": duration_ms,
                    "client_ip": client_ip,
                    "file": "main.py",
                    "line": 105
                }
            )
        return response
    except Exception as exc:
        duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
        logger.error(
            f"Unhandled server error handling {method} {path}: {str(exc)}",
            exc_info=True,
            extra={
                "endpoint": path,
                "method": method,
                "duration_ms": duration_ms,
                "client_ip": client_ip,
                "file": "main.py",
                "line": 120
            }
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "detail": "Internal Server Error",
                "error_type": type(exc).__name__,
                "message": str(exc),
            }
        )

# Global unhandled exception handler
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(
        f"Global Exception Handler caught: {str(exc)}",
        exc_info=True,
        extra={
            "endpoint": request.url.path,
            "method": request.method,
            "file": "main.py",
            "line": 141
        }
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "detail": "Internal Server Error",
            "error_type": type(exc).__name__,
            "message": str(exc),
        }
    )

# Register route modules
app.include_router(health.router)
app.include_router(products.router)
app.include_router(orders.router)
app.include_router(chaos.router)

@app.get("/", tags=["Root"])
def root():
    return {
        "service": settings.SERVICE_NAME,
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health",
        "metrics": "/metrics",
    }
