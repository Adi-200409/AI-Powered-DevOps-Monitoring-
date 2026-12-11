import React, { useState } from 'react';
import { X, CheckCircle, AlertTriangle, Loader2, CreditCard } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { createOrder } from '../services/api';

export default function CheckoutModal({ isOpen, onClose, onOrderSuccess }) {
  const { items, totalPrice, clearCart } = useCart();
  const [formData, setFormData] = useState({
    name: 'DevOps Demo User',
    email: 'devops.engineer@cloudscale.io',
    address: 'AWS EC2 Instance us-east-1, Subnet-01a, Node 42',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [successOrder, setSuccessOrder] = useState(null);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const payload = {
      customer_name: formData.name,
      customer_email: formData.email,
      shipping_address: formData.address,
      items: items.map((i) => ({
        product_id: i.product.id,
        quantity: i.quantity,
      })),
    };

    try {
      const order = await createOrder(payload);
      setSuccessOrder(order);
      clearCart();
      if (onOrderSuccess) onOrderSuccess(order);
    } catch (err) {
      setError(err.message || 'Failed to place order. Check server logs.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setSuccessOrder(null);
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-center justify-center p-4 text-center">
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm transition-opacity"
          onClick={handleClose}
        />

        <div className="relative w-full max-w-lg transform overflow-hidden rounded-2xl bg-white p-6 text-left shadow-2xl transition-all border border-slate-100">
          
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-sky-600" />
              <h3 className="text-lg font-bold text-slate-900">
                {successOrder ? 'Order Confirmed!' : 'Express Checkout'}
              </h3>
            </div>
            <button
              onClick={handleClose}
              className="text-slate-400 hover:text-slate-600 rounded-lg p-1 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Success State */}
          {successOrder ? (
            <div className="py-6 text-center space-y-4">
              <div className="mx-auto w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                <CheckCircle className="h-8 w-8" />
              </div>
              <div>
                <h4 className="text-xl font-bold text-slate-900">Thank you for your order!</h4>
                <p className="text-sm text-slate-500 mt-1">
                  Order <span className="font-mono font-semibold text-sky-600">#{successOrder.id}</span> has been written to PostgreSQL.
                </p>
                <div className="mt-4 p-3 bg-slate-50 rounded-xl text-xs text-slate-600 inline-block text-left">
                  <p><strong>Customer:</strong> {successOrder.customer_name} ({successOrder.customer_email})</p>
                  <p><strong>Total Billed:</strong> ${parseFloat(successOrder.total_amount).toFixed(2)}</p>
                  <p><strong>Status:</strong> {successOrder.status}</p>
                </div>
              </div>
              <button
                onClick={handleClose}
                className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-xl transition-all"
              >
                Back to Store
              </button>
            </div>
          ) : (
            /* Checkout Form */
            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800 animate-shake">
                  <AlertTriangle className="h-4 w-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Transaction Failed:</span> {error}
                    <p className="mt-1 text-[11px] text-rose-600">
                      If testing fault injection, inspect the application container logs for the incident traceback.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Shipping Destination
                </label>
                <textarea
                  required
                  rows="2"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500 focus:bg-white resize-none"
                />
              </div>

              {/* Summary line */}
              <div className="p-3 bg-slate-50 rounded-xl flex justify-between items-center text-sm border border-slate-100">
                <span className="text-slate-600 text-xs">
                  {items.length} unique items ({items.reduce((acc, i) => acc + i.quantity, 0)} total)
                </span>
                <span className="font-bold text-slate-900">
                  Total: ${totalPrice.toFixed(2)}
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2 py-3 bg-sky-600 hover:bg-sky-700 disabled:bg-sky-400 text-white font-semibold rounded-xl shadow-md shadow-sky-600/30 transition-all active:scale-[0.99]"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Writing Order to PostgreSQL...</span>
                    </>
                  ) : (
                    <span>Complete Purchase (${totalPrice.toFixed(2)})</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
