"""Remote EC2-Only Monitoring Connector.

Connects to an existing AWS EC2 instance solely via SSH (.pem key) and HTTP
to collect host metrics, application health/metrics, and application/Docker logs
without relying on paid AWS managed services (CloudWatch, ECR, S3, SSM).
"""

from __future__ import annotations

import json
import logging
import os
import queue
import re
import shlex
import shutil
import socket
import subprocess
import tempfile
import threading
import time
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from typing import Any, Dict, Generator, List, Optional, Tuple

import requests

logger = logging.getLogger(__name__)

DEFAULT_EC2_CONFIG_PATH = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "logs",
    "ec2_config.json",
)

_HOST_PATTERN = re.compile(r"^[A-Za-z0-9.\-_:]+$")
_CONTAINER_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.\-]*$")


def _normalize_path(path: str, default: str = "/") -> str:
    value = (path or "").strip()
    if not value:
        return default
    return value if value.startswith("/") else f"/{value}"


def _remote_shell_path(path: str) -> str:
    """Quote a remote Linux filesystem path while preserving leading ~/ expansion."""
    cleaned = (path or "").strip()
    if cleaned.startswith("~/"):
        return f'"$HOME"/{shlex.quote(cleaned[2:])}'
    if cleaned == "~":
        return '"$HOME"'
    return shlex.quote(cleaned)


def _expand_local_key_path(path: str) -> str:
    cleaned = (path or "").strip()
    if not cleaned:
        return ""
    return os.path.expanduser(cleaned)


@dataclass
class EC2Config:
    """Configuration for connecting to a single EC2 host and its hosted app."""

    enabled: bool = False
    ec2_host: str = ""
    ssh_user: str = "ubuntu"
    ssh_port: int = 22
    ssh_key_path: str = ""
    app_name: str = "EC2 Application"
    app_port: int = 5000
    app_health_path: str = "/health"
    app_metrics_path: str = "/metrics"
    remote_log_path: str = "/var/log/application.log"
    docker_container: str = ""
    probe_via_ssh: bool = True

    def normalized(self) -> "EC2Config":
        """Return a sanitized copy with validated ports and normalized paths."""
        ssh_port = int(self.ssh_port or 22)
        if not 1 <= ssh_port <= 65535:
            raise ValueError("ssh_port must be between 1 and 65535")

        app_port = int(self.app_port or 5000)
        if not 1 <= app_port <= 65535:
            raise ValueError("app_port must be between 1 and 65535")

        host = (self.ec2_host or "").strip()
        if host and not _HOST_PATTERN.match(host):
            raise ValueError("ec2_host contains invalid characters")

        user = (self.ssh_user or "ubuntu").strip()
        if not user or any(ch.isspace() for ch in user):
            raise ValueError("ssh_user must be a valid non-empty username")

        container = (self.docker_container or "").strip()
        if container and not _CONTAINER_PATTERN.match(container):
            raise ValueError("docker_container contains invalid characters")

        return EC2Config(
            enabled=bool(self.enabled),
            ec2_host=host,
            ssh_user=user,
            ssh_port=ssh_port,
            ssh_key_path=(self.ssh_key_path or "").strip(),
            app_name=(self.app_name or "EC2 Application").strip(),
            app_port=app_port,
            app_health_path=_normalize_path(self.app_health_path, "/health"),
            app_metrics_path=_normalize_path(self.app_metrics_path, "/metrics"),
            remote_log_path=(self.remote_log_path or "").strip(),
            docker_container=container,
            probe_via_ssh=bool(self.probe_via_ssh),
        )

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_env(cls) -> "EC2Config":
        return cls(
            enabled=os.getenv("EC2_ENABLED", "false").lower() == "true",
            ec2_host=os.getenv("EC2_HOST", "").strip(),
            ssh_user=os.getenv("EC2_SSH_USER", "ubuntu").strip() or "ubuntu",
            ssh_port=int(os.getenv("EC2_SSH_PORT", "22") or "22"),
            ssh_key_path=os.getenv("EC2_SSH_KEY_PATH", "").strip(),
            app_name=os.getenv("EC2_APP_NAME", "EC2 Application").strip() or "EC2 Application",
            app_port=int(os.getenv("EC2_APP_PORT", "5000") or "5000"),
            app_health_path=os.getenv("EC2_APP_HEALTH_PATH", "/health").strip() or "/health",
            app_metrics_path=os.getenv("EC2_APP_METRICS_PATH", "/metrics").strip() or "/metrics",
            remote_log_path=os.getenv("EC2_REMOTE_LOG_PATH", "/var/log/application.log").strip(),
            docker_container=os.getenv("EC2_DOCKER_CONTAINER", "").strip(),
            probe_via_ssh=os.getenv("EC2_PROBE_VIA_SSH", "true").lower() != "false",
        )


