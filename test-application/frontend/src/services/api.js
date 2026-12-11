const API_BASE = ''; // Uses relative path (proxied by Vite in dev and Nginx in prod)

export async function fetchProducts(category = null, search = null) {
  const params = new URLSearchParams();
  if (category && category !== 'All') params.append('category', category);
  if (search && search.trim()) params.append('search', search.trim());
  
  const url = `${API_BASE}/api/products${params.toString() ? `?${params.toString()}` : ''}`;
  const response = await fetch(url);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to fetch products (${response.status})`);
  }
  return response.json();
}

export async function fetchProduct(id) {
  const response = await fetch(`${API_BASE}/api/products/${id}`);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Product ${id} not found (${response.status})`);
  }
  return response.json();
}

export async function createOrder(orderData) {
  const response = await fetch(`${API_BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderData),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Order placement failed (${response.status})`);
  }
  return response.json();
}

export async function fetchOrders() {
  const response = await fetch(`${API_BASE}/api/orders`);
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.detail || `Failed to fetch order history (${response.status})`);
  }
  return response.json();
}

export async function fetchHealth() {
  const response = await fetch(`${API_BASE}/health`);
  const data = await response.json().catch(() => ({ status: 'UNREACHABLE' }));
  return { ok: response.ok, status: response.status, data };
}

// --- Chaos Engineering API Calls ---
export async function fetchChaosStatus() {
  const res = await fetch(`${API_BASE}/api/chaos/status`);
  if (!res.ok) throw new Error('Failed to retrieve chaos status');
  return res.json();
}

export async function triggerChaosDbFailure() {
  const res = await fetch(`${API_BASE}/api/chaos/db-failure`, { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function triggerChaosHttp500() {
  const res = await fetch(`${API_BASE}/api/chaos/http-500`, { method: 'POST' });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export async function triggerChaosCpuSpike(seconds = 30) {
  const res = await fetch(`${API_BASE}/api/chaos/cpu-spike?seconds=${seconds}`, { method: 'POST' });
  return res.json();
}

export async function triggerChaosMemorySpike(mb = 200) {
  const res = await fetch(`${API_BASE}/api/chaos/memory-spike?mb=${mb}`, { method: 'POST' });
  return res.json();
}

export async function triggerChaosLatency(ms = 3000) {
  const res = await fetch(`${API_BASE}/api/chaos/latency?ms=${ms}`, { method: 'POST' });
  return res.json();
}

export async function resetChaos() {
  const res = await fetch(`${API_BASE}/api/chaos/reset`, { method: 'POST' });
  return res.json();
}
