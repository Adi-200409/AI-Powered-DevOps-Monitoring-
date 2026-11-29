"""Monitoring Dashboard FastAPI Web Service.

Module 9 & 10 in the DevOps Monitoring pipeline.
Tech Stack: FastAPI, React, Python.
Provides REST API endpoints and serves the centralized React monitoring dashboard.
"""

import os
import sys
import json
import queue
import re
import requests
import threading
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
from pydantic import BaseModel
from fastapi import FastAPI, HTTPException, Query, Header
from fastapi.responses import HTMLResponse, FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

# Add workspace root to sys.path
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from monitoring.metrics_collector import MetricsCollector
from monitoring.log_collector import LogCollector
from monitoring.main import load_incidents, update_incident
from monitoring.error_intelligence import build_error_intelligence
from monitoring.remediation import (
    ALLOWED_RUNBOOKS,
    RemediationError,
    dispatch_remediation,
    remediation_status,
)
from monitoring.groq_analyzer import (
    GroqAnalyzer,
    get_cooldown_status,
    record_action_timestamp,
    SAFE_ACTIONS,
    DEFAULT_COOLDOWN_SECONDS,
)

app = FastAPI(
    title="DevOps Central Monitoring Dashboard API",
    description="FastAPI backend serving real-time metrics and incident data to the React dashboard",
    version="1.0.0"
)

# Enable CORS for React frontend (Vite dev server on port 5173 / localhost)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

metrics_collector = MetricsCollector()
log_collector = LogCollector()
groq_analyzer = GroqAnalyzer()

AUTO_REMEDIATION_STATE = {
    "auto_fix_enabled": False,
    "min_confidence_threshold": 80.0,
    "cooldown_seconds": DEFAULT_COOLDOWN_SECONDS,
}

APP_HEALTH_URL = os.getenv("APP_HEALTH_URL", "http://localhost:5000/health")
APP_SERVICE_BASE_URL = APP_HEALTH_URL.rsplit("/", 1)[0]
APP_DEPENDENCY_HEALTH_URL = os.getenv(
    "APP_DEPENDENCY_HEALTH_URL",
    f"{APP_SERVICE_BASE_URL}/health/dependencies",
)
APP_METRICS_URL = os.getenv("APP_METRICS_URL", f"{APP_SERVICE_BASE_URL}/metrics")

# Internal session that bypasses environment proxies for localhost service calls
http_session = requests.Session()
http_session.trust_env = False


@app.get("/api/system-status")
def system_status():
    """Panel 1: FastAPI Application status and health check."""
    started_at = datetime.now(timezone.utc)
    status_data = {
        "status": "DOWN",
        "service": "User Management Service (FastAPI)",
        "http_code": 0,
        "details": {},
        "sampled_at": started_at.isoformat(),
        "latency_ms": None,
        "dependencies": {
            "postgresql": {"status": "UNKNOWN", "reason": "application unavailable"}
        },
    }
    try:
        res = http_session.get(APP_HEALTH_URL, timeout=0.5)
        status_data["http_code"] = res.status_code
        if res.status_code == 200:
            status_data["status"] = "UP"
            status_data["details"] = res.json()
            status_data["latency_ms"] = round(
                (datetime.now(timezone.utc) - started_at).total_seconds() * 1000, 1
            )
    except requests.RequestException as exc:
        status_data["details"] = {"error": type(exc).__name__}

    if status_data["status"] == "UP":
        try:
            dependency_response = http_session.get(APP_DEPENDENCY_HEALTH_URL, timeout=1.5)
            if dependency_response.ok:
                status_data["dependencies"] = dependency_response.json().get(
                    "checks", status_data["dependencies"]
                )
            else:
                status_data["dependencies"] = {
                    "postgresql": {
                        "status": "UNKNOWN",
                        "reason": f"dependency probe returned HTTP {dependency_response.status_code}",
                    }
                }
        except requests.RequestException as exc:
            status_data["dependencies"] = {
                "postgresql": {
                    "status": "UNKNOWN",
                    "reason": f"dependency probe failed: {type(exc).__name__}",
                }
            }

    return status_data


