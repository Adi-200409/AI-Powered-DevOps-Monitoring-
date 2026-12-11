import json
import logging
import sys
from datetime import datetime, timezone
import traceback

class JSONFormatter(logging.Formatter):
    """
    Format logs as single-line JSON strings strictly following:
    timestamp, level, service, endpoint, file, line, message, traceback.
    Optimized for ingestion by Promtail -> Loki and parsing by AI Incident Analyzers.
    """
    def __init__(self, service_name: str = "ecommerce-backend"):
        super().__init__()
        self.service_name = service_name

    def format(self, record: logging.LogRecord) -> str:
        # Generate precise ISO-8601 UTC timestamp
        dt = datetime.fromtimestamp(record.created, tz=timezone.utc)
        iso_timestamp = dt.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

        # Handle exception traceback
        tb_str = None
        if record.exc_info:
            tb_str = "".join(traceback.format_exception(*record.exc_info)).strip()
        elif record.exc_text:
            tb_str = record.exc_text.strip()

        # Extract endpoint context if provided in extra
        endpoint = getattr(record, "endpoint", "-")

        # Build log record
        log_entry = {
            "timestamp": iso_timestamp,
            "level": record.levelname,
            "service": self.service_name,
            "endpoint": endpoint,
            "file": record.filename,
            "line": record.lineno,
            "message": record.getMessage(),
            "traceback": tb_str,
        }

        # Include any additional extra fields passed to logger
        for key, value in record.__dict__.items():
            if key not in {
                "args", "asctime", "created", "exc_info", "exc_text", "filename",
                "funcName", "id", "levelname", "levelno", "lineno", "module",
                "msecs", "message", "msg", "name", "pathname", "process",
                "processName", "relativeCreated", "stack_info", "thread",
                "threadName", "endpoint", "service"
            } and not key.startswith("_"):
                log_entry[key] = value

        return json.dumps(log_entry, default=str)


def setup_logging(service_name: str = "ecommerce-backend", log_level: str = "INFO"):
    """Configure root and application loggers to output JSON to stdout."""
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JSONFormatter(service_name=service_name))

    root_logger = logging.getLogger()
    root_logger.setLevel(getattr(logging, log_level.upper(), logging.INFO))

    # Remove default handlers to prevent duplicate lines
    for h in root_logger.handlers[:]:
        root_logger.removeHandler(h)
    root_logger.addHandler(handler)

    # Configure uvicorn loggers to use the same stream handler
    for uvicorn_logger_name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        u_logger = logging.getLogger(uvicorn_logger_name)
        u_logger.handlers = [handler]
        u_logger.propagate = False

    app_logger = logging.getLogger(service_name)
    app_logger.setLevel(logging.INFO)
    return app_logger
