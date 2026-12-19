import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../store/authStore';
import { Wallet as WalletIcon, Plus, CreditCard, History, ArrowUpRight, ArrowDownLeft, Trash2, ShieldCheck } from 'lucide-react';
import { userService, paymentService } from '../services/api';
import { websocketService } from '../services/websocket';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function Wallet() {
  const { user, checkAuth } = useAuthStore();
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [showAddMoney, setShowAddMoney] = useState(false);
  const [amountToAdd, setAmountToAdd] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

  const loadWalletData = useCallback(async () => {
    if (!user) return;
    setBalance(user.wallet_balance || 0);
    try {
      const [methods, entries] = await Promise.all([
        userService.getPaymentMethods().catch(() => []),
        paymentService.getWalletEntries().catch(() => []),
      ]);
      setPaymentMethods(methods);
      if (entries.length > 0) {
        setTransactions(
          entries.map((e) => ({
            id: e.id,
            description: e.description,
            date: e.created_at,
            amount: Math.abs(e.amount),
            type: e.amount >= 0 ? 'credit' : 'debit',
          }))
        );
      } else {
        const legacy = await userService.getTransactions().catch(() => []);
        setTransactions(legacy.map((tx) => ({ ...tx, date: tx.created_at })));
      }
    } catch (err) {
      console.error('Failed to load wallet data:', err);
    }
  }, [user]);

  useEffect(() => {
    loadWalletData();
  }, [loadWalletData]);

  // Listen for real-time webhook wallet credit event
  useEffect(() => {
    const onCredited = async (msg) => {
      if (typeof msg.balance === 'number') setBalance(msg.balance);
      setStatusMsg({
        type: 'success',
        text: `₹${Number(msg.amount || 0).toFixed(2)} credited via verified payment webhook.`,
      });
      try {
        await checkAuth();
      } catch (_) {}
      loadWalletData();
    };
    websocketService.addListener('wallet_credited', onCredited);
    return () => websocketService.removeListener('wallet_credited', onCredited);
  }, [checkAuth, loadWalletData]);

  const handleAddMoney = async (e) => {
    e.preventDefault();
    setStatusMsg({ type: '', text: '' });
    const amount = parseFloat(amountToAdd);
    if (isNaN(amount) || amount < 11 || amount > 10000) {
      setStatusMsg({ type: 'error', text: 'Enter an amount between ₹11 and ₹10,000.' });
      return;
    }

    setLoading(true);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        setStatusMsg({ type: 'error', text: 'Could not load Razorpay Checkout SDK.' });
        return;
      }

      const order = await paymentService.createWalletOrder(amount);
      const rzp = new window.Razorpay({
        key: order.key_id,
        amount: order.amount_paise,
        currency: order.currency,
        name: 'Voyago',
        description: 'Wallet Top-up',
        order_id: order.razorpay_order_id,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.phone || '',
        },
        theme: { color: '#eab308' },
        handler: () => {
          setShowAddMoney(false);
          setAmountToAdd('');
          setStatusMsg({
            type: 'success',
            text: 'Payment submitted! Your balance updates automatically once verified by our payment webhook.',
          });
        },
      });
      rzp.on('payment.failed', (resp) => {
        setStatusMsg({
          type: 'error',
          text: resp?.error?.description || 'Payment failed. No amount was deducted.',
        });
      });
      rzp.open();
    } catch (error) {
      const detail = error.response?.data?.detail;
      setStatusMsg({
        type: 'error',
        text: typeof detail === 'string' ? detail : 'Payment gateway unavailable. Configure Razorpay test keys in backend.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteMethod = async (methodId) => {
    if (!window.confirm('Remove this saved payment method?')) return;
    try {
      await userService.deletePaymentMethod(methodId);
      setPaymentMethods((prev) => prev.filter((m) => m.id !== methodId));
    } catch (error) {
      console.error('Failed to delete payment method:', error);
      setStatusMsg({ type: 'error', text: 'Failed to remove payment method.' });
    }
  };

  const isRider = user?.role === 'rider' || user?.role?.value === 'rider';

  return (
    <div className="min-h-screen bg-black text-white p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <h1 className="text-3xl font-bold">Wallet</h1>
          <div className="flex items-center text-xs text-green-400 bg-green-900/20 border border-green-500/30 px-3 py-1.5 rounded-full">
            <ShieldCheck className="w-4 h-4 mr-1.5" />
            Secured by Razorpay (PCI-DSS SAQ-A)
          </div>
        </div>

        {statusMsg.text && (
          <div
            className={`mb-6 px-4 py-3 rounded-lg border text-sm ${
              statusMsg.type === 'success'
                ? 'bg-green-900/30 border-green-500/40 text-green-300'
                : 'bg-red-900/30 border-red-500/40 text-red-300'
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="col-span-1">
            <div className="card bg-gradient-to-br from-primary-600 to-primary-800 text-white p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-medium opacity-90">Total Balance</h2>
                <WalletIcon className="w-6 h-6 opacity-75" />
              </div>
              <div className="text-4xl font-bold mb-6">₹{Number(balance).toFixed(2)}</div>

              {isRider ? (
                <button
                  onClick={() => setShowAddMoney(true)}
                  className="w-full bg-white text-primary-700 py-2 rounded-lg font-bold hover:bg-gray-100 transition-colors flex items-center justify-center"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Money (UPI / Card)
                </button>
              ) : (
                <div className="text-sm opacity-75 mt-2">
                  Earnings from completed rides are automatically credited here.
                </div>
              )}
            </div>

            <div className="mt-6">
              <h3 className="font-bold text-gray-300 mb-3 flex items-center">
                <CreditCard className="w-5 h-5 mr-2" />
                Saved Payment Methods
              </h3>
              <p className="text-xs text-gray-500 mb-3">
                Voyago never stores card numbers or CVV. Payment tokens are vaulted securely by Razorpay.
              </p>
              <div className="space-y-3">
                {paymentMethods.length === 0 ? (
                  <div className="text-sm text-gray-500 bg-dark-800 border border-dark-700 rounded-lg p-4">
                    No saved tokens yet. Pay via UPI, card, or wallet directly inside Razorpay Checkout.
                  </div>
                ) : (
                  paymentMethods.map((pm) => (
                    <div
                      key={pm.id}
                      className="card p-4 flex items-center justify-between bg-dark-800 border-dark-700 group"
                    >
                      <div className="flex items-center">
                        <div className="px-2 py-1 bg-blue-600 rounded mr-3 text-[10px] font-bold uppercase">
                          {pm.card_brand || pm.method_type}
                        </div>
                        <span className="font-medium text-white">
                          {pm.last4 ? `•••• ${pm.last4}` : pm.method_type.toUpperCase()}
                        </span>
                      </div>
                      <button
                        onClick={() => handleDeleteMethod(pm.id)}
                        className="text-red-500 hover:text-red-400 transition-opacity"
                        title="Remove payment method"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="col-span-2">
            <div className="card p-6">
              <h3 className="text-xl font-bold mb-6 flex items-center">
                <History className="w-5 h-5 mr-2" />
                Ledger & Transactions
              </h3>

              {transactions.length === 0 ? (
                <div className="text-gray-500 text-sm py-8 text-center">
                  No wallet transactions yet.
                </div>
              ) : (
                <div className="space-y-4">
                  {transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between p-3 hover:bg-dark-700 rounded-lg transition-colors"
                    >
                      <div className="flex items-center">
                        <div
                          className={`w-10 h-10 rounded-full flex items-center justify-center mr-4 ${
                            tx.type === 'credit'
                              ? 'bg-green-900/50 text-green-400'
                              : 'bg-red-900/50 text-red-400'
                          }`}
                        >
                          {tx.type === 'credit' ? (
                            <ArrowDownLeft className="w-5 h-5" />
                          ) : (
                            <ArrowUpRight className="w-5 h-5" />
                          )}
                        </div>
                        <div>
                          <p className="font-medium text-white">{tx.description}</p>
                          <p className="text-sm text-gray-400">
                            {new Date(tx.date).toLocaleString()}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-bold ${
                          tx.type === 'credit' ? 'text-green-400' : 'text-white'
                        }`}
                      >
                        {tx.type === 'credit' ? '+' : '-'}₹{Number(tx.amount).toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {showAddMoney && (
          <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center z-50">
            <div className="bg-dark-800 rounded-xl p-6 max-w-md w-full mx-4 border border-dark-700">
              <h3 className="text-xl font-bold mb-2 text-white">Add Money via Razorpay</h3>
              <p className="text-gray-400 text-sm mb-6">
                Enter amount (₹11 – ₹10,000). Complete payment securely via UPI, card, or wallet.
              </p>

              <form onSubmit={handleAddMoney}>
                <div className="mb-6">
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    value={amountToAdd}
                    onChange={(e) => setAmountToAdd(e.target.value)}
                    placeholder="500"
                    min="11"
                    max="10000"
                    className="w-full px-4 py-2 border border-dark-600 rounded-lg focus:ring-2 focus:ring-primary-500 bg-dark-900 text-white"
                    required
                  />
                </div>

                <div className="flex space-x-4">
                  <button
                    type="button"
                    onClick={() => setShowAddMoney(false)}
                    className="flex-1 px-4 py-2 border border-dark-600 rounded-lg text-gray-300 hover:bg-dark-700 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 font-medium disabled:opacity-50"
                  >
                    {loading ? 'Opening Checkout...' : 'Proceed to Pay'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
