# AI-Powered DevOps Monitoring & Intelligent Incident Resolution System

[![Tech Stack](https://img.shields.io/badge/Stack-React%2018%20%7C%20FastAPI%20%7C%20Python%20%7C%20PostgreSQL-61dafb.svg)](https://fastapi.tiangolo.com/)
[![Database](https://img.shields.io/badge/Database-PostgreSQL%2016-336791.svg)](https://www.postgresql.org/)
[![Docker](https://img.shields.io/badge/Docker-Containers-blue)](https://www.docker.com/)
[![CI/CD](https://img.shields.io/badge/CI%2FCD-Jenkins%207--Stage-orange)](Jenkinsfile)
[![AI Analysis](https://img.shields.io/badge/LLM-Groq%20API-green)](https://groq.com)
[![Alerts](https://img.shields.io/badge/Alerts-Slack%20Webhook-4A154B)](https://slack.com)

An automated DevOps observability platform built with **React 18**, **FastAPI**, **Python**, and **PostgreSQL**. The system watches deployed microservices, detects critical errors in real-time, extracts code context while masking sensitive credentials, asks an LLM (via Groq API) for the probable root cause and code-level remediation, and dispatches actionable alerts directly to Slack.

---

## 1. System Architecture

### Software Architecture: EC2-Only AI-Powered DevOps Monitoring & Remediation
*Self-Hosted Open-Source Stack on AWS EC2 (No Paid AWS Managed Services)*

```
┌── AWS Cloud (EC2 Only) ─────────────────────────────────────────────────────────────────────────────────────────────┐
│                                                                                                                     │
│  ┌── EC2 Instance 1: App Server ──────┐      ┌── Self-Hosted Prometheus & Loki ┐      ┌── EC2 Instance 2: DevOps ───┐│
│  │ (Docker Host)                      │      │ (Metrics & Logs - $0 CW)        │      │ (Docker Compose)            ││
│  │                                    │      │                                 │      │                             ││
│  │  [Docker: Web App (user-service)]  │  (1) │  • Container Metrics (cAdvisor) │  (2) │  [Python Incident Analysis] ││
│  │  [Docker: DB (devops-postgres)]    │─────>│  • Host Metrics (Node Exporter) │─────>│   (Prometheus Client, Groq) ││
│  │  [cAdvisor & Node Exporter]        │ Send │  • Aggregated Container Logs    │ Query│                             ││
│  │  [Promtail / Fluent Bit Logs]      │ Logs │  • Alert Rules & Thresholds     │ Logs │  [Jenkins CI/CD Pipeline]   ││
│  └────────────────────────────────────┘      └─────────────────────────────────┘      │   (Docker Build, SSH Deploy)││
│                    ▲                                                                  │                             ││
│                    │                                                                  │  [Grafana Dashboard]        ││
│                    │ (5) Pull & Redeploy via SSH                                      │   (Centralized Ops Hub)     ││
│                    │                                                                  └──────────────┬──────────────┘│
│                    │                                  ┌───────────────────────────────┐              │ (6) Store Logs│
│                    └──────────────────────────────────┤ Docker Hub (Free) / Registry  │<─────────────┤  & Reports    │
│                                                       │ & .env Secrets (No AWS ECR)   │ (4) Push     ▼               │
│                                                       └───────────────────────────────┘     Image ┌─────────────────┐│
│                                                                                                   │ Local Storage   ││
│                                                                                                   │ on EC2 (Volumes ││
│                                                                                                   │ & PostgreSQL)   ││
│                                                                                                   └─────────────────┘│
└──────────────────────────────────────────────────────────────────────────────────────────────────────┬───────────────┘
                                                                                                       │
                         ┌─────────────────────────────────────────────────────────────┐               │ (7) View Dashboards
                         │                                                             │               │     & Alerts
                         ▼                                                             ▼               ▼
        ┌───────────────────────────────────┐                         ┌─────────────────────────────────────────────────┐
        │ External Groq AI Service          │                         │ Developers / Operations Team                    │
        │ (Free Groq API - Llama 3.3 70B)   │                         │ • Centralized Web Ops Hub                       │
        │ (3) Incident Payload & RCA Engine │                         │ • Real-time Slack Webhook Alerts (#devops)      │
        └───────────────────────────────────┘                         └─────────────────────────────────────────────────┘
```

#### Key Architectural Features:
- ✔ **AWS EC2-Only Spend**: 100% self-hosted stack — $0 spend on AWS RDS, AWS ECR, and AWS CloudWatch.
- ✔ **Real-time Docker & Host Monitoring**: Live container performance and host system telemetry via cAdvisor and Node Exporter.
- ✔ **Self-Hosted Prometheus & Loki**: Centralized metrics collection, log streaming, and automated threshold alerts.
- ✔ **AI-Powered Root Cause Analysis (Groq)**: Instant, sub-second error traceback diagnosis with credentials redaction.
- ✔ **Jenkins CI/CD Auto-Remediation**: 7-stage automated pipeline pushing to Docker Hub Free and redeploying to EC2 Instance 1 via SSH.
- ✔ **Centralized Grafana Dashboard**: Unified operational visibility across microservices, databases, logs, and incidents.

#### Numbered Data & Execution Flows:
1. **Flow (1) Send OS & Docker Logs / Metrics:** EC2 Instance 1 App Server ships live container metrics (cAdvisor) and application logs (Promtail) to Prometheus & Loki.
2. **Flow (2) Query Logs & Metrics:** EC2 Instance 2 DevOps Server queries Prometheus & Loki for anomalous threshold triggers and error bursts.
3. **Flow (3) Incident Payload & AI Diagnosis:** Python Incident Analysis extracts error context, masks credentials, and requests root cause and remediation from Groq LPU API.
4. **Flow (4) Push Image:** Jenkins builds multi-stage containers and pushes versioned images to Docker Hub Free Tier / Local Registry.
5. **Flow (5) Pull & Redeploy via SSH:** Jenkins triggers remote pull and zero-downtime service restart over SSH to EC2 Instance 1.
6. **Flow (6) Store Logs & Reports:** Incident logs, historical metrics, and deployment records persist directly into EC2 Docker volumes and self-hosted PostgreSQL.
7. **Flow (7) View Dashboards & Alerts:** Developers and DevOps engineers view unified dashboards and receive instant Slack notifications.

---

## 2. Technology Stack

| Layer | Technology | Role & Functionality |
| :--- | :--- | :--- |
| **Frontend** | **React 18** (Vite / SPA) | Modern, responsive 9-panel monitoring dashboard with **Light Theme** (default) & Dark Theme toggle, live telemetry sparklines, log filters, and incident controls. |
| **Icons & UI** | **Lucide React** | Sleek SVG iconography for DevOps infrastructure, pipelines, AI diagnostics, and terminal actions. |
| **Backend API** | **FastAPI** (Python 3.12+) | High-performance async REST API, health probes (`/health`), metrics, and failure simulation endpoints. |
| **Database** | **PostgreSQL 16** | Relational datastore for microservices (`psycopg2-binary`, `SQLAlchemy`). |
| **Monitoring Backend** | **Python** (`psutil`) | Host CPU, memory, disk, network and process telemetry, retained metric history, and resource thresholds. |
| **AI / LLM** | **Groq API** (Llama 3.3 70B) | Fast inference for automated root cause analysis, code path identification, and remediation. |
| **Alerts & ChatOps**| **Slack Webhook** | Instant notifications sent directly to `#devops-alerts`. |
| **Containerization** | **Docker & Compose** | Containerized microservices for App, PostgreSQL, Monitor, and Dashboard. |
| **CI/CD Automation** | **Jenkins** | 7-stage automated deployment pipeline. |

---

## 3. Repository Structure

```
AI-DEVOPS-MONITORING/
├── application/                    # Monitored FastAPI Microservice (Module 3)
│   ├── __init__.py
│   ├── app.py                      # FastAPI app with /health, /api/items, and failure simulations
│   ├── database.py                 # PostgreSQL connection pool with connection error hooks
│   ├── requirements.txt            # FastAPI & PostgreSQL dependencies
│   └── Dockerfile                  # Container definition for application service
│
├── monitoring/                     # Core Monitoring & AI Engine (Modules 4, 5, 6)
│   ├── __init__.py
│   ├── log_collector.py            # Tails application.log and Docker container logs
│   ├── error_detector.py           # Filters ERROR/CRITICAL and parses tracebacks
│   ├── code_analyzer.py            # Extracts code snippets & masks PostgreSQL credentials/API keys
│   ├── groq_analyzer.py            # Groq API integration (PostgreSQL root-cause & fix suggestions)
│   ├── slack_alert.py              # Posts structured alerts to #devops-alerts
│   ├── metrics_collector.py        # Gathers host CPU, Memory, Disk, and Uptime
│   └── main.py                     # Continuous pipeline orchestrator
│
├── dashboard/                      # Centralized Monitoring Dashboard (Module 9/10)
│   ├── __init__.py
│   ├── app.py                      # FastAPI dashboard backend & REST endpoints
│   ├── templates/
│   │   └── index.html              # Standalone React 18 dashboard (zero-build execution)
│   └── frontend/                   # Full React 18 + Vite source code
│       ├── package.json            # React dependencies & scripts
│       ├── vite.config.js          # Vite configuration & /api proxy to FastAPI
│       ├── index.html              # HTML entry point
│       └── src/
│           ├── main.jsx            # React root mount
│           ├── App.jsx             # Main dashboard layout with left rail, analytics & sidebar
│           ├── index.css           # Premium dark-plum AMOLED theme with neon violet accents
│           ├── hooks/
│           │   └── useDevOpsData.js # Live polling hook, 20-point rolling telemetry & simulation
│           └── components/
│               ├── Sidebar.jsx     # Navigation sidebar with workspace, observability & delivery links
│               ├── TopBar.jsx      # Header breadcrumbs, API status pill, fault trigger & refresh
│               ├── OverviewPage.jsx # Executive overview, telemetry cards, incident table & quick actions
│               ├── OperationsPage.jsx # Dedicated operations tabs (monitoring, logs, errors, AI triage)
│               ├── LiveMonitoringPanel.jsx # Real-time CPU/memory meters & container process status
│               ├── ErrorIntelligencePanel.jsx # Aggregated error signatures, error spikes & status codes
│               ├── AiTriagePanel.jsx # Groq LLM root-cause analysis & remediation steps
│               ├── CodeContextPanel.jsx # Code snippet inspection & credentials/secrets masking
│               ├── SlackNotificationPanel.jsx # #devops-alerts message payload card
│               ├── PipelineHistory.jsx # Jenkins 7-stage CI/CD execution pipeline tracker
│               └── LogTerminal.jsx # Filterable & searchable application.log console
│
├── logs/
│   ├── .gitkeep                    # Retains logs directory in git
│   ├── application.log             # Active application log file
│   └── incidents.json              # Local persistent incident cache for dashboard
│
├── tests/                          # Automated Pytest Suite (Jenkins Stage 3)
│   ├── __init__.py
│   ├── test_app.py                 # Unit tests for FastAPI, Postgres & Monitor
│   └── test_pipeline.py            # End-to-end integration tests for the full monitoring loop
│
├── Dockerfile                      # Root Dockerfile for CI/CD builds
├── docker-compose.yml              # Multi-container orchestration (FastAPI, PostgreSQL, Monitor, React)
├── Jenkinsfile                     # 7-Stage Declarative CI/CD Pipeline
├── pytest.ini                      # Pytest discovery configuration
├── requirements.txt                # Workspace root python dependencies
├── .env.example                    # Environment variable template
├── .gitignore                      # Git ignore rules (node_modules, dist, logs, venv)
└── README.md                       # Project documentation and team onboarding guide
```

---

## 4. The Central Observability Dashboard (React 18)

The React dashboard (`http://localhost:5050` or Vite on `http://localhost:5173`) uses a persistent operations shell with dedicated Overview, monitoring, log, incident, service, and pipeline views.

**Live monitoring** displays current host CPU, memory, disk, network throughput, top host processes, and optional Docker CLI container statistics. It also shows application request rate, 5xx rate and latency, plus a direct PostgreSQL `SELECT 1` connectivity probe. CPU, memory, and disk readings are checked against configurable warning and critical thresholds (`METRICS_CPU_WARNING`, `METRICS_CPU_CRITICAL`, and corresponding `MEMORY`/`DISK` variables; defaults are 70/90% for CPU and 80/90% for memory and disk).

Resource history is stored in `logs/metrics_history.json`, sampled at most once per minute, and retained for up to seven days. The dashboard identifies unavailable or stale readings rather than generating synthetic data. Container statistics require the Docker CLI and an accessible Docker daemon; they are marked unavailable otherwise. Request metrics are process-local counters and reset when the application restarts.

The **Error Intelligence** view groups repeat failures by a stable message fingerprint, suppresses Slack notifications for the same fingerprint repeated within ten minutes, and correlates matching dependency failures across services within a 15-minute window. It also compares recent CPU, memory, and disk measurements with their historical baseline and reports a measured upward trend and indicative time-to-warning when enough samples exist. Incident analysis uses the last 50 persisted incident records, filtered to the last seven days; it is rule-based and is not a statistical forecasting guarantee. To collect errors from multiple Docker services, set `MONITORED_CONTAINERS` to a comma-separated list of container names. The monitoring process needs Docker CLI and access to the Docker daemon; the Compose stack does not expose the host Docker socket by default.

The view can dispatch one of three allow-listed runbooks (`restart_service`, `rollback_deployment`, or `scale_service`) to an operator-configured HTTP receiver. Actions are **disabled by default** and require an explicit confirmation in the dashboard. Set `REMEDIATION_ENABLED=true` and `REMEDIATION_WEBHOOK_URL` in `.env` to enable dispatch. The receiver is responsible for authenticating, validating, and executing the requested runbook; the dashboard never executes shell commands or automatically changes infrastructure. The dashboard API has no built-in user authentication, so do not enable remediation on an endpoint exposed to untrusted users; place it behind trusted network access and authentication.

The Log Explorer streams new entries over server-sent events and also supports manual refresh, source selection (application file, Docker container, or both), severity/service/date filters, multiline stack-trace expansion, and recent searches stored in the browser. Docker log access requires the Docker CLI and an accessible Docker daemon; the Compose dashboard does not mount the host Docker socket by default because that grants broad control over the host. Configure Docker access explicitly before selecting Docker logs in that deployment.

Other working views include incident selection with AI diagnosis and sanitized code context, notification payload inspection, and expandable Jenkins stage records. The current Jenkins deployment endpoint returns example records; it is not connected to a live Jenkins server.

The dashboard API exposes `/api/metrics`, `/api/metrics/history`, and `/api/system-status` alongside the log, incident, deployment, and fault-simulation endpoints. The application service exposes `/metrics` for request statistics and `/health/dependencies` for a direct database check.

---

## 5. Jenkins 7-Stage CI/CD Pipeline

Defined in [`Jenkinsfile`](file:///d:/Projects/AI-Powered%20DevOps%20Monitoring/Jenkinsfile):

```
┌──────────────┐     ┌─────────┐     ┌────────┐     ┌──────────────┐
│ 1. Source    │ ──> │ 2.Build │ ──> │ 3.Test │ ──> │ 4.Docker     │
│    Code      │     │  (pip)  │     │(pytest)│     │   Build      │
└──────────────┘     └─────────┘     └────────┘     └──────────────┘
                                                           │
┌──────────────┐     ┌─────────┐     ┌──────────────┐      │
│ 7. Health    │ <── │ 6.SSH   │ <── │ 5.Docker Hub │ <────┘
│    Check     │     │  Deploy │     │  Push (Free) │
│  (Port 5000) │     │ (EC2-1) │     │  ($0 AWS ECR)│
└──────────────┘     └─────────┘     └──────────────┘
```

A failed stage stops the pipeline immediately so only verified builds reach production. Builds are deployed via SSH to EC2 Instance 1 (App Server) with zero downtime.

---

## 6. Getting Started (Local Development)

### 1. Environment Setup
```bash
# Clone the repository
git clone <your-repo-url>
cd AI-DEVOPS-MONITORING

# Copy environment variables
cp .env.example .env

# Create and activate virtual environment
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install Python dependencies
pip install -r requirements.txt
```

### 2. Frontend Setup (React 18 + Vite)
```bash
cd dashboard/frontend

# Install dependencies (pnpm or npm)
pnpm install
# or: npm install

# Run the Vite development server (hot-reloading on port 5173)
pnpm run dev
# or: npm run dev

# Build for production (outputs to dashboard/frontend/dist)
pnpm run build
# or: npm run build
```

### 3. Run Automated Tests
```bash
pytest tests/ -v
```

### 4. Running the Complete System

#### Option A: Docker Compose (Recommended)
Spins up PostgreSQL 16, FastAPI microservice, Python monitor, and React dashboard:
```bash
docker compose up --build
```

#### Option B: Standalone Services
- **FastAPI Monitored Microservice (Port 5000):**
  ```bash
  python -m application.app
  ```
- **Monitoring & AI Triage Engine:**
  ```bash
  python -m monitoring.main
  ```
- **FastAPI Dashboard Backend (Port 5050 - Serves compiled React SPA):**
  ```bash
  python -m dashboard.app
  ```
  *(Opens on `http://localhost:5050`)*.

- **Vite React Dev Server (Port 5173 - Hot Module Replacement):**
  ```bash
  cd dashboard/frontend
  pnpm run dev
  ```
  *(Opens on `http://localhost:5173` with automatic `/api` proxy to port 5050)*.

---

## 7. How to Test the Failure & AI Resolution Flow

You can trigger and observe automated incident triage using either the Web UI or curl:

### Option A: From the React Dashboard (One-Click)
1. Open the dashboard at `http://localhost:5173` or `http://localhost:5050`.
2. Click the **"Simulate Incident"** button in the top navigation header.
3. Choose either:
   - **PostgreSQL Pool Failure**: Simulates connection exhaustion on port 5432.
   - **Critical OOM RuntimeError**: Simulates an unhandled memory exception in transaction logic.
4. Watch the incident immediately register in **Error Detection (Panel 5)**, generate root-cause analysis in **Groq AI Triage (Panel 6)**, show masked code in **Code Context (Panel 7)**, and render a formatted notification in **Slack Dispatch (Panel 8)**.

### Option B: From the Terminal
```bash
# Trigger simulated PostgreSQL connection failure
curl http://localhost:5000/api/simulate-db-error

# Or trigger critical crash
curl http://localhost:5000/api/simulate-crash
```

**Observe the automated triage pipeline:**
- **Log detection:** The error detector identifies `ConnectionError: Database unavailable`.
- **Code Context:** The code analyzer extracts `database.py`, line 25, and masks any database credentials.
- **AI Analysis:** Groq analyzes the code context and generates the root cause and remediation for PostgreSQL.
- **Slack Alert:** An alert is sent to `#devops-alerts`.
- **React Dashboard:** Panels 5, 6, 7, and 8 update with live incident diagnostics.
