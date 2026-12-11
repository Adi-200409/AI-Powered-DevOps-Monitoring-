"""Unit tests for the EC2-only remote SSH connector."""

import subprocess
from contextlib import contextmanager

import pytest

from monitoring.ec2_connector import EC2Config, EC2Connector
from monitoring.metrics_collector import MetricsCollector


def test_ec2_config_validation_rejects_bad_inputs():
    with pytest.raises(ValueError):
        EC2Config(ec2_host="bad host; rm -rf /").normalized()
    with pytest.raises(ValueError):
        EC2Config(ssh_port=99999).normalized()
    with pytest.raises(ValueError):
        EC2Config(docker_container="bad;name").normalized()

    clean = EC2Config(
        enabled=True,
        ec2_host="54.210.100.24",
        app_health_path="healthz",
        app_metrics_path="metrics",
    ).normalized()
    assert clean.app_health_path == "/healthz"
    assert clean.app_metrics_path == "/metrics"


def test_ec2_test_connection_success_and_app_probe(tmp_path, monkeypatch):
    pem = tmp_path / "test-key.pem"
    pem.write_text("DUMMY_KEY", encoding="utf-8")

    connector = EC2Connector(config_path=str(tmp_path / "ec2.json"))
    cfg = EC2Config(
        enabled=True,
        ec2_host="54.210.100.24",
        ssh_user="ubuntu",
        ssh_port=22,
        ssh_key_path=str(pem),
        app_name="Orders Service",
        app_port=5000,
        app_health_path="/health",
        remote_log_path="/var/log/orders.log",
        probe_via_ssh=True,
    )
    connector.update_config(cfg)

    @contextmanager
    def fake_socket(*args, **kwargs):
        yield object()

    monkeypatch.setattr("monitoring.ec2_connector.socket.create_connection", fake_socket)

    def fake_run_ssh(self, config, remote_command, timeout=8):
        if "HOST=$(hostname)" in remote_command:
            return subprocess.CompletedProcess(
                args=[],
                returncode=0,
                stdout="HOST=ip-10-0-1-42\nOS=Linux 6.5.0 x86_64\nUPTIME=up 2 hours\nLOG_OK\nDOCKER_UNSET\n",
                stderr="",
            )
        return subprocess.CompletedProcess(
            args=[],
            returncode=0,
            stdout='{"status":"healthy","database":"healthy"}\n__HTTP_CODE__:200\n',
            stderr="",
        )

    monkeypatch.setattr(EC2Connector, "_run_ssh", fake_run_ssh)

    res = connector.test_connection()
    assert res["status"] == "CONNECTED"
    assert res["hostname"] == "ip-10-0-1-42"
    assert res["log_probe"]["status"] == "LOG_OK"
    assert res["app_probe"]["status"] == "UP"
    assert res["app_probe"]["http_code"] == 200


def test_ec2_collect_remote_metrics_parses_linux_output(tmp_path, monkeypatch):
    connector = EC2Connector(config_path=str(tmp_path / "ec2.json"))
    connector.update_config(
        EC2Config(
            enabled=True,
            ec2_host="54.210.100.24",
            ssh_user="ubuntu",
            ssh_port=22,
            app_name="Billing API",
            app_port=8080,
        )
    )

    sample_stdout = (
        "HOST=ip-172-31-10-5\n"
        "OS=Linux 6.1.0\n"
        "UPTIME=3665.4\n"
        "CORES=2\n"
        "CPU=34.5\n"
        "MEM_KB=4096000 1024000\n"
        "DISK_KB=20971520 5242880 15728640\n"
        "NET_BYTES=1048576 524288\n"
        "---PROCS---\n"
        "1234 python3 102400\n"
        "987 postgres 51200\n"
        "---DOCKER---\n"
        '{"ID":"abc123","Name":"billing-api","CPUPerc":"1.25%","MemUsage":"120MiB / 4GiB","MemPerc":"3.00%","NetIO":"1MB / 2MB","BlockIO":"0B / 0B","PIDs":"12"}\n'
    )

    monkeypatch.setattr(
        EC2Connector,
        "_run_ssh",
        lambda self, cfg, cmd, timeout=10: subprocess.CompletedProcess([], 0, sample_stdout, ""),
    )

    snapshot = connector.collect_remote_metrics(MetricsCollector._get_thresholds())
    assert snapshot["ec2"]["connected"] is True
    assert snapshot["host"]["name"] == "ip-172-31-10-5"
    assert snapshot["cpu"]["percent"] == 34.5
    assert snapshot["cpu"]["cores"] == 2
    assert snapshot["memory"]["percent"] == 75.0
    assert snapshot["disk"]["percent"] == 25.0
    assert snapshot["top_processes"][0]["name"] == "python3"
    assert snapshot["containers"]["status"] == "UP"
    assert snapshot["containers"]["items"][0]["name"] == "billing-api"


def test_ec2_read_remote_logs_returns_lines(tmp_path, monkeypatch):
    connector = EC2Connector(config_path=str(tmp_path / "ec2.json"))
    connector.update_config(
        EC2Config(
            enabled=True,
            ec2_host="54.210.100.24",
            remote_log_path="/var/log/app.log",
        )
    )

    monkeypatch.setattr(
        EC2Connector,
        "_run_ssh",
        lambda self, cfg, cmd, timeout=8: subprocess.CompletedProcess(
            [], 0, "2026-12-11 10:00:00 INFO Started\n2026-12-11 10:00:01 ERROR Timeout\n", ""
        ),
    )

    lines, errors = connector.read_remote_logs(max_lines=50, source="application")
    assert not errors
    assert len(lines) == 2
    assert lines[0].startswith("[application] ")