class EC2Connector:
    """Manages SSH connectivity, host metrics, app probes, and log streaming for EC2."""

    def __init__(self, config_path: Optional[str] = None):
        self.config_path = config_path or os.getenv("EC2_CONFIG_FILE", DEFAULT_EC2_CONFIG_PATH)
        self._lock = threading.Lock()
        self._metrics_lock = threading.Lock()
        self._config = self._load_config()
        self._last_status: Dict[str, Any] = {
            "status": "CONFIGURED" if self.is_active else "LOCAL_MODE",
            "last_checked": None,
            "last_error": None,
        }
        self._previous_net: Optional[Tuple[int, int]] = None
        self._previous_net_time: Optional[float] = None
        self._metrics_cache: Optional[Dict[str, Any]] = None
        self._metrics_cache_time: float = 0.0
        self._http = requests.Session()
        self._http.trust_env = False

    @property
    def config(self) -> EC2Config:
        with self._lock:
            return self._config

    @property
    def is_active(self) -> bool:
        cfg = self.config
        return bool(cfg.enabled and cfg.ec2_host)

    def get_state(self) -> Dict[str, Any]:
        cfg = self.config.to_dict()
        with self._lock:
            cfg.update(
                {
                    "active": bool(cfg["enabled"] and cfg["ec2_host"]),
                    "status": self._last_status["status"],
                    "last_checked": self._last_status["last_checked"],
                    "last_error": self._last_status["last_error"],
                }
            )
        return cfg

    def update_config(self, new_config: EC2Config) -> Dict[str, Any]:
        validated = new_config.normalized()
        with self._lock:
            self._config = validated
            self._last_status["status"] = (
                "CONFIGURED" if (validated.enabled and validated.ec2_host) else "LOCAL_MODE"
            )
            self._last_status["last_error"] = None
        with self._metrics_lock:
            self._metrics_cache = None
            self._previous_net = None
            self._previous_net_time = None
        self._save_config(validated)
        return self.get_state()

    def disconnect(self) -> Dict[str, Any]:
        cfg = self.config
        disabled = EC2Config(
            enabled=False,
            ec2_host=cfg.ec2_host,
            ssh_user=cfg.ssh_user,
            ssh_port=cfg.ssh_port,
            ssh_key_path=cfg.ssh_key_path,
            app_name=cfg.app_name,
            app_port=cfg.app_port,
            app_health_path=cfg.app_health_path,
            app_metrics_path=cfg.app_metrics_path,
            remote_log_path=cfg.remote_log_path,
            docker_container=cfg.docker_container,
            probe_via_ssh=cfg.probe_via_ssh,
        )
        return self.update_config(disabled)

    def _load_config(self) -> EC2Config:
        if os.path.exists(self.config_path):
            try:
                with open(self.config_path, "r", encoding="utf-8") as fh:
                    raw = json.load(fh)
                if isinstance(raw, dict):
                    valid_fields = {k: v for k, v in raw.items() if k in EC2Config.__dataclass_fields__}
                    return EC2Config(**valid_fields).normalized()
            except Exception as exc:
                logger.warning("Unable to load EC2 config from %s: %s", self.config_path, exc)
        try:
            return EC2Config.from_env().normalized()
        except Exception:
            return EC2Config()

    def _save_config(self, cfg: EC2Config) -> None:
        directory = os.path.dirname(os.path.abspath(self.config_path))
        temp_path = None
        try:
            os.makedirs(directory, exist_ok=True)
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                dir=directory,
                prefix=".ec2-config-",
                suffix=".tmp",
                delete=False,
            ) as fh:
                temp_path = fh.name
                json.dump(cfg.to_dict(), fh, indent=2)
            os.replace(temp_path, self.config_path)
        except OSError as exc:
            logger.warning("Unable to persist EC2 config: %s", exc)
            if temp_path and os.path.exists(temp_path):
                try:
                    os.unlink(temp_path)
                except OSError:
                    pass

    def _build_ssh_command(self, cfg: EC2Config, remote_command: str, connect_timeout: int = 5) -> List[str]:
        ssh_bin = shutil.which("ssh") or "ssh"
        cmd = [
            ssh_bin,
            "-p",
            str(cfg.ssh_port),
            "-o",
            "BatchMode=yes",
            "-o",
            f"ConnectTimeout={connect_timeout}",
            "-o",
            "StrictHostKeyChecking=accept-new",
        ]
        key_path = _expand_local_key_path(cfg.ssh_key_path)
        if key_path:
            cmd.extend(["-i", key_path])
        cmd.append(f"{cfg.ssh_user}@{cfg.ec2_host}")
        cmd.append(remote_command)
        return cmd

    def _run_ssh(
        self,
        cfg: EC2Config,
        remote_command: str,
        timeout: int = 8,
    ) -> subprocess.CompletedProcess:
        key_path = _expand_local_key_path(cfg.ssh_key_path)
        if key_path and not os.path.isfile(key_path):
            raise FileNotFoundError(f"SSH private key (.pem) not found at: {key_path}")
        cmd = self._build_ssh_command(cfg, remote_command, connect_timeout=min(5, timeout))
        return subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )

    @staticmethod
    def _explain_ssh_failure(stderr: str, cfg: EC2Config) -> Tuple[str, str]:
        msg = (stderr or "").strip()
        lower = msg.lower()
        if "unprotected private key file" in lower or "bad permissions" in lower:
            key = _expand_local_key_path(cfg.ssh_key_path)
            return (
                "AUTH_FAILED",
                f"SSH rejected private key permissions for '{key}'. "
                f"On Windows run: icacls \"{key}\" /inheritance:r /grant:r \"%USERNAME%:R\"",
            )
        if "permission denied" in lower or "publickey" in lower:
            return (
                "AUTH_FAILED",
                f"SSH authentication failed for {cfg.ssh_user}@{cfg.ec2_host}. "
                "Verify the SSH username (ubuntu / ec2-user / admin) and .pem key pair.",
            )
        if "timed out" in lower or "connection refused" in lower or "could not resolve" in lower:
            return (
                "UNREACHABLE",
                f"Unable to reach {cfg.ec2_host}:{cfg.ssh_port}: {msg or 'connection failed'}. "
                "Check the EC2 public IP/DNS and ensure Security Group allows inbound TCP on the SSH port.",
            )
        return ("ERROR", msg or "SSH command exited with a non-zero status.")

    def _set_status(self, status: str, error: Optional[str] = None) -> None:
        with self._lock:
            self._last_status = {
                "status": status,
                "last_checked": datetime.now(timezone.utc).isoformat(),
                "last_error": error,
            }

    def test_connection(self, override_config: Optional[EC2Config] = None) -> Dict[str, Any]:
        """Run real TCP, SSH, log-file, and app health probes against the EC2 host."""
        cfg = (override_config or self.config).normalized()
        checked_at = datetime.now(timezone.utc).isoformat()

        if not cfg.ec2_host:
            self._set_status("ERROR", "EC2 host / public IP is required.")
            return {
                "status": "ERROR",
                "ec2_host": "",
                "ssh_port": cfg.ssh_port,
                "checked_at": checked_at,
                "error": "EC2 host / public IP is required.",
            }

        key_path = _expand_local_key_path(cfg.ssh_key_path)
        if key_path and not os.path.isfile(key_path):
            err = f"SSH private key (.pem) file not found at: {key_path}"
            self._set_status("ERROR", err)
            return {
                "status": "ERROR",
                "ec2_host": cfg.ec2_host,
                "ssh_port": cfg.ssh_port,
                "checked_at": checked_at,
                "error": err,
                "step": "key_validation",
            }

        # Step 1: Real TCP socket reachability check on SSH port
        tcp_start = time.perf_counter()
        try:
            with socket.create_connection((cfg.ec2_host, cfg.ssh_port), timeout=3.5):
                tcp_latency_ms = round((time.perf_counter() - tcp_start) * 1000, 1)
        except OSError as exc:
            err = (
                f"TCP connection to {cfg.ec2_host}:{cfg.ssh_port} failed ({exc}). "
                "Verify EC2 instance is running and Security Group allows inbound SSH."
            )
            self._set_status("UNREACHABLE", err)
            return {
                "status": "UNREACHABLE",
                "ec2_host": cfg.ec2_host,
                "ssh_port": cfg.ssh_port,
                "checked_at": checked_at,
                "error": err,
                "step": "tcp_socket",
            }

        # Step 2: Real SSH command check (host info + log path + docker + local app check)
        log_probe_cmd = (
            f"if [ -r {_remote_shell_path(cfg.remote_log_path)} ]; then echo LOG_OK; "
            f"elif [ -e {_remote_shell_path(cfg.remote_log_path)} ]; then echo LOG_UNREADABLE; "
            f"else echo LOG_MISSING; fi"
            if cfg.remote_log_path
            else "echo LOG_UNSET"
        )
        docker_probe_cmd = (
            f"if command -v docker >/dev/null 2>&1; then "
            f"docker inspect -f '{{{{.State.Running}}}}' {shlex.quote(cfg.docker_container)} 2>/dev/null || echo DOCKER_NOT_FOUND; "
            f"else echo DOCKER_MISSING; fi"
            if cfg.docker_container
            else "echo DOCKER_UNSET"
        )
        remote_cmd = (
            "echo HOST=$(hostname); "
            "echo OS=$(uname -srm); "
            "echo UPTIME=$(uptime -p 2>/dev/null || uptime); "
            f"{log_probe_cmd}; "
            f"{docker_probe_cmd}"
        )

        ssh_start = time.perf_counter()
        try:
            result = self._run_ssh(cfg, remote_cmd, timeout=8)
        except FileNotFoundError as exc:
            err = str(exc)
            self._set_status("ERROR", err)
            return {
                "status": "ERROR",
                "ec2_host": cfg.ec2_host,
                "ssh_port": cfg.ssh_port,
                "checked_at": checked_at,
                "error": err,
                "step": "ssh_key",
            }
        except subprocess.TimeoutExpired:
            err = f"SSH handshake timed out connecting to {cfg.ssh_user}@{cfg.ec2_host}:{cfg.ssh_port}."
            self._set_status("UNREACHABLE", err)
            return {
                "status": "UNREACHABLE",
                "ec2_host": cfg.ec2_host,
                "ssh_port": cfg.ssh_port,
                "checked_at": checked_at,
                "error": err,
                "step": "ssh_handshake",
            }
        except OSError as exc:
            err = f"Unable to launch ssh client: {exc}"
            self._set_status("ERROR", err)
            return {
                "status": "ERROR",
                "ec2_host": cfg.ec2_host,
                "ssh_port": cfg.ssh_port,
                "checked_at": checked_at,
                "error": err,
                "step": "ssh_client",
            }

        ssh_latency_ms = round((time.perf_counter() - ssh_start) * 1000, 1)
        if result.returncode != 0:
            status_code, err = self._explain_ssh_failure(result.stderr, cfg)
            self._set_status(status_code, err)
            return {
                "status": status_code,
                "ec2_host": cfg.ec2_host,
                "ssh_user": cfg.ssh_user,
                "ssh_port": cfg.ssh_port,
                "tcp_latency_ms": tcp_latency_ms,
                "latency_ms": ssh_latency_ms,
                "checked_at": checked_at,
                "error": err,
                "step": "ssh_auth",
            }

        parsed: Dict[str, str] = {}
        log_status = "UNKNOWN"
        docker_status = "UNSET"
        for line in result.stdout.splitlines():
            line = line.strip()
            if line.startswith("HOST="):
                parsed["hostname"] = line.split("=", 1)[1]
            elif line.startswith("OS="):
                parsed["os_info"] = line.split("=", 1)[1]
            elif line.startswith("UPTIME="):
                parsed["uptime"] = line.split("=", 1)[1]
            elif line.startswith("LOG_"):
                log_status = line
            elif line in {"true", "false"} or line.startswith("DOCKER_"):
                docker_status = (
                    "RUNNING"
                    if line == "true"
                    else ("STOPPED" if line == "false" else line)
                )

        app_probe = self.probe_app_health(override_config=cfg)
        self._set_status("CONNECTED", None)
        return {
            "status": "CONNECTED",
            "ec2_host": cfg.ec2_host,
            "ssh_user": cfg.ssh_user,
            "ssh_port": cfg.ssh_port,
            "tcp_latency_ms": tcp_latency_ms,
            "latency_ms": ssh_latency_ms,
            "checked_at": checked_at,
            "hostname": parsed.get("hostname", cfg.ec2_host),
            "os_info": parsed.get("os_info", "Linux"),
            "uptime": parsed.get("uptime", "unknown"),
            "log_probe": {
                "path": cfg.remote_log_path,
                "status": log_status,
            },
            "docker_probe": {
                "container": cfg.docker_container,
                "status": docker_status,
            },
            "app_probe": {
                "name": cfg.app_name,
                "port": cfg.app_port,
                "health_path": cfg.app_health_path,
                "status": app_probe.get("status"),
                "http_code": app_probe.get("http_code"),
                "latency_ms": app_probe.get("latency_ms"),
                "via": app_probe.get("via"),
            },
        }

    def collect_remote_metrics(self, thresholds: Dict[str, Dict[str, float]]) -> Dict[str, Any]:
        """Collect live CPU, memory, disk, network, process, and Docker stats over SSH."""
        cfg = self.config
        with self._metrics_lock:
            if (
                self._metrics_cache is not None
                and time.monotonic() - self._metrics_cache_time < 3.0
            ):
                return dict(self._metrics_cache)

        now = time.time()
        timestamp = datetime.now(timezone.utc).isoformat()
        snapshot: Dict[str, Any] = {
            "sampled_at": timestamp,
            "host": {
                "name": cfg.ec2_host,
                "platform": "AWS EC2 (SSH)",
                "process_id": os.getpid(),
                "process_name": "ec2-ssh-collector",
                "uptime_seconds": None,
                "uptime_formatted": "—",
            },
            "uptime": {"seconds": None, "formatted": "—"},
            "cpu": {"percent": None, "cores": None},
            "memory": {"total_gb": None, "used_gb": None, "percent": None, "available_gb": None},
            "disk": {"total_gb": None, "used_gb": None, "percent": None, "free_gb": None},
            "network": {
                "bytes_sent_per_second": None,
                "bytes_received_per_second": None,
                "total_bytes_sent": None,
                "total_bytes_received": None,
            },
            "process": {"cpu_percent": None, "memory_mb": None},
            "top_processes": [],
            "containers": {"status": "UNAVAILABLE", "items": [], "reason": "Not sampled"},
            "thresholds": thresholds,
            "ec2": {
                "enabled": True,
                "connected": False,
                "host": cfg.ec2_host,
                "ssh_user": cfg.ssh_user,
                "ssh_port": cfg.ssh_port,
                "app_name": cfg.app_name,
                "app_port": cfg.app_port,
                "source": "ec2_ssh",
                "error": None,
            },
        }

        remote_script = (
            "echo HOST=$(hostname); "
            "echo OS=$(uname -sr); "
            "echo UPTIME=$(cut -d' ' -f1 /proc/uptime 2>/dev/null || echo 0); "
            "echo CORES=$(nproc 2>/dev/null || echo 1); "
            "read -r _ u1 n1 s1 i1 w1 q1 sq1 _ < /proc/stat; "
            "sleep 0.2 2>/dev/null || sleep 1; "
            "read -r _ u2 n2 s2 i2 w2 q2 sq2 _ < /proc/stat; "
            "t1=$((u1+n1+s1+i1+w1+q1+sq1)); t2=$((u2+n2+s2+i2+w2+q2+sq2)); "
            "id1=$((i1+w1)); id2=$((i2+w2)); dt=$((t2-t1)); did=$((id2-id1)); "
            "if [ \"$dt\" -gt 0 ]; then awk -v dt=\"$dt\" -v did=\"$did\" 'BEGIN{printf \"CPU=%.1f\\n\", (dt-did)*100/dt}'; else echo CPU=0.0; fi; "
            "awk '/MemTotal:/{t=$2} /MemAvailable:/{a=$2} /MemFree:/{f=$2} END{if(a==\"\")a=f; printf \"MEM_KB=%d %d\\n\", t, a}' /proc/meminfo; "
            "df -Pk / | awk 'NR==2{printf \"DISK_KB=%s %s %s\\n\", $2, $3, $4}'; "
            "awk '{gsub(/:/, \" \"); if(NR>2 && $1!=\"lo\" && $1!=\"\"){rx+=$2; tx+=$10}} END{printf \"NET_BYTES=%.0f %.0f\\n\", rx, tx}' /proc/net/dev; "
            "echo '---PROCS---'; "
            "ps -eo pid=,comm=,rss= --sort=-rss 2>/dev/null | head -n 5; "
            "echo '---DOCKER---'; "
            "if command -v docker >/dev/null 2>&1; then docker stats --no-stream --format '{{json .}}' 2>/dev/null || echo DOCKER_ERR; else echo DOCKER_MISSING; fi"
        )

        try:
            result = self._run_ssh(cfg, remote_script, timeout=10)
        except Exception as exc:
            err = str(exc)
            snapshot["ec2"]["error"] = err
            snapshot["alerts"] = []
            self._set_status("ERROR", err)
            return snapshot

        if result.returncode != 0:
            status_code, err = self._explain_ssh_failure(result.stderr, cfg)
            snapshot["ec2"]["error"] = err
            snapshot["alerts"] = []
            self._set_status(status_code, err)
            return snapshot

        snapshot["ec2"]["connected"] = True
        self._set_status("CONNECTED", None)

        section = "kv"
        top_procs: List[Dict[str, Any]] = []
        docker_lines: List[str] = []

        for raw_line in result.stdout.splitlines():
            line = raw_line.strip()
            if not line:
                continue
            if line == "---PROCS---":
                section = "procs"
                continue
            if line == "---DOCKER---":
                section = "docker"
                continue

            if section == "procs":
                parts = line.split()
                if len(parts) >= 3:
                    try:
                        pid = int(parts[0])
                        rss_kb = int(parts[-1])
                        name = " ".join(parts[1:-1])
                        top_procs.append(
                            {"pid": pid, "name": name, "memory_mb": round(rss_kb / 1024, 1)}
                        )
                    except ValueError:
                        continue
                continue

            if section == "docker":
                docker_lines.append(line)
                continue

            if line.startswith("HOST="):
                snapshot["host"]["name"] = line.split("=", 1)[1] or cfg.ec2_host
            elif line.startswith("OS="):
                snapshot["host"]["platform"] = f"EC2 · {line.split('=', 1)[1]}"
            elif line.startswith("UPTIME="):
                try:
                    up_sec = int(float(line.split("=", 1)[1]))
                    hours, rem = divmod(up_sec, 3600)
                    mins, secs = divmod(rem, 60)
                    formatted = f"{hours}h {mins}m {secs}s"
                    snapshot["host"]["uptime_seconds"] = up_sec
                    snapshot["host"]["uptime_formatted"] = formatted
                    snapshot["uptime"] = {"seconds": up_sec, "formatted": formatted}
                except ValueError:
                    pass
            elif line.startswith("CORES="):
                try:
                    snapshot["cpu"]["cores"] = int(line.split("=", 1)[1])
                except ValueError:
                    pass
            elif line.startswith("CPU="):
                try:
                    snapshot["cpu"]["percent"] = round(float(line.split("=", 1)[1]), 1)
                except ValueError:
                    pass
            elif line.startswith("MEM_KB="):
                parts = line.split("=", 1)[1].split()
                if len(parts) == 2:
                    try:
                        total_kb = int(parts[0])
                        avail_kb = int(parts[1])
                        used_kb = max(0, total_kb - avail_kb)
                        pct = round((used_kb / total_kb) * 100, 1) if total_kb > 0 else 0.0
                        snapshot["memory"] = {
                            "total_gb": round(total_kb / (1024**2), 2),
                            "used_gb": round(used_kb / (1024**2), 2),
                            "available_gb": round(avail_kb / (1024**2), 2),
                            "percent": pct,
                        }
                    except ValueError:
                        pass
            elif line.startswith("DISK_KB="):
                parts = line.split("=", 1)[1].split()
                if len(parts) == 3:
                    try:
                        total_kb, used_kb, free_kb = int(parts[0]), int(parts[1]), int(parts[2])
                        pct = round((used_kb / total_kb) * 100, 1) if total_kb > 0 else 0.0
                        snapshot["disk"] = {
                            "total_gb": round(total_kb / (1024**2), 2),
                            "used_gb": round(used_kb / (1024**2), 2),
                            "free_gb": round(free_kb / (1024**2), 2),
                            "percent": pct,
                        }
                    except ValueError:
                        pass
            elif line.startswith("NET_BYTES="):
                parts = line.split("=", 1)[1].split()
                if len(parts) == 2:
                    try:
                        rx_bytes = int(float(parts[0]))
                        tx_bytes = int(float(parts[1]))
                        rx_rate = None
                        tx_rate = None
                        with self._metrics_lock:
                            if self._previous_net is not None and self._previous_net_time is not None:
                                elapsed = now - self._previous_net_time
                                if elapsed > 0:
                                    rx_rate = round(max(0, rx_bytes - self._previous_net[0]) / elapsed, 1)
                                    tx_rate = round(max(0, tx_bytes - self._previous_net[1]) / elapsed, 1)
                            self._previous_net = (rx_bytes, tx_bytes)
                            self._previous_net_time = now
                        snapshot["network"] = {
                            "bytes_received_per_second": rx_rate,
                            "bytes_sent_per_second": tx_rate,
                            "total_bytes_received": rx_bytes,
                            "total_bytes_sent": tx_bytes,
                        }
                    except ValueError:
                        pass

        snapshot["top_processes"] = top_procs
        if top_procs:
            snapshot["host"]["process_id"] = top_procs[0]["pid"]
            snapshot["process"] = {"cpu_percent": snapshot["cpu"]["percent"], "memory_mb": top_procs[0]["memory_mb"]}

        snapshot["containers"] = self._parse_docker_lines(docker_lines)
        snapshot["alerts"] = self._compute_alerts(snapshot, thresholds)

        with self._metrics_lock:
            self._metrics_cache = dict(snapshot)
            self._metrics_cache_time = time.monotonic()

        return snapshot

    @staticmethod
    def _parse_docker_lines(lines: List[str]) -> Dict[str, Any]:
        if not lines or lines == ["DOCKER_MISSING"]:
            return {"status": "UNAVAILABLE", "items": [], "reason": "Docker CLI not installed on EC2"}
        if lines == ["DOCKER_ERR"]:
            return {"status": "UNAVAILABLE", "items": [], "reason": "Docker daemon unavailable on EC2"}

        items = []
        for line in lines:
            if line in {"DOCKER_ERR", "DOCKER_MISSING"}:
                continue
            try:
                row = json.loads(line)
                items.append(
                    {
                        "id": row.get("ID") or row.get("Container") or "",
                        "name": row.get("Name") or "unknown",
                        "cpu_percent": row.get("CPUPerc"),
                        "memory_usage": row.get("MemUsage"),
                        "memory_percent": row.get("MemPerc"),
                        "network_io": row.get("NetIO"),
                        "block_io": row.get("BlockIO"),
                        "pids": row.get("PIDs"),
                    }
                )
            except json.JSONDecodeError:
                continue

        return {
            "status": "UP",
            "items": items,
            "sampled_at": datetime.now(timezone.utc).isoformat(),
        }

    @staticmethod
    def _compute_alerts(snapshot: Dict[str, Any], thresholds: Dict[str, Dict[str, float]]) -> List[Dict[str, str]]:
        alerts = []
        for metric in ("cpu", "memory", "disk"):
            reading = snapshot[metric].get("percent")
            if reading is None or metric not in thresholds:
                continue
            limit = thresholds[metric]
            if reading >= limit["critical"]:
                state = "critical"
            elif reading >= limit["warning"]:
                state = "warning"
            else:
                continue
            alerts.append(
                {
                    "metric": metric,
                    "state": state,
                    "message": f"{metric.title()} utilization on EC2 is {reading:.1f}%.",
                }
            )
        return alerts

    def _http_probe_via_ssh(self, cfg: EC2Config, path: str) -> Tuple[int, str, float, str]:
        """Probe an HTTP endpoint on 127.0.0.1 inside the EC2 host via SSH."""
        url = f"http://127.0.0.1:{cfg.app_port}{path}"
        cmd = (
            f"if command -v curl >/dev/null 2>&1; then "
            f"curl -sS -m 3 -w '\\n__HTTP_CODE__:%{{http_code}}\\n' {shlex.quote(url)}; "
            f"elif command -v python3 >/dev/null 2>&1; then "
            f"python3 -c \"import urllib.request,sys; r=urllib.request.urlopen({shlex.quote(url)},timeout=3); "
            f"print(r.read().decode('utf-8','replace')); print('__HTTP_CODE__:'+str(r.status))\"; "
            f"else echo '__HTTP_CODE__:0'; fi"
        )
        start = time.perf_counter()
        result = self._run_ssh(cfg, cmd, timeout=6)
        latency_ms = round((time.perf_counter() - start) * 1000, 1)
        if result.returncode != 0:
            raise RuntimeError(result.stderr.strip() or f"SSH HTTP probe exited with code {result.returncode}")

        body_lines = []
        http_code = 0
        for line in result.stdout.splitlines():
            if line.startswith("__HTTP_CODE__:"):
                try:
                    http_code = int(line.split(":", 1)[1].strip())
                except ValueError:
                    http_code = 0
            else:
                body_lines.append(line)
        return http_code, "\n".join(body_lines).strip(), latency_ms, "ssh_loopback"

    def probe_app_health(self, override_config: Optional[EC2Config] = None) -> Dict[str, Any]:
        """Probe the EC2-hosted application's health endpoint (direct HTTP or via SSH)."""
        cfg = override_config or self.config
        started_at = datetime.now(timezone.utc)
        status_data: Dict[str, Any] = {
            "status": "DOWN",
            "service": cfg.app_name or "EC2 Application",
            "http_code": 0,
            "details": {},
            "sampled_at": started_at.isoformat(),
            "latency_ms": None,
            "via": None,
            "ec2": {
                "enabled": True,
                "host": cfg.ec2_host,
                "app_port": cfg.app_port,
                "health_path": cfg.app_health_path,
            },
            "dependencies": {},
        }

        direct_url = f"http://{cfg.ec2_host}:{cfg.app_port}{cfg.app_health_path}"
        if not cfg.probe_via_ssh:
            try:
                res = self._http.get(direct_url, timeout=2.0)
                status_data["http_code"] = res.status_code
                status_data["via"] = "direct_http"
                status_data["latency_ms"] = round(
                    (datetime.now(timezone.utc) - started_at).total_seconds() * 1000, 1
                )
                if 200 <= res.status_code < 400:
                    status_data["status"] = "UP"
                try:
                    status_data["details"] = res.json()
                except ValueError:
                    status_data["details"] = {"raw": res.text[:200]}
                return status_data
            except requests.RequestException as exc:
                status_data["details"] = {"error": type(exc).__name__, "target": direct_url}
                return status_data

        # When probe_via_ssh is True, try direct HTTP quickly first if desired, or probe over SSH
        try:
            http_code, body, latency_ms, via = self._http_probe_via_ssh(cfg, cfg.app_health_path)
            status_data["http_code"] = http_code
            status_data["latency_ms"] = latency_ms
            status_data["via"] = via
            if 200 <= http_code < 400:
                status_data["status"] = "UP"
            if body:
                try:
                    payload = json.loads(body)
                    status_data["details"] = payload if isinstance(payload, dict) else {"value": payload}
                except json.JSONDecodeError:
                    status_data["details"] = {"response": body[:200]}
            elif http_code == 0:
                status_data["details"] = {"error": f"Port {cfg.app_port} not responding on EC2 loopback"}
        except Exception as exc:
            status_data["details"] = {"error": str(exc)}

        return status_data

    def probe_app_metrics(self) -> Dict[str, Any]:
        """Probe optional JSON /metrics endpoint on the EC2-hosted application."""
        cfg = self.config
        if not cfg.app_metrics_path:
            return {"status": "UNAVAILABLE", "reason": "No metrics path configured"}

        if not cfg.probe_via_ssh:
            url = f"http://{cfg.ec2_host}:{cfg.app_port}{cfg.app_metrics_path}"
            try:
                res = self._http.get(url, timeout=1.5)
                if res.ok:
                    return res.json()
                return {"status": "UNAVAILABLE", "http_code": res.status_code}
            except Exception as exc:
                return {"status": "UNAVAILABLE", "error_type": type(exc).__name__}

        try:
            http_code, body, _, _ = self._http_probe_via_ssh(cfg, cfg.app_metrics_path)
            if 200 <= http_code < 300 and body:
                payload = json.loads(body)
                if isinstance(payload, dict):
                    return payload
            return {"status": "UNAVAILABLE", "http_code": http_code}
        except Exception as exc:
            return {"status": "UNAVAILABLE", "error": str(exc)}

    def read_remote_logs(self, max_lines: int = 150, source: str = "all") -> Tuple[List[str], Dict[str, str]]:
        """Read recent log lines from the EC2 remote log file and/or Docker container."""
        cfg = self.config
        requested = ["application", "docker"] if source == "all" else [source]
        lines: List[str] = []
        source_errors: Dict[str, str] = {}

        for log_source in requested:
            if log_source == "application":
                if not cfg.remote_log_path:
                    source_errors["application"] = "Remote log file path is not configured."
                    continue
                cmd = (
                    f"if [ -r {_remote_shell_path(cfg.remote_log_path)} ]; then "
                    f"tail -n {int(max_lines)} {_remote_shell_path(cfg.remote_log_path)}; "
                    f"else echo '__EC2_ERR__:Log file not found or unreadable' >&2; exit 2; fi"
                )
            else:
                if not cfg.docker_container:
                    if source == "docker":
                        source_errors["docker"] = "No EC2 Docker container name configured."
                    continue
                cmd = f"docker logs --timestamps --tail {int(max_lines)} {shlex.quote(cfg.docker_container)}"

            try:
                res = self._run_ssh(cfg, cmd, timeout=8)
                if res.returncode == 0:
                    source_lines = res.stdout.splitlines()
                    lines.extend(f"[{log_source}] {ln}" for ln in source_lines)
                else:
                    detail = res.stderr.strip().replace("__EC2_ERR__:", "") or f"exit code {res.returncode}"
                    source_errors[log_source] = detail
            except Exception as exc:
                source_errors[log_source] = str(exc)

        return lines[-max_lines:], source_errors

    def tail_remote_logs(
        self,
        stop_event: threading.Event,
        source: str = "application",
    ) -> Generator[str, None, None]:
        """Stream live lines from the EC2 remote log file or Docker container via SSH."""
        cfg = self.config
        if source == "application":
            if not cfg.remote_log_path:
                raise RuntimeError("Remote log file path is not configured.")
            remote_cmd = f"tail -n 0 -F {_remote_shell_path(cfg.remote_log_path)}"
        elif source == "docker":
            if not cfg.docker_container:
                raise RuntimeError("No EC2 Docker container name configured.")
            remote_cmd = f"docker logs --follow --timestamps --since 2s {shlex.quote(cfg.docker_container)}"
        else:
            raise ValueError(f"Unsupported remote log source: {source}")

        key_path = _expand_local_key_path(cfg.ssh_key_path)
        if key_path and not os.path.isfile(key_path):
            raise RuntimeError(f"SSH private key (.pem) not found at: {key_path}")

        cmd = self._build_ssh_command(cfg, remote_cmd, connect_timeout=5)
        try:
            process = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
        except OSError as exc:
            raise RuntimeError(f"Unable to start EC2 SSH log stream: {exc}") from exc

        output_queue: queue.Queue = queue.Queue(maxsize=256)

        def enqueue_output(value: Optional[str]) -> None:
            while not stop_event.is_set():
                try:
                    output_queue.put(value, timeout=0.25)
                    return
                except queue.Full:
                    continue

        def read_output() -> None:
            if process.stdout is None:
                enqueue_output(None)
                return
            for output_line in process.stdout:
                enqueue_output(output_line.rstrip("\r\n"))
            enqueue_output(None)

        reader = threading.Thread(target=read_output, daemon=True)
        reader.start()
        try:
            while not stop_event.is_set():
                try:
                    line = output_queue.get(timeout=0.25)
                except queue.Empty:
                    if process.poll() is not None:
                        break
                    continue
                if line is None:
                    break
                yield line

            return_code = process.poll()
            if not stop_event.is_set() and return_code:
                detail = process.stderr.read().strip() if process.stderr else ""
                raise RuntimeError(
                    f"EC2 SSH log stream closed: {detail or f'exit code {return_code}'}"
                )
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=2)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()
            if process.stdout:
                process.stdout.close()
            if process.stderr:
                process.stderr.close()
            reader.join(timeout=1)