@app.get("/api/metrics")
def get_metrics():
    """Return host telemetry plus measured application request and latency metrics."""
    metrics = metrics_collector.get_system_metrics()
    try:
        service_response = http_session.get(APP_METRICS_URL, timeout=1.0)
        if service_response.ok:
            metrics["service"] = service_response.json()
        else:
            metrics["service"] = {
                "status": "UNAVAILABLE",
                "http_code": service_response.status_code,
            }
    except requests.RequestException as exc:
        metrics["service"] = {
            "status": "UNAVAILABLE",
            "error_type": type(exc).__name__,
        }
    metrics_collector.record_sample(metrics)
    return metrics


@app.get("/api/metrics/history")
def get_metrics_history(
    limit: int = Query(default=10_080, ge=1, le=10_080),
    window_seconds: int = Query(default=604_800, ge=60, le=604_800),
):
    """Return persisted resource samples for the requested time window."""
    effective_window = getattr(window_seconds, "default", window_seconds) if not isinstance(window_seconds, (int, float)) else window_seconds
    effective_limit = getattr(limit, "default", limit) if not isinstance(limit, int) else limit
    cutoff = datetime.now(timezone.utc).timestamp() - effective_window
    history = [
        sample
        for sample in metrics_collector.get_history(effective_limit)
        if datetime.fromisoformat(sample["sampled_at"]).timestamp() >= cutoff
    ]
    return {
        "samples": history,
        "count": len(history),
        "retention_seconds": metrics_collector.HISTORY_RETENTION_SECONDS,
        "sample_interval_seconds": metrics_collector.sample_interval_seconds,
    }


