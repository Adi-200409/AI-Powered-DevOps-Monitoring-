import React, { useEffect, useState } from 'react';
import { X, Package, Calendar, User, DollarSign, RefreshCw, AlertCircle } from 'lucide-react';
import { fetchOrders } from '../services/api';

export default function OrdersModal({ isOpen, onClose }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrders();
      setOrders(data);
    } catch (err) {
      setError(err.message || 'Failed to fetch order history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadOrders();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-center justify-center p-4 text-center">
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity"
          onClick={onClose}
        />

        <div className="relative w-full max-w-2xl transform overflow-hidden rounded-2xl bg-white p-6 text-left shadow-2xl transition-all border border-slate-100 flex flex-col max-h-[85vh]">
          
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Package className="h-5 w-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">Order History (PostgreSQL)</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={loadOrders}
                disabled={loading}
                title="Refresh orders"
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-sky-600' : ''}`} />
              </button>
              <button
                onClick={onClose}
                className="text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto py-4 space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
                <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {loading && orders.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-sky-500" />
                <p className="text-xs">Querying PostgreSQL orders table...</p>
              </div>
            ) : orders.length === 0 ? (
              <div className="py-12 text-center text-slate-400">
                <Package className="h-10 w-10 mx-auto mb-2 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">No orders recorded yet</p>
                <p className="text-xs text-slate-400 mt-1">Place an order to see it logged in the database.</p>
              </div>
            ) : (
              orders.map((order) => (
                <div
                  key={order.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-slate-50 transition-colors space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                        #{order.id}
                      </span>
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {order.created_at ? new Date(order.created_at).toLocaleString() : 'Just now'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider bg-emerald-100 text-emerald-800 rounded-full border border-emerald-200">
                        {order.status}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        ${parseFloat(order.total_amount).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    <span>{order.customer_name}</span>
                    <span className="text-slate-400">({order.customer_email})</span>
                  </div>

                  {/* Items breakdown */}
                  <div className="bg-white rounded-lg p-2.5 border border-slate-200/80 text-xs divide-y divide-slate-100">
                    {order.items?.map((item) => (
                      <div key={item.id} className="py-1.5 flex justify-between items-center">
                        <span className="font-medium text-slate-800 line-clamp-1">
                          {item.product_name} <span className="text-slate-400">×{item.quantity}</span>
                        </span>
                        <span className="text-slate-600 font-mono">
                          ${parseFloat(item.total_price).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
