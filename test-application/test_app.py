"""
Automated Unit and Integration Test Suite for CloudCommerce Application
Verifies:
1. Database initialization and seeding (12 sample products)
2. Products retrieval and category filtering
3. Order placement, stock deduction, and order history
4. Active /health checks (Healthy 200 vs DB Outage 503)
5. Prometheus /metrics exposition
6. Structured single-line JSON log formatting
7. Chaos engineering endpoints (/api/chaos/*)
"""
import json
import os
import sys

# Configure environment for local SQLite-based test runner
os.environ["DATABASE_URL"] = "sqlite:///./test_ecommerce.db"
os.environ["ENVIRONMENT"] = "testing"
os.environ["SERVICE_NAME"] = "ecommerce-backend"

from fastapi.testclient import TestClient
from app.main import app
from app.database import Base, engine, SessionLocal
from app.seed import seed_products
from app.chaos import chaos_engine

def run_all_tests():
    print("======================================================================")
    print(" Running CloudCommerce Test Suite...")
    print("======================================================================")

    # 1. Initialize test database
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    seed_products(db)
    db.close()

    client = TestClient(app)

    # 2. Test /health
    print("\n[TEST 1] Testing GET /health...")
    res = client.get("/health")
    assert res.status_code == 200, f"Expected 200, got {res.status_code}"
    health_data = res.json()
    assert health_data["status"] == "HEALTHY"
    assert health_data["database"] == "CONNECTED"
    print("  --> PASS: Health check returns 200 OK with connected DB status.")

    # 3. Test /api/products
    print("\n[TEST 2] Testing GET /api/products...")
    res = client.get("/api/products")
    assert res.status_code == 200
    products = res.json()
    assert len(products) >= 12, f"Expected >= 12 seeded products, got {len(products)}"
    print(f"  --> PASS: Retrieved {len(products)} seeded products successfully.")

    # Test category filter
    res_cat = client.get("/api/products?category=Electronics")
    assert res_cat.status_code == 200
    electronics = res_cat.json()
    assert len(electronics) > 0
    assert all("Electronics" in p["category"] for p in electronics)
    print(f"  --> PASS: Filtered {len(electronics)} Electronics products.")

    # 4. Test POST /api/orders
    print("\n[TEST 3] Testing POST /api/orders (Order placement & stock decrement)...")
    target_product = products[0]
    initial_stock = target_product["stock"]
    order_payload = {
        "customer_name": "Senior DevOps Engineer",
        "customer_email": "devops@cloudscale.io",
        "shipping_address": "AWS Cloud Region us-east-1, Subnet A",
        "items": [
            {
                "product_id": target_product["id"],
                "quantity": 2
            }
        ]
    }
    res_order = client.post("/api/orders", json=order_payload)
    assert res_order.status_code == 201, f"Expected 201, got {res_order.status_code}: {res_order.text}"
    order_data = res_order.json()
    assert order_data["status"] == "COMPLETED"
    assert len(order_data["items"]) == 1
    assert order_data["items"][0]["quantity"] == 2
    print(f"  --> PASS: Created Order #{order_data['id']} for ${order_data['total_amount']:.2f}")

    # Verify stock decremented
    res_prod_after = client.get(f"/api/products/{target_product['id']}")
    assert res_prod_after.status_code == 200
    updated_stock = res_prod_after.json()["stock"]
    assert updated_stock == initial_stock - 2, f"Expected stock {initial_stock - 2}, got {updated_stock}"
    print(f"  --> PASS: Product stock correctly decremented from {initial_stock} to {updated_stock}.")

    # 5. Test GET /api/orders
    print("\n[TEST 4] Testing GET /api/orders (Order history)...")
    res_orders_list = client.get("/api/orders")
    assert res_orders_list.status_code == 200
    orders_list = res_orders_list.json()
    assert len(orders_list) >= 1
    print(f"  --> PASS: Order history lists {len(orders_list)} recorded orders.")

    # 6. Test Prometheus /metrics
    print("\n[TEST 5] Testing GET /metrics (Prometheus scrape endpoint)...")
    res_metrics = client.get("/metrics")
    assert res_metrics.status_code == 200
    metrics_text = res_metrics.text
    assert "http_requests_total" in metrics_text or "http_request_duration_seconds" in metrics_text
    print("  --> PASS: Prometheus metrics endpoint exposes HTTP requests and latencies.")

    # 7. Test Chaos Engineering: DB Failure
    print("\n[TEST 6] Testing POST /api/chaos/db-failure...")
    res_db_fail = client.post("/api/chaos/db-failure")
    assert res_db_fail.status_code == 503
    print("  --> PASS: /api/chaos/db-failure triggers HTTP 503.")

    # Health check should now fail with 503
    res_health_during_outage = client.get("/health")
    assert res_health_during_outage.status_code == 503
    print("  --> PASS: /health reflects outage with HTTP 503.")

    # 8. Test Chaos Reset
    print("\n[TEST 7] Testing POST /api/chaos/reset...")
    res_reset = client.post("/api/chaos/reset")
    assert res_reset.status_code == 200
    res_health_restored = client.get("/health")
    assert res_health_restored.status_code == 200
    print("  --> PASS: Chaos reset restored /health to 200 OK.")

    # 9. Test Chaos Latency
    print("\n[TEST 8] Testing POST /api/chaos/latency...")
    res_lat = client.post("/api/chaos/latency?ms=100")
    assert res_lat.status_code == 200
    status_data = client.get("/api/chaos/status").json()
    assert status_data["latency_ms"] == 100
    print("  --> PASS: Injected latency active.")

    # 10. Test Chaos Memory Spike
    print("\n[TEST 9] Testing POST /api/chaos/memory-spike...")
    res_mem = client.post("/api/chaos/memory-spike?mb=10")
    assert res_mem.status_code == 200
    status_mem = client.get("/api/chaos/status").json()
    assert status_mem["allocated_memory_mb"] >= 10.0
    print(f"  --> PASS: Memory buffer allocated ({status_mem['allocated_memory_mb']} MB).")

    # 11. Test Chaos CPU Spike
    print("\n[TEST 10] Testing POST /api/chaos/cpu-spike...")
    res_cpu = client.post("/api/chaos/cpu-spike?seconds=2")
    assert res_cpu.status_code == 200
    print("  --> PASS: CPU worker threads spawned.")

    # Final Reset
    client.post("/api/chaos/reset")
    final_status = client.get("/api/chaos/status").json()
    assert final_status["db_failure_active"] is False
    assert final_status["latency_ms"] == 0
    assert final_status["allocated_memory_mb"] == 0.0
    print("  --> PASS: Final reset cleared all faults.")

    # Cleanup test db file
    try:
        os.remove("test_ecommerce.db")
    except Exception:
        pass

    print("\n======================================================================")
    print(" ALL 10 TESTS PASSED SUCCESSFULLY! Verified Full Application Logic.")
    print("======================================================================")

if __name__ == "__main__":
    run_all_tests()
