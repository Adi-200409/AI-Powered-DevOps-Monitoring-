"""Single-command launcher for the DevOps Monitoring backend.

Starts both:
1. Monitoring & AI Triage Engine (`python -m monitoring.main`)
2. FastAPI Dashboard & REST/SSE Backend (`dashboard.app:app` on port 5050)
"""

import os
import subprocess
import sys

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass

import uvicorn


def main() -> None:
    port = int(os.getenv("DASHBOARD_PORT", "5050"))
    host = os.getenv("DASHBOARD_HOST", "0.0.0.0")

    print("=================================================================")
    print("  Starting AI-Powered DevOps Monitoring Backend")
    print(f"  Dashboard & API : http://localhost:{port}")
    print("  AI Triage Daemon: monitoring.main")
    print("=================================================================")

    monitor_proc = subprocess.Popen([sys.executable, "-m", "monitoring.main"])
    try:
        uvicorn.run("dashboard.app:app", host=host, port=port, reload=False)
    except KeyboardInterrupt:
        pass
    finally:
        if monitor_proc.poll() is None:
            monitor_proc.terminate()
            try:
                monitor_proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                monitor_proc.kill()
                monitor_proc.wait()


if __name__ == "__main__":
    main()
