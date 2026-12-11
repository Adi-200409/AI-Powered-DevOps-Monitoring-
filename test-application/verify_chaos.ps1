# ==============================================================================
# CloudCommerce - Automated Chaos Engineering & Observability Verification Script (PowerShell)
# ==============================================================================
param(
    [string]$BaseUrl = "http://localhost:8000"
)

Write-Host "======================================================================" -ForegroundColor Cyan
Write-Host " Target API Gateway: $BaseUrl" -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan

function Invoke-Probe {
    param(
        [string]$Step,
        [string]$Description,
        [string]$Uri,
        [string]$Method = "GET"
    )
    Write-Host "`n[$Step] $Description ($Uri)..." -ForegroundColor Yellow
    try {
        $response = Invoke-RestMethod -Uri "$BaseUrl$Uri" -Method $Method -ErrorAction Stop
        Write-Host "Status: 200 OK" -ForegroundColor Green
        Write-Host ($response | ConvertTo-Json -Depth 3 -Compress) -ForegroundColor Gray
    } catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status: $statusCode ($($_.Exception.Message))" -ForegroundColor Red
    }
}

Invoke-Probe -Step "1/8" -Description "Verifying System Health Check" -Uri "/health"
Invoke-Probe -Step "2/8" -Description "Fetching Products Catalog" -Uri "/api/products"
Invoke-Probe -Step "3/8" -Description "Injecting Latency Delay (+2000ms)" -Uri "/api/chaos/latency?ms=2000" -Method "POST"
Invoke-Probe -Step "4/8" -Description "Allocating RAM Buffer (+150MB)" -Uri "/api/chaos/memory-spike?mb=150" -Method "POST"
Invoke-Probe -Step "5/8" -Description "Triggering CPU Saturation (10s)" -Uri "/api/chaos/cpu-spike?seconds=10" -Method "POST"
Invoke-Probe -Step "6/8" -Description "Triggering Simulated Database Outage (503)" -Uri "/api/chaos/db-failure" -Method "POST"
Invoke-Probe -Step "7/8" -Description "Verifying Health Check during Outage" -Uri "/health"
Invoke-Probe -Step "8/8" -Description "Recovering System Baseline" -Uri "/api/chaos/reset" -Method "POST"
Invoke-Probe -Step "Post" -Description "Verifying Health Check after Recovery" -Uri "/health"

Write-Host "`n======================================================================" -ForegroundColor Cyan
Write-Host " Verification Completed." -ForegroundColor Cyan
Write-Host "======================================================================" -ForegroundColor Cyan
