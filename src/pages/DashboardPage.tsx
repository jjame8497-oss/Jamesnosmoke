import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Plus, RefreshCw } from 'lucide-react';
import { Layout } from '../components/Layout';
import { formatCurrency, formatTime, supabase } from '../lib/supabase';
import type { OrderStatus, OrderWithDetails } from '../types/database';

export function DashboardPage() {
  const navigate = useNavigate();
  const [todayOrders, setTodayOrders] = useState<OrderWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  const fetchTodayOrders = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const { data, error: fetchError } = await supabase
      .from('orders')
      .select(
        'id, order_number, customer_id, status, total_amount, notes, created_at, updated_at, customer:customers(id, full_name, phone, email), order_items(*)',
      )
      .gte('created_at', startOfToday.toISOString())
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setTodayOrders((data ?? []) as unknown as OrderWithDetails[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchTodayOrders();
  }, [fetchTodayOrders]);

  const metrics = useMemo(() => {
    const doneOrders = todayOrders.filter((o) => o.status === 'done');
    const pendingOrders = todayOrders.filter((o) => o.status === 'pending');

    const revenueDone = doneOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const pendingValue = pendingOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
    const averageOrderValue = doneOrders.length > 0 ? revenueDone / doneOrders.length : 0;

    const itemCounts = new Map<string, number>();
    for (const order of todayOrders) {
      for (const item of order.order_items ?? []) {
        const current = itemCounts.get(item.item_name) ?? 0;
        itemCounts.set(item.item_name, current + Number(item.quantity || 0));
      }
    }

    let topItemName = 'No items yet';
    let topItemQty = 0;
    for (const [name, qty] of itemCounts.entries()) {
      if (qty > topItemQty) {
        topItemQty = qty;
        topItemName = name;
      }
    }

    return {
      revenueDone,
      pendingValue,
      totalCount: todayOrders.length,
      pendingCount: pendingOrders.length,
      doneCount: doneOrders.length,
      averageOrderValue,
      topItemName,
      topItemQty,
      pendingOrders,
    };
  }, [todayOrders]);

  const handleToggleStatus = async (order: OrderWithDetails) => {
    if (!supabase) return;
    const nextStatus: OrderStatus = order.status === 'pending' ? 'done' : 'pending';
    setUpdatingOrderId(order.id);
    setError(null);

    const { error: updateError } = await supabase
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', order.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setTodayOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o)),
      );
    }
    setUpdatingOrderId(null);
  };

  return (
    <Layout
      title="Dashboard"
      subtitle={`Daily sales summary · ${new Date().toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      })}`}
      action={
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void fetchTodayOrders()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/orders?new=1')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Order</span>
          </button>
        </div>
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
        >
          Unable to load daily sales: {error}
        </div>
      )}

      {/* KPI Metrics Row */}
      <section aria-label="Today's metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-8">
        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-500">Today&apos;s Revenue</div>
          <div className="mt-2 text-2xl font-bold text-neutral-900 font-mono tabular-nums">
            {loading ? '—' : formatCurrency(metrics.revenueDone)}
          </div>
          <div className="mt-1.5 text-xs text-neutral-500 tabular-nums">
            {metrics.pendingCount > 0
              ? `${metrics.pendingCount} pending (${formatCurrency(metrics.pendingValue)})`
              : 'From completed orders today'}
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-500">Orders Today</div>
          <div className="mt-2 text-2xl font-bold text-neutral-900 font-mono tabular-nums">
            {loading ? '—' : metrics.totalCount}
          </div>
          <div className="mt-1.5 text-xs text-neutral-500 tabular-nums">
            <span>{metrics.pendingCount} pending</span>
            <span aria-hidden="true"> · </span>
            <span>{metrics.doneCount} done</span>
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-500">Average Order Value</div>
          <div className="mt-2 text-2xl font-bold text-neutral-900 font-mono tabular-nums">
            {loading ? '—' : formatCurrency(metrics.averageOrderValue)}
          </div>
          <div className="mt-1.5 text-xs text-neutral-500 tabular-nums">
            Across {metrics.doneCount} completed {metrics.doneCount === 1 ? 'order' : 'orders'}
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-500">Top-Selling Item Today</div>
          <div className="mt-2 text-xl font-bold text-neutral-900 truncate" title={metrics.topItemName}>
            {loading ? '—' : metrics.topItemName}
          </div>
          <div className="mt-1.5 text-xs text-neutral-500 tabular-nums">
            {metrics.topItemQty > 0
              ? `${metrics.topItemQty} ${metrics.topItemQty === 1 ? 'unit' : 'units'} ordered today`
              : 'No items ordered yet today'}
          </div>
        </div>
      </section>

      {/* Active / Pending Orders */}
      <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-neutral-900">
              Today&apos;s Active &amp; Pending Orders
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Toggle status as drinks and pastries are handed off at the counter.
            </p>
          </div>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 hover:text-amber-900 whitespace-nowrap shrink-0"
          >
            <span>View all orders</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-14 rounded-lg bg-neutral-100 animate-pulse"
                aria-hidden="true"
              />
            ))}
          </div>
        ) : metrics.pendingOrders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-neutral-900">
              All caught up — no pending orders right now.
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Create a new counter order whenever a customer steps up.
            </p>
            <button
              type="button"
              onClick={() => navigate('/orders?new=1')}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create New Order</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-neutral-200">
            {metrics.pendingOrders.map((order) => {
              const itemsSummary = (order.order_items ?? [])
                .map((item) => `${item.quantity}× ${item.item_name}`)
                .join(', ');
              const customerName = order.customer?.full_name ?? 'Walk-in Customer';
              const isUpdating = updatingOrderId === order.id;

              return (
                <div
                  key={order.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-neutral-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono font-semibold text-neutral-900 tabular-nums">
                        #{order.order_number}
                      </span>
                      <span className="text-neutral-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-medium text-neutral-900">{customerName}</span>
                      <span className="text-neutral-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-neutral-500 tabular-nums">
                        {formatTime(order.created_at)}
                      </span>
                      <span className="text-neutral-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Pending</span>
                      </span>
                    </div>
                    <p className="text-sm text-neutral-600 truncate" title={itemsSummary}>
                      {itemsSummary || 'No line items'}
                    </p>
                    {order.notes && (
                      <p className="text-xs text-neutral-500">Note: {order.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <span className="font-mono text-sm font-semibold text-neutral-900 tabular-nums">
                      {formatCurrency(order.total_amount)}
                    </span>
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => void handleToggleStatus(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isUpdating ? 'Updating...' : 'Mark Done'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </Layout>
  );
}
