# CloudCommerce: Cloud-Native E-Commerce Test Application

[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prometheus](https://img.shields.io/badge/Prometheus-Instrumented-E6522C?logo=prometheus&logoColor=white)](https://prometheus.io/)
[![Loki](https://img.shields.io/badge/Loki-Structured%20JSON%20Logs-F46800?logo=grafana&logoColor=white)](https://grafana.com/oss/loki/)

A lightweight, enterprise-grade, Dockerized e-commerce application designed specifically for deployment on an **AWS EC2 instance** to test, validate, and benchmark full-stack observability stacks (**Prometheus**, **Loki**, **cAdvisor**, **Grafana**) and **AI Incident Analysis (RCA) agents**.

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph Client ["Client Layer"]
        User["Browser / DevOps Engineer"]
    end

    subgraph EC2 ["AWS EC2 Host (Docker Compose)"]
        subgraph FrontendContainer ["ecommerce-frontend (Nginx :80)"]
            Static["Vite React SPA"]
            Proxy["Nginx Reverse Proxy (/api, /health, /metrics)"]
        end

        subgraph BackendContainer ["ecommerce-backend (FastAPI :8000)"]
            API["FastAPI REST API"]
            ChaosEng["Chaos Fault Engine"]
            JSONLog["Single-line JSON Logger (stdout)"]
            PromInst["Prometheus Instrumentator (/metrics)"]
        end

        subgraph DBContainer ["ecommerce-db (PostgreSQL 15 :5432)"]
            PG[(PostgreSQL 15)]
            Volume[("Named Volume: postgres_data")]
        end
    end

    subgraph ObservabilityStack ["Monitoring & AI Analysis Pipeline"]
        Prom["Prometheus Server"]
        cAdv["cAdvisor (Host Container Metrics)"]
        Loki["Grafana Loki"]
        Promtail["Promtail / Docker Log Driver"]
        AIRCA["AI Incident Analysis Agent (RCA)"]
        Grafana["Grafana Dashboards & Alerts"]
    end

    User -->|HTTP :80| FrontendContainer
    Proxy -->|Proxy Pass :8000| BackendContainer
    BackendContainer -->|SQLAlchemy / TCP 5432| DBContainer
    PG --- Volume

    Prom -->|Scrape :8000/metrics| PromInst
    cAdv -->|Container CPU / RAM limits| EC2
    JSONLog -->|Container stdout| Promtail
    Promtail -->|Ingest JSON Stream| Loki
    Loki -->|Error Logs & Stack Traces| AIRCA
    Prom -->|Alert Rules Breach| Grafana
    Grafana -->|Webhook Alerts| AIRCA
```

---

## 1. Tech Stack

| Layer | Technology | Description |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, Lucide Icons | Modern, responsive e-commerce storefront with cart drawer, checkout, and live Chaos Engineering panel. |
| **Reverse Proxy** | Nginx Alpine (Multi-stage build) | Serves the production React SPA, compresses assets with Gzip, and proxies `/api`, `/health`, and `/metrics` to backend. |
| **Backend** | Python 3.11, FastAPI, SQLAlchemy 2.0, psycopg2 | High-performance async REST API with connection pooling, transaction isolation, and seeders. |
| **Database** | PostgreSQL 15 Alpine | Relational database with persistent Docker volume, foreign keys, and health checks. |
| **Metrics** | `prometheus-fastapi-instrumentator` | Exposes standard Prometheus metrics (`http_requests_total`, `http_request_duration_seconds`, in-progress requests). |
| **Logging** | Custom Single-Line JSON Formatter | Outputs structured JSON to `stdout` containing `timestamp`, `level`, `service`, `endpoint`, `file`, `line`, `message`, and `traceback`. |
| **Container Engine**| Docker & Docker Compose | Container resource limits (`mem_limit`, `cpus`), health checks, and automatic restart policies for AWS EC2. |

---

## 2. Directory Structure

```
test-application/
├── backend/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py              # Application factory, lifespan, CORS, middleware
│   │   ├── config.py            # Environment settings via Pydantic
│   │   ├── database.py          # SQLAlchemy engine, session maker, connection pool
│   │   ├── models.py            # Product, Order, OrderItem ORM models
│   │   ├── schemas.py           # Pydantic validation & serialization models
│   │   ├── seed.py              # 12 initial products seeder
│   │   ├── logging_config.py    # Single-line JSON formatter for Promtail / Loki
│   │   ├── chaos.py             # Stateful chaos engineering engine
│   │   └── routes/
│   │       ├── __init__.py
│   │       ├── products.py      # GET /api/products, GET /api/products/{id}
│   │       ├── orders.py        # POST /api/orders, GET /api/orders
│   │       ├── health.py        # GET /health (active PostgreSQL ping)
│   │       └── chaos.py         # POST /api/chaos/* (fault injection router)
│   ├── Dockerfile               # Multi-stage/lightweight Python 3.11 image
│   ├── requirements.txt         # Pinned production dependencies
│   └── .dockerignore
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx       # Header with live health indicator pill & search
│   │   │   ├── ProductCard.jsx  # Grid card with stock status & Add-to-Cart
│   │   │   ├── CartDrawer.jsx   # Slide-over cart drawer with quantity updates
│   │   │   ├── CheckoutModal.jsx# Checkout form submitting order to PostgreSQL
│   │   │   ├── OrdersModal.jsx  # Order history viewer
│   │   │   └── ChaosPanel.jsx   # Collapsible live fault injection panel
│   │   ├── context/
│   │   │   └── CartContext.jsx  # Cart state with localStorage persistence
│   │   ├── services/
│   │   │   └── api.js           # API client for storefront & chaos endpoints
│   │   ├── App.jsx              # Main catalog view with category filters
│   │   ├── main.jsx             # React entry point
│   │   └── index.css            # Tailwind directives
│   ├── nginx.conf               # Production Nginx reverse proxy configuration
│   ├── Dockerfile               # Multi-stage Vite build + Nginx Alpine
│   ├── package.json             # React 18, Vite, Tailwind CSS, Lucide
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── .dockerignore
├── docker-compose.yml           # Multi-container EC2 orchestration with resource limits
├── .env.example                 # Template environment variables
├── .env                         # Default active configuration
├── verify_chaos.sh              # Bash automated chaos test script
├── verify_chaos.ps1             # PowerShell automated chaos test script
├── test_app.py                  # Integration test suite
└── README.md                    # Deployment and operations manual
```

---

## 3. Quickstart & AWS EC2 Deployment

### Prerequisites on AWS EC2 (Ubuntu 22.04 / 24.04 or Amazon Linux 2023)
Install Docker and Docker Compose plugin:
```bash
# Update and install Docker
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2
sudo usermod -aG docker $USER
newgrp docker
```

### Launch the Application
```bash
# 1. Clone repository and navigate to directory
cd test-application

# 2. Copy environment file (pre-configured defaults ready to run)
cp .env.example .env

# 3. Build and run containers in detached mode
docker compose up --build -d

# 4. Verify containers are running and healthy
docker compose ps
```

Expected output:
```
NAME                 IMAGE                           COMMAND                  SERVICE              STATUS                    PORTS
ecommerce-db         postgres:15-alpine              "docker-entrypoint.s…"   ecommerce-db         Up (healthy)              0.0.0.0:5432->5432/tcp
ecommerce-backend    test-application-backend        "uvicorn app.main:ap…"   ecommerce-backend    Up (healthy)              0.0.0.0:8000->8000/tcp
ecommerce-frontend   test-application-frontend       "/docker-entrypoint.…"   ecommerce-frontend   Up (healthy)              0.0.0.0:80->80/tcp
```

Open your browser at `http://<EC2_PUBLIC_IP>` to access the storefront.

---

## 4. Container Inventory & Resource Limits

To ensure safe testing on small AWS EC2 instances (such as `t3.micro` or `t3.small`) and to enable realistic **cAdvisor** metrics, each container is bound to memory and CPU limits:

| Container Name | Service | Memory Limit | CPU Limit | Exposed Ports | Health Check Definition |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `ecommerce-db` | PostgreSQL 15 | `512MB` | `1.0` | `5432:5432` | `pg_isready -U postgres -d ecommerce` |
| `ecommerce-backend` | FastAPI App | `512MB` | `1.0` | `8000:8000` | `curl -f http://localhost:8000/health` |
| `ecommerce-frontend`| Nginx + React | `256MB` | `0.5` | `80:80` | `wget -q -O /dev/null http://localhost/` |

---

## 5. Core E-Commerce API Endpoints

### 1. Health Check
- **`GET /health`**
  - Actively queries PostgreSQL (`SELECT 1`).
  - Returns `200 OK` when healthy:
    ```json
    {
      "status": "HEALTHY",
      "timestamp": "2026-11-30T00:15:00.000Z",
      "service": "ecommerce-backend",
      "database": "CONNECTED",
      "details": {
        "environment": "production",
        "pool_status": "OK",
        "chaos_state": { "db_failure_active": false, "latency_ms": 0 }
      }
    }
    ```
  - Returns `503 Service Unavailable` when database is down or when chaos failure is simulated:
    ```json
    {
      "detail": {
        "status": "UNHEALTHY",
        "timestamp": "2026-11-30T00:15:30.000Z",
        "service": "ecommerce-backend",
        "database": "UNREACHABLE",
        "error": "psycopg2.OperationalError: connection to server at 'ecommerce-db' failed"
      }
    }
    ```

### 2. Products Catalog
- **`GET /api/products`**
  - Query parameters:
    - `category` (e.g. `Electronics`, `Apparel`, `Workspace`, `Accessories`)
    - `search` (searches product titles and descriptions)
  ```bash
  curl -s "http://localhost:8000/api/products?category=Electronics"
  ```
- **`GET /api/products/{id}`**
  ```bash
  curl -s "http://localhost:8000/api/products/1"
  ```

### 3. Orders Management
- **`POST /api/orders`**
  - Creates an order in PostgreSQL, validates stock, and decrements stock in a single transaction:
  ```bash
  curl -X POST http://localhost:8000/api/orders \
    -H "Content-Type: application/json" \
    -d '{
      "customer_name": "DevOps Engineer",
      "customer_email": "engineer@cloudscale.io",
      "shipping_address": "AWS Cloud DC, Rack 42, Pod A",
      "items": [
        {"product_id": 1, "quantity": 1},
        {"product_id": 2, "quantity": 2}
      ]
    }'
  ```
- **`GET /api/orders`**
  - Lists past orders with itemized breakdown and order totals.

---

## 6. Built-in Observability & Telemetry

### A. Prometheus Metrics (`/metrics`)
Metrics are exposed natively via `prometheus-fastapi-instrumentator` at `http://<HOST>:8000/metrics`.

Key exposed metrics for Grafana dashboards & alerting:
- `http_requests_total{handler="/api/products", method="GET", status="2xx"}`: HTTP request throughput and status code counters.
- `http_request_duration_seconds_bucket{le="0.5", ...}`: High-precision latency histogram for p50, p95, and p99 SLO monitoring.
- `http_requests_inprogress{handler="/api/orders"}`: Active concurrent requests.
- `process_cpu_seconds_total` & `process_resident_memory_bytes`: Python process resource footprint.

#### Prometheus Scrape Job Configuration (`prometheus.yml`):
```yaml
scrape_configs:
  - job_name: "ecommerce-backend"
    scrape_interval: 5s
    metrics_path: "/metrics"
    static_configs:
      - targets: ["<EC2_PRIVATE_OR_PUBLIC_IP>:8000"]
        labels:
          environment: "production"
          service: "ecommerce-backend"
```

### B. Structured Single-Line JSON Logging (Promtail & Loki Ready)
All application logs are formatted as single-line JSON strings to `stdout`.

#### Standard Request Log:
```json
{"timestamp": "2026-11-30T00:18:22.145Z", "level": "INFO", "service": "ecommerce-backend", "endpoint": "/api/orders", "file": "main.py", "line": 105, "message": "HTTP POST /api/orders - 201 (14.25ms)", "traceback": null, "method": "POST", "status_code": 201, "duration_ms": 14.25, "client_ip": "172.20.0.1"}
```

#### Incident Error Log (with Full Traceback):
```json
{"timestamp": "2026-11-30T00:19:04.912Z", "level": "ERROR", "service": "ecommerce-backend", "endpoint": "/api/chaos/db-failure", "file": "chaos.py", "line": 39, "message": "CRITICAL Database outage: Failed to establish connection to PostgreSQL primary instance.", "traceback": "Traceback (most recent call last):\n  File \"/app/app/chaos.py\", line 32, in inject_db_failure\n    raise psycopg2.OperationalError(\npsycopg2.OperationalError: could not connect to server: Connection refused\n\tIs the server running on host \"ecommerce-db\" (172.20.0.2) and accepting\n\tTCP/IP connections on port 5432?"}
```

#### Promtail Scrape Config (`promtail.yml`):
```yaml
scrape_configs:
  - job_name: "docker-logs"
    docker_sd_configs:
      - host: "unix:///var/run/docker.sock"
        refresh_interval: 5s
    relabel_configs:
      - source_labels: ["__meta_docker_container_name"]
        regex: "/(.*)"
        target_label: "container"
    pipeline_stages:
      - json:
          expressions:
            timestamp: timestamp
            level: level
            service: service
            endpoint: endpoint
            message: message
            traceback: traceback
      - labels:
          level:
          service:
          endpoint:
```

---

## 7. Fault Injection / Chaos Endpoints Reference

The application features a built-in Chaos Engineering engine that can be triggered via REST API or via the **interactive collapsible drawer in the web UI**.

| Fault | Endpoint | Method | Impact | Intended Alert / Telemetry Target |
| :--- | :--- | :--- | :--- | :--- |
| **Simulated DB Outage** | `/api/chaos/db-failure` | `POST` | Forces HTTP 503, sets persistent DB failure state on `/health` and catalog, logs PostgreSQL socket connection refused traceback. | Loki error logs & AI RCA; Prometheus `probe_success == 0` or 5xx spike alert. |
| **Unhandled Exception** | `/api/chaos/http-500` | `POST` | Throws an unhandled runtime error with multi-frame Python stack trace. | Loki unhandled exception query; HTTP 5xx rate alerts. |
| **CPU Saturation** | `/api/chaos/cpu-spike?seconds=30` | `POST` | Spawns worker threads performing matrix/math loops at 100% core saturation. | cAdvisor `container_cpu_usage_seconds_total` > 85% alert. |
| **Memory Pressure** | `/api/chaos/memory-spike?mb=200` | `POST` | Allocates byte arrays into heap memory buffer. | cAdvisor `container_memory_usage_bytes` threshold / OOMKilled monitoring. |
| **Latency Injection** | `/api/chaos/latency?ms=3000` | `POST` | Injects artificial delay into `/api/products` and `/api/orders`. | Prometheus `http_request_duration_seconds{quantile="0.99"} > 2.0` SLO alert. |
| **Reset Baseline** | `/api/chaos/reset` | `POST` | Clears all faults, stops CPU threads, frees RAM buffer (`gc.collect()`), and restores DB connectivity. | Clears alerts, validates automated incident recovery. |

### Curl Chaos Recipes

```bash
# 1. Simulate Database Outage (returns 503 and logs psycopg2 error)
curl -X POST http://localhost:8000/api/chaos/db-failure

# 2. Verify /health actively reports degraded status (503)
curl -i http://localhost:8000/health

# 3. Trigger Unhandled 500 Application Error
curl -X POST http://localhost:8000/api/chaos/http-500

# 4. Saturate CPU for 45 seconds (test cAdvisor alerts)
curl -X POST "http://localhost:8000/api/chaos/cpu-spike?seconds=45"

# 5. Allocate 250MB RAM into container heap
curl -X POST "http://localhost:8000/api/chaos/memory-spike?mb=250"

# 6. Inject 3500ms latency to all product and order requests
curl -X POST "http://localhost:8000/api/chaos/latency?ms=3500"

# 7. Check active chaos engine status
curl http://localhost:8000/api/chaos/status

# 8. Reset all faults back to baseline
curl -X POST http://localhost:8000/api/chaos/reset
```

---

## 8. AI Incident Analysis & Root Cause Analysis (RCA) Integration

When an incident triggers in Prometheus/Grafana, the incident response automation or AI Agent queries Loki for the incident window.

### Example AI Analysis Workflow:
1. **Alert Triggered:** `HighDatabaseErrorRate5xx` fires from Prometheus.
2. **Log Fetch:** The AI agent queries Loki:
   ```logql
   {service="ecommerce-backend", level="ERROR"} | json
   ```
3. **Structured Ingestion:** The AI parses:
   - `service`: `ecommerce-backend`
   - `endpoint`: `/api/chaos/db-failure` (or `/api/orders`)
   - `file`: `chaos.py` / `database.py`
   - `line`: `39`
   - `traceback`: `psycopg2.OperationalError: could not connect to server: Connection refused`
4. **AI RCA Output:**
   > **Root Cause Identified:** The backend application cannot establish a TCP socket connection to PostgreSQL at `ecommerce-db:5432`.
   > **Recommended Remediation:**
   > 1. Check PostgreSQL container health: `docker compose ps ecommerce-db`
   > 2. Verify network connectivity between `ecommerce-backend` and `ecommerce-db`.
   > 3. Check for OOM terminations on database container: `docker inspect ecommerce-db --format '{{.State.OOMKilled}}'`

---

## 9. Automated Verification Script

Run the automated test script to verify all endpoints and chaos mechanics:

```bash
# On Linux / macOS / EC2
chmod +x verify_chaos.sh
./verify_chaos.sh http://localhost:8000

# On Windows PowerShell
./verify_chaos.ps1 -BaseUrl "http://localhost:8000"
```

---

## 10. Operational Cheat Sheet

```bash
# View real-time JSON logs across all services
docker compose logs -f

# View only backend application logs
docker compose logs -f ecommerce-backend

# Restart only the backend container
docker compose restart ecommerce-backend

# Check container resource usage (live CPU % and RAM MB)
docker stats ecommerce-frontend ecommerce-backend ecommerce-db

# Re-seed database by clearing the volume
docker compose down -v && docker compose up --build -d
```
