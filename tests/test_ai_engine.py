"""Unit tests for AI Engine backend features.

Covers:
- Strict structured output validation (Pydantic AIDiagnosisResult)
- Log scrubbing and deduplication (IP masking, credential redaction)
- Safe action allowlist and loop protection (cooldown timers)
- Auto-remediation settings API
- Scoped interactive incident Q&A API
"""

import pytest
from fastapi.testclient import TestClient

from monitoring.groq_analyzer import (
    GroqAnalyzer,
    AIDiagnosisResult,
    scrub_logs,
    SAFE_ACTIONS,
    get_cooldown_status,
    record_action_timestamp,
    DEFAULT_COOLDOWN_SECONDS,
)
from dashboard.app import app


client = TestClient(app)


def test_log_scrubbing_and_deduplication():
    """Verify log scrubbing deduplicates repeated lines and masks IPs and secrets."""
    raw_logs = [
        "2026-11-28 12:00:00 [ERROR] Connection failed to 10.0.1.45:5432 with password=SecretPassword123",
        "2026-11-28 12:00:00 [ERROR] Connection failed to 10.0.1.45:5432 with password=SecretPassword123",  # duplicate
        "2026-11-28 12:00:01 [WARN] Auth header Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token",
        "2026-11-28 12:00:02 [ERROR] Groq client key gsk_abcdef123456789012345678 failed",
    ]

    scrubbed = scrub_logs(raw_logs)

    # Check deduplication
    assert len(scrubbed) == 3

    # Check IP masking
    assert "10.0.1.45" not in scrubbed[0]
    assert "192.168.***.***" in scrubbed[0]

    # Check secret masking
    assert "SecretPassword123" not in scrubbed[0]
    assert "***MASKED***" in scrubbed[0]

    # Check Bearer token masking
    assert "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9" not in scrubbed[1]
    assert "Bearer ***TOKEN_MASKED***" in scrubbed[1]

    # Check Groq key masking
    assert "gsk_abcdef123456789012345678" not in scrubbed[2]
    assert "***GROQ_KEY_MASKED***" in scrubbed[2]


def test_pydantic_structured_output():
    """Verify AIDiagnosisResult schema enforces required fields and types."""
    analyzer = GroqAnalyzer(api_key="")
    res = analyzer.analyze_incident(
        error_message="psycopg2.OperationalError: could not connect to server",
        sanitized_trace="database.py:25",
        code_snippet="conn = psycopg2.connect(DATABASE_URL)",
        potential_location="database.py:25",
        container_name="user-service"
    )

    # Validate through Pydantic
    diagnosis = AIDiagnosisResult(**res)
    assert diagnosis.confidence >= 50.0
    assert diagnosis.recommended_action in SAFE_ACTIONS
    assert len(diagnosis.probable_root_cause) > 10
    assert len(diagnosis.suggested_solution) > 10
    assert "user-service" in diagnosis.probable_root_cause or "PostgreSQL" in diagnosis.probable_root_cause


def test_safe_action_allowlist_and_cooldown():
    """Verify safe action allowlist mapping and cooldown loop protection."""
    container = "test-worker-service"

    # Initially not in cooldown
    status_initial = get_cooldown_status(container, cooldown_seconds=60)
    assert status_initial["in_cooldown"] is False

    # Record action
    record_action_timestamp(container, "restart_service")

    # Now in cooldown
    status_after = get_cooldown_status(container, cooldown_seconds=60)
    assert status_after["in_cooldown"] is True
    assert status_after["remaining_seconds"] > 0
    assert status_after["last_action"] == "restart_service"


def test_auto_remediation_settings_endpoints():
    """Verify GET and POST /api/settings/auto-remediation."""
    # Test GET
    res_get = client.get("/api/settings/auto-remediation")
    assert res_get.status_code == 200
    data = res_get.json()
    assert "auto_fix_enabled" in data
    assert "min_confidence_threshold" in data
    assert "cooldown_seconds" in data
    assert "cooldowns" in data

    # Test POST
    payload = {
        "auto_fix_enabled": True,
        "min_confidence_threshold": 85.0,
        "cooldown_seconds": 240
    }
    res_post = client.post("/api/settings/auto-remediation", json=payload)
    assert res_post.status_code == 200
    updated = res_post.json()
    assert updated["auto_fix_enabled"] is True
    assert updated["min_confidence_threshold"] == 85.0
    assert updated["cooldown_seconds"] == 240


def test_incident_chat_endpoint():
    """Verify POST /api/incidents/{incident_id}/chat returns contextual answers."""
    # Test line in stack trace query
    res = client.post("/api/incidents/inc-test-1/chat", json={
        "question": "Which line in the stack trace caused this failure?"
    })
    assert res.status_code == 200
    ans = res.json()
    assert "answer" in ans
    assert "line" in ans["answer"].lower() or "database.py" in ans["answer"]

    # Test permanent fix query
    res_fix = client.post("/api/incidents/inc-test-1/chat", json={
        "question": "How do I fix this in code permanently?"
    })
    assert res_fix.status_code == 200
    ans_fix = res_fix.json()
    assert "connection" in ans_fix["answer"].lower() or "pool" in ans_fix["answer"].lower()


def test_ec2_configuration_and_probe_endpoints(tmp_path, monkeypatch):
    """Verify GET/POST /api/ec2/config, /api/ec2/test, and /api/ec2/disconnect (EC2-only)."""
    import dashboard.app as dash_app
    from monitoring.ec2_connector import EC2Connector

    test_connector = EC2Connector(config_path=str(tmp_path / "ec2_config.json"))
    monkeypatch.setattr(dash_app, "ec2_connector", test_connector)

    # Initial state should be local mode with EC2-only fields (no ECR/S3/IAM)
    res_get = client.get("/api/ec2/config")
    assert res_get.status_code == 200
    data = res_get.json()
    assert "ec2_host" in data
    assert "ssh_user" in data
    assert "ssh_key_path" in data
    assert "app_port" in data
    assert "account_id" not in data
    assert "ecr_registry_url" not in data
    assert "s3_backup_bucket" not in data

    # Update EC2 config
    payload = {
        "enabled": True,
        "ec2_host": "54.210.100.24",
        "ssh_user": "ubuntu",
        "ssh_port": 22,
        "ssh_key_path": "",
        "app_name": "Orders API",
        "app_port": 8000,
        "app_health_path": "/healthz",
        "app_metrics_path": "/metrics",
        "remote_log_path": "/var/log/orders.log",
        "docker_container": "",
        "probe_via_ssh": True,
    }
    res_post = client.post("/api/ec2/config", json=payload)
    assert res_post.status_code == 200
    updated = res_post.json()
    assert updated["ec2_host"] == "54.210.100.24"
    assert updated["app_name"] == "Orders API"
    assert updated["app_port"] == 8000
    assert updated["active"] is True

    # Test real failure reporting when key path does not exist
    res_bad = client.post(
        "/api/ec2/test",
        json={**payload, "ssh_key_path": str(tmp_path / "missing.pem")},
    )
    assert res_bad.status_code == 200
    assert res_bad.json()["status"] == "ERROR"
    assert "not found" in res_bad.json()["error"].lower()

    # Disconnect reverts to local mode
    res_disc = client.post("/api/ec2/disconnect")
    assert res_disc.status_code == 200
    assert res_disc.json()["active"] is False