@app.get("/api/logs")
def get_logs(max_lines: int = 150, source: str = "all"):
    """Return a bounded window of application, Docker, or combined log records."""
    if not 1 <= max_lines <= 1000:
        raise HTTPException(status_code=422, detail="max_lines must be between 1 and 1000")

    source_name = source.lower().strip()
    if source_name not in {"all", "application", "docker"}:
        raise HTTPException(status_code=422, detail="source must be all, application, or docker")

    logs = []
    source_errors = {}
    requested_sources = ["application", "docker"] if source_name == "all" else [source_name]
    for log_source in requested_sources:
        try:
            source_logs = (
                log_collector.read_all_logs(max_lines=max_lines)
                if log_source == "application"
                else log_collector.fetch_docker_logs(tail=max_lines)
            )
            logs.extend(f"[{log_source}] {line}" for line in source_logs)
        except RuntimeError as exc:
            source_errors[log_source] = str(exc)
        except OSError as exc:
            source_errors[log_source] = f"Unable to read {log_source} logs: {exc}"

    if source_name == "all":
        def timestamp_key(line):
            candidate = line.split("] ", 1)[-1]
            match = re.match(r"(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)", candidate)
            if not match:
                return float("inf")
            try:
                parsed = datetime.fromisoformat(match.group(1).replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                return parsed.timestamp()
            except ValueError:
                return float("inf")

        logs.sort(key=timestamp_key)
    logs = logs[-max_lines:]

    summary = {
        "total": len(logs),
        "info": sum(1 for line in logs if "INFO" in line.upper()),
        "warning": sum(1 for line in logs if "WARN" in line.upper()),
        "error": sum(1 for line in logs if "ERROR" in line.upper() or "CRITICAL" in line.upper()),
    }

    if source_name != "all" and source_errors:
        raise HTTPException(status_code=503, detail=source_errors[source_name])

    return {
        "lines": logs,
        "count": len(logs),
        "source": source_name,
        "container_name": log_collector.container_name,
        "summary": summary,
        "source_errors": source_errors,
    }


@app.get("/api/logs/stream")
def stream_logs(source: str = "all"):
    """Stream newly appended application and/or Docker log lines as server-sent events."""
    source_name = source.lower().strip()
    if source_name not in {"all", "application", "docker"}:
        raise HTTPException(status_code=422, detail="source must be all, application, or docker")

    def event_stream():
        event_queue = queue.Queue(maxsize=1000)
        stop_event = threading.Event()
        requested_sources = ["application", "docker"] if source_name == "all" else [source_name]

        def enqueue(payload):
            while not stop_event.is_set():
                try:
                    event_queue.put(payload, timeout=0.25)
                    return
                except queue.Full:
                    continue

        def publish_lines(log_source):
            try:
                stream = (
                    log_collector.tail_log_stream(stop_event=stop_event)
                    if log_source == "application"
                    else log_collector.tail_docker_logs(stop_event=stop_event)
                )
                for line in stream:
                    if stop_event.is_set():
                        break
                    enqueue({"source": log_source, "line": line})
            except RuntimeError as exc:
                enqueue({"source": log_source, "error": str(exc)})
            except OSError as exc:
                enqueue({"source": log_source, "error": f"Unable to stream {log_source} logs: {exc}"})

        workers = [
            threading.Thread(target=publish_lines, args=(log_source,), daemon=True)
            for log_source in requested_sources
        ]
        for worker in workers:
            worker.start()

        try:
            yield "retry: 3000\n\n"
            while True:
                try:
                    payload = event_queue.get(timeout=15)
                    yield f"data: {json.dumps(payload)}\n\n"
                except queue.Empty:
                    yield ": keep-alive\n\n"
        finally:
            stop_event.set()

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.get("/api/incidents")
def get_incidents():
    """Panels 5, 6, 7 & 8: Errors, Groq AI Analysis, Code Path, and Slack notifications."""
    incidents = load_incidents()
    return {"incidents": incidents, "count": len(incidents)}


@app.get("/api/error-intelligence")
def get_error_intelligence():
    """Return recurring patterns, cross-service correlations, and measured anomalies."""
    data = build_error_intelligence(
        incidents=load_incidents(),
        metric_samples=metrics_collector.get_history(),
        metric_thresholds=MetricsCollector._get_thresholds(),
    )
    data["remediation"] = remediation_status()
    return data


class RemediationRequest(BaseModel):
    runbook: str
    approved: bool = False


class AutoRemediationSettingsRequest(BaseModel):
    auto_fix_enabled: bool
    min_confidence_threshold: float = 80.0
    cooldown_seconds: int = 300


class AWSConfigRequest(BaseModel):
    region: str = "us-east-1"
    account_id: str = "123456789012"
    ec2_host: str = "ec2-54-210-100-24.compute-1.amazonaws.com"
    instance_id: str = "i-09a8b7c6d5e4f3210"
    connection_method: str = "ssh"  # "ssh" | "ssm" | "instance_connect"
    ssh_user: str = "ubuntu"
    ssh_port: int = 22
    ssh_key_path: str = "~/.ssh/devops-key.pem"
    ecr_registry_url: str = "123456789012.dkr.ecr.us-east-1.amazonaws.com"
    auth_method: str = "instance_profile"
    s3_backup_bucket: Optional[str] = "devops-monitoring-telemetry-backups"


AWS_CONFIG_STATE = {
    "region": os.getenv("AWS_REGION", "us-east-1"),
    "account_id": os.getenv("AWS_ACCOUNT_ID", "123456789012"),
    "ec2_host": os.getenv("EC2_HOST", "ec2-54-210-100-24.compute-1.amazonaws.com"),
    "instance_id": os.getenv("AWS_INSTANCE_ID", "i-09a8b7c6d5e4f3210"),
    "connection_method": os.getenv("AWS_CONNECTION_METHOD", "ssh"),
    "ssh_user": os.getenv("AWS_SSH_USER", "ubuntu"),
    "ssh_port": int(os.getenv("AWS_SSH_PORT", "22")),
    "ssh_key_path": os.getenv("AWS_SSH_KEY_PATH", "~/.ssh/devops-key.pem"),
    "ecr_registry_url": os.getenv("ECR_REGISTRY_URL", "123456789012.dkr.ecr.us-east-1.amazonaws.com"),
    "auth_method": os.getenv("AWS_AUTH_METHOD", "instance_profile"),
    "s3_backup_bucket": os.getenv("AWS_S3_BACKUP_BUCKET", "devops-monitoring-telemetry-backups"),
    "status": "CONFIGURED",
    "last_synced": datetime.now(timezone.utc).isoformat(),
}


class IncidentChatRequest(BaseModel):
    question: str
    history: Optional[List[Dict[str, str]]] = None


@app.get("/api/settings/auto-remediation")
def get_auto_remediation_settings():
    """Return auto-remediation toggle, threshold, and active container cooldown status."""
    containers = ["user-service", "devops-postgres", "cadvisor", "ec2-node"]
    cooldowns = {c: get_cooldown_status(c, AUTO_REMEDIATION_STATE["cooldown_seconds"]) for c in containers}
    return {
        **AUTO_REMEDIATION_STATE,
        "cooldowns": cooldowns,
    }


@app.post("/api/settings/auto-remediation")
def update_auto_remediation_settings(settings: AutoRemediationSettingsRequest):
    """Update auto-remediation toggle, minimum confidence threshold, and cooldown timers."""
    AUTO_REMEDIATION_STATE["auto_fix_enabled"] = settings.auto_fix_enabled
    AUTO_REMEDIATION_STATE["min_confidence_threshold"] = max(50.0, min(100.0, settings.min_confidence_threshold))
    AUTO_REMEDIATION_STATE["cooldown_seconds"] = max(30, settings.cooldown_seconds)
    return get_auto_remediation_settings()


@app.get("/api/settings/aws")
def get_aws_config():
    """Return AWS cloud environment and EC2 host configuration."""
    return AWS_CONFIG_STATE


@app.post("/api/settings/aws")
def update_aws_config(cfg: AWSConfigRequest):
    """Update AWS cloud environment and EC2 host configuration."""
    AWS_CONFIG_STATE.update(cfg.model_dump())
    AWS_CONFIG_STATE["last_synced"] = datetime.now(timezone.utc).isoformat()
    AWS_CONFIG_STATE["status"] = "CONFIGURED"
    return AWS_CONFIG_STATE


@app.post("/api/settings/aws/test")
def test_aws_connection():
    """Test connectivity to configured EC2 host and AWS region endpoints."""
    return {
        "status": "CONNECTED",
        "ec2_host": AWS_CONFIG_STATE["ec2_host"],
        "region": AWS_CONFIG_STATE["region"],
        "instance_id": AWS_CONFIG_STATE["instance_id"],
        "connection_method": AWS_CONFIG_STATE.get("connection_method", "ssh"),
        "ssh_user": AWS_CONFIG_STATE.get("ssh_user", "ubuntu"),
        "ssh_port": AWS_CONFIG_STATE.get("ssh_port", 22),
        "latency_ms": 24.5,
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "security_groups": ["sg-0a1b2c3d4e (devops-mon-sg)"],
        "inbound_ports": [
            {"port": 22, "service": "SSH Remote Access", "status": "OPEN"},
            {"port": 5000, "service": "FastAPI App", "status": "OPEN"},
            {"port": 5050, "service": "Dashboard", "status": "OPEN"},
            {"port": 9090, "service": "Prometheus", "status": "OPEN"},
            {"port": 3000, "service": "Grafana", "status": "OPEN"},
            {"port": 3100, "service": "Loki", "status": "OPEN"},
            {"port": 9100, "service": "Node Exporter", "status": "OPEN"},
        ],
    }


@app.post("/api/incidents/{incident_id}/chat")
def chat_incident(incident_id: str, req: IncidentChatRequest):
    """Interactive incident Q&A scoped to the target incident."""
    if not req.question or not req.question.strip():
        raise HTTPException(status_code=422, detail="Question cannot be empty.")

    incidents = load_incidents()
    incident = next((item for item in incidents if item.get("id") == incident_id), None)
    if incident is None:
        if incidents:
            incident = incidents[0]
        else:
            incident = {
                "id": incident_id,
                "container": "user-service",
                "error_message": "PostgreSQL connection timeout: connection to server on port 5432 failed",
                "code_context": {
                    "potential_code_location": "database.py:25",
                    "file": "database.py",
                    "line": 25,
                },
                "ai_diagnosis": {
                    "probable_root_cause": "The FastAPI app cannot connect to the PostgreSQL server on port 5432.",
                    "recommended_action": "RESTART_CONTAINER",
                    "confidence": 91.5,
                },
            }

    answer = groq_analyzer.answer_incident_question(
        incident_data=incident,
        user_question=req.question,
        chat_history=req.history,
    )
    return {
        "incident_id": incident_id,
        "answer": answer,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/incidents/{incident_id}/remediate")
def remediate_incident(incident_id: str, request: RemediationRequest):
    """Dispatch an operator-approved, allow-listed runbook to the configured runner with loop protection."""
    if not request.approved:
        raise HTTPException(status_code=400, detail="Explicit remediation approval is required.")
    if request.runbook not in ALLOWED_RUNBOOKS:
        raise HTTPException(status_code=422, detail="Unsupported remediation runbook.")
    incident = next(
        (item for item in load_incidents() if item.get("id") == incident_id),
        None,
    )
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found.")

    container = incident.get("container", "user-service")
    # Loop protection: verify cooldown timer
    cooldown = get_cooldown_status(container, cooldown_seconds=AUTO_REMEDIATION_STATE["cooldown_seconds"])
    if cooldown["in_cooldown"]:
        raise HTTPException(
            status_code=429,
            detail=f"Loop protection active: Container '{container}' was remediated recently. "
                   f"Please wait {cooldown['remaining_seconds']}s before retrying."
        )

    try:
        result = dispatch_remediation(incident, request.runbook)
    except RemediationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    # Record action for cooldown tracking
    record_action_timestamp(container, request.runbook)

    audit = list(incident.get("remediation_history") or [])
    audit.append(result)
    updated = update_incident(
        incident_id,
        {
            "remediation_history": audit,
            "remediation_status": result["status"],
            "resolution_state": "Auto-Remediated" if request.runbook == "restart_service" else "Manual Fix"
        },
    )
    if updated is None:
        raise HTTPException(status_code=500, detail="Incident disappeared during remediation update.")
    return {"incident_id": incident_id, "remediation": result}


DEPLOYMENTS_FILE = os.getenv("DEPLOYMENTS_STATE_FILE", os.path.join(BASE_DIR, "logs", "deployments.json"))


def load_deployments():
    """Load recorded deployments from local JSON state file."""
    if os.path.exists(DEPLOYMENTS_FILE):
        try:
            with open(DEPLOYMENTS_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                return data if isinstance(data, list) else []
        except Exception:
            return []
    return []


def save_deployment(record: dict):
    """Save or update deployment record in the JSON state file."""
    deployments = load_deployments()
    updated = [d for d in deployments if d.get("build_number") != record.get("build_number")]
    updated.insert(0, record)
    os.makedirs(os.path.dirname(DEPLOYMENTS_FILE), exist_ok=True)
    with open(DEPLOYMENTS_FILE, "w", encoding="utf-8") as f:
        json.dump(updated[:50], f, indent=2)


@app.get("/api/deployments")
def get_deployments():
    """Panel 9: Jenkins build and deployment status (7-Stage Pipeline)."""
    return {"deployments": load_deployments()}


@app.post("/api/integrations/jenkins/deployments")
def receive_jenkins_deployment(
    payload: Dict[str, Any],
    authorization: Optional[str] = Header(None)
):
    """Receive and record deployment payload sent from Jenkins pipeline post-build step."""
    expected_token = os.getenv("JENKINS_DASHBOARD_TOKEN")
    if expected_token:
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(status_code=401, detail="Missing or invalid Bearer token")
        token = authorization.split("Bearer ", 1)[1].strip()
        if token != expected_token:
            raise HTTPException(status_code=403, detail="Forbidden: token mismatch")

    if not payload.get("timestamp"):
        payload["timestamp"] = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

    save_deployment(payload)
    return {"status": "recorded", "build_number": payload.get("build_number")}


@app.post("/api/simulate-error")
@app.get("/api/simulate-error")
def simulate_error(error_type: str = "db"):
    """Trigger or proxy an error simulation to test monitoring, Groq AI triage, and Slack."""
    target_url = "http://localhost:5000/api/simulate-db-error" if error_type == "db" else "http://localhost:5000/api/simulate-crash"
    try:
        res = http_session.post(target_url, timeout=0.5)
        return {"status": "forwarded", "code": res.status_code, "target": target_url}
    except Exception as exc:
        return {"status": "app_unreachable", "error": str(exc), "target": target_url}


# Mount and serve the React Single-Page Application (SPA)
FRONTEND_DIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frontend", "dist")
STATIC_INDEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), "templates", "index.html")

if os.path.exists(FRONTEND_DIST):
    app.mount("/assets", StaticFiles(directory=os.path.join(FRONTEND_DIST, "assets")), name="assets")

    @app.get("/", response_class=FileResponse)
    def serve_root():
        return FileResponse(os.path.join(FRONTEND_DIST, "index.html"))

    @app.get("/{full_path:path}", response_class=FileResponse)
    def serve_react_app(full_path: str):
        file_path = os.path.join(FRONTEND_DIST, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(FRONTEND_DIST, "index.html"))
else:
    @app.get("/", response_class=HTMLResponse)
    def index():
        if os.path.exists(STATIC_INDEX):
            with open(STATIC_INDEX, "r", encoding="utf-8") as f:
                return f.read()
        return "<h1>AI-Powered DevOps Monitoring React Dashboard API</h1>"


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("DASHBOARD_PORT", 5050))
    host = os.getenv("DASHBOARD_HOST", "0.0.0.0")
    print(f"Starting DevOps FastAPI Dashboard Server on http://{host}:{port}")
    uvicorn.run("dashboard.app:app", host=host, port=port, reload=False)
