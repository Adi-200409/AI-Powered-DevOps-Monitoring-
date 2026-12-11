import React, { useState, useEffect } from 'react';
import {
  CartProvider,
  useCart,
} from './context/CartContext';
import Navbar from './components/Navbar';
import ProductCard from './components/ProductCard';
import CartDrawer from './components/CartDrawer';
import CheckoutModal from './components/CheckoutModal';
import OrdersModal from './components/OrdersModal';
import ChaosPanel from './components/ChaosPanel';
import { fetchProducts } from './services/api';
import {
  Layers,
  Activity,
  Server,
  Terminal,
  RefreshCw,
  AlertOctagon,
  Sparkles,
  BarChart3,
  Cpu,
} from 'lucide-react';

const CATEGORIES = ['All', 'Electronics', 'Apparel', 'Accessories', 'Workspace'];

function Storefront() {
  const [products, setProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals state
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProducts(selectedCategory, searchTerm);
      setProducts(data);
    } catch (err) {
      setError(err.message || 'Failed to load catalog');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCatalog();
    }, 200);
    return () => clearTimeout(timer);
  }, [selectedCategory, searchTerm]);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 pb-24">
      {/* Navbar */}
      <Navbar
        searchTerm={searchTerm}
        setSearchTerm={setSearchTerm}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenOrders={() => setIsOrdersOpen(true)}
      />

      {/* Hero Announcement & Architecture Banner */}
      <section className="bg-gradient-to-b from-white to-slate-50 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700 border border-sky-200 mb-3">
                <Sparkles className="h-3.5 w-3.5" />
                <span>AWS EC2 & DevOps Observability Sandbox</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight">
                Enterprise Cloud Storefront & Incident Simulation
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-slate-600 leading-relaxed">
                A Dockerized full-stack application (React + FastAPI + PostgreSQL 15) equipped with native Prometheus instrumentation, structured single-line JSON logging for Promtail/Loki, and a fault-injection engine for AI-assisted root cause analysis.
              </p>
            </div>

            {/* Quick telemetry badges */}
            <div className="flex flex-wrap lg:flex-col gap-2.5 w-full lg:w-auto">
              <div className="flex items-center gap-2.5 px-3.5 py-2 bg-white rounded-xl border border-slate-200 shadow-sm text-xs font-medium text-slate-700">
                <BarChart3 className="h-4 w-4 text-sky-600" />
                <span>Prometheus Metrics:</span>
                <a
                  href="/metrics"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-sky-600 hover:underline font-bold"
                >
                  /metrics
                </a>
              </div>

              <div className="flex items-center gap-2.5 px-3.5 py-2 bg-white rounded-xl border border-slate-200 shadow-sm text-xs font-medium text-slate-700">
                <Activity className="h-4 w-4 text-emerald-600" />
                <span>Postgres Health Check:</span>
                <a
                  href="/health"
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-emerald-600 hover:underline font-bold"
                >
                  /health
                </a>
              </div>

              <div className="flex items-center gap-2.5 px-3.5 py-2 bg-white rounded-xl border border-slate-200 shadow-sm text-xs font-medium text-slate-700">
                <Terminal className="h-4 w-4 text-indigo-600" />
                <span>JSON Logs:</span>
                <span className="font-mono text-slate-500">stdout &rarr; Promtail</span>
              </div>
            </div>
          </div>

          {/* Category Tabs & Filter Bar */}
          <div className="mt-8 pt-6 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-4 py-2 text-xs font-semibold rounded-xl transition-all ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white shadow-md shadow-slate-900/20'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <button
                onClick={loadCatalog}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 font-medium transition-colors"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-sky-600' : ''}`} />
                <span>Reload</span>
              </button>
              <span>Showing {products.length} products</span>
            </div>
          </div>
        </div>
      </section>

      {/* Main Catalog View */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-1 w-full">
        {error ? (
          <div className="my-10 p-6 bg-rose-50 border border-rose-200 rounded-2xl max-w-xl mx-auto text-center space-y-3">
            <div className="h-12 w-12 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <AlertOctagon className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-rose-900">Database Connection Interrupted</h3>
            <p className="text-xs text-rose-700 leading-relaxed font-mono">
              {error}
            </p>
            <p className="text-[11px] text-slate-500">
              (If you triggered a simulated DB outage via the Chaos Panel below, this is expected behavior for testing alerts.)
            </p>
            <button
              onClick={loadCatalog}
              className="mt-2 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-xl shadow-sm transition-all"
            >
              Retry Connection
            </button>
          </div>
        ) : loading && products.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 animate-pulse">
                <div className="aspect-[4/3] bg-slate-200 rounded-xl" />
                <div className="h-4 bg-slate-200 rounded w-3/4" />
                <div className="h-3 bg-slate-100 rounded w-full" />
                <div className="h-8 bg-slate-200 rounded-xl mt-4" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="py-20 text-center text-slate-400">
            <Layers className="h-12 w-12 mx-auto mb-3 text-slate-300" />
            <p className="text-base font-semibold text-slate-700">No products matched your search</p>
            <p className="text-xs text-slate-400 mt-1">Try clearing filters or search term.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </main>

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        onOpenCheckout={() => setIsCheckoutOpen(true)}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        onClose={() => setIsCheckoutOpen(false)}
        onOrderSuccess={() => {
          loadCatalog(); // Refresh stock counts in UI
        }}
      />

      {/* Orders History Modal */}
      <OrdersModal
        isOpen={isOrdersOpen}
        onClose={() => setIsOrdersOpen(false)}
      />

      {/* Persistent Collapsible Chaos Engineering Bottom Bar */}
      <ChaosPanel />
    </div>
  );
}

export default function App() {
  return (
    <CartProvider>
      <Storefront />
    </CartProvider>
  );
}
