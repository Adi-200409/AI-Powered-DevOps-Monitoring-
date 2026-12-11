#!/usr/bin/env bash
# ==============================================================================
# CloudCommerce - Automated Chaos Engineering & Observability Verification Script
# ==============================================================================

BASE_URL="${1:-http://localhost:8000}"
echo "======================================================================"
echo " Target API Gateway: ${BASE_URL}"
echo "======================================================================"

echo -e "\n[1/8] Verifying Health Check (/health)..."
curl -s -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/health"

echo -e "\n[2/8] Scraping Prometheus Metrics sample (/metrics)..."
curl -s "${BASE_URL}/metrics" | grep -E "(http_requests_total|http_request_duration_seconds_count|process_cpu_seconds_total)" | head -n 10

echo -e "\n[3/8] Fetching Products Catalog (/api/products)..."
curl -s "${BASE_URL}/api/products" | head -c 300
echo -e "\n..."

echo -e "\n[4/8] Triggering Latency Chaos (+2000ms)..."
curl -s -X POST -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/api/chaos/latency?ms=2000"

echo -e "\n[5/8] Triggering Memory Pressure (+150MB)..."
curl -s -X POST -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/api/chaos/memory-spike?mb=150"

echo -e "\n[6/8] Triggering CPU Spike (10 seconds)..."
curl -s -X POST -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/api/chaos/cpu-spike?seconds=10"

echo -e "\n[7/8] Triggering Database Failure (HTTP 503 Outage Simulation)..."
curl -s -X POST -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/api/chaos/db-failure"

echo -e "\n[7b/8] Verifying Health Check during DB Outage..."
curl -s -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/health"

echo -e "\n[8/8] Resetting All Chaos States to Normal..."
curl -s -X POST -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/api/chaos/reset"

echo -e "\n[8b/8] Verifying Health Check after Reset..."
curl -s -w "\nHTTP Status: %{http_code}\n" "${BASE_URL}/health"

echo -e "\n======================================================================"
echo " All Chaos Verification Tests Completed."
echo "======================================================================"
