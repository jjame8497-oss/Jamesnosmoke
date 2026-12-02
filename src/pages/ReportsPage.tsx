import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Layout } from '../components/Layout';
import {
  escapeCsvCell,
  formatCurrency,
  supabase,
  toLocalDateKey,
} from '../lib/supabase';
import type { OrderWithDetails } from '../types/database';

type RangePreset = 'today' | '7d' | '30d' | 'custom';
type StatusScope = 'done' | 'all';

function getPresetRange(preset: Exclude<RangePreset, 'custom'>): { start: string; end: string } {
  const end = new Date();
  const start = new Date();
  if (preset === '7d') {
    start.setDate(start.getDate() - 6);
  } else if (preset === '30d') {
    start.setDate(start.getDate() - 29);
  }
  return {
    start: toLocalDateKey(start),
    end: toLocalDateKey(end),
  };
}

export function ReportsPage() {
  const initialRange = getPresetRange('7d');
  const [preset, setPreset] = useState<RangePreset>('7d');
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [statusScope, setStatusScope] = useState<StatusScope>('done');

  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handlePresetClick = (nextPreset: Exclude<RangePreset, 'custom'>) => {
    const range = getPresetRange(nextPreset);
    setPreset(nextPreset);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const fetchReportData = useCallback(async () => {
    if (!supabase || !startDate || !endDate) return;
    setLoading(true);
    setError(null);

    const [sYear, sMonth, sDay] = startDate.split('-').map(Number);
    const [eYear, eMonth, eDay] = endDate.split('-').map(Number);
    const startBound = new Date(sYear, sMonth - 1, sDay, 0, 0, 0, 0);
    const endBound = new Date(eYear, eMonth - 1, eDay, 23, 59, 59, 999);

    let query = supabase
      .from('orders')
      .select(
        'id, order_number, customer_id, status, total_amount, notes, created_at, updated_at, order_items(*)',
      )
      .gte('created_at', startBound.toISOString())
      .lte('created_at', endBound.toISOString())
      .order('created_at', { ascending: false });

    if (statusScope === 'done') {
      query = query.eq('status', 'done');
    }

    const { data, error: fetchError } = await query;

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setOrders((data ?? []) as unknown as OrderWithDetails[]);
    }
    setLoading(false);
  }, [startDate, endDate, statusScope]);

  useEffect(() => {
    void fetchReportData();
  }, [fetchReportData]);

  const report = useMemo(() => {
    let totalRevenue = 0;
    let totalItemsSold = 0;

    const byDayMap = new Map<string, { date: string; orderCount: number; revenue: number }>();
    const byItemMap = new Map<string, { itemName: string; quantity: number; revenue: number }>();

    for (const order of orders) {
      const orderTotal = Number(order.total_amount || 0);
      totalRevenue += orderTotal;

      const dayKey = toLocalDateKey(order.created_at);
      const dayEntry = byDayMap.get(dayKey) ?? { date: dayKey, orderCount: 0, revenue: 0 };
      dayEntry.orderCount += 1;
      dayEntry.revenue += orderTotal;
      byDayMap.set(dayKey, dayEntry);

      for (const item of order.order_items ?? []) {
        const qty = Number(item.quantity || 0);
        const lineRev = qty * Number(item.unit_price || 0);
        totalItemsSold += qty;

        const itemEntry = byItemMap.get(item.item_name) ?? {
          itemName: item.item_name,
          quantity: 0,
          revenue: 0,
        };
        itemEntry.quantity += qty;
        itemEntry.revenue += lineRev;
        byItemMap.set(item.item_name, itemEntry);
      }
    }

    const salesByDay = Array.from(byDayMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date),
    );
    const salesByItem = Array.from(byItemMap.values()).sort((a, b) => b.revenue - a.revenue);

    return {
      totalRevenue,
      totalOrders: orders.length,
      totalItemsSold,
      salesByDay,
      salesByItem,
    };
  }, [orders]);

  const handleExportCsv = () => {
    const lines: string[] = [];

    lines.push(['Coffee Shop Sales Report', `${startDate} to ${endDate}`, statusScope === 'done' ? 'Done orders only' : 'All orders'].map(escapeCsvCell).join(','));
    lines.push('');
    lines.push(['Summary Metric', 'Value'].map(escapeCsvCell).join(','));
    lines.push(['Total Revenue', report.totalRevenue.toFixed(2)].map(escapeCsvCell).join(','));
    lines.push(['Total Orders', report.totalOrders].map(escapeCsvCell).join(','));
    lines.push(['Items Sold', report.totalItemsSold].map(escapeCsvCell).join(','));
    lines.push('');

    lines.push(['Sales by Day', 'Order Count', 'Revenue'].map(escapeCsvCell).join(','));
    for (const row of report.salesByDay) {
      lines.push([row.date, row.orderCount, row.revenue.toFixed(2)].map(escapeCsvCell).join(','));
    }
    lines.push('');

    lines.push(['Menu Item', 'Quantity Sold', 'Total Revenue'].map(escapeCsvCell).join(','));
    for (const row of report.salesByItem) {
      lines.push([row.itemName, row.quantity, row.revenue.toFixed(2)].map(escapeCsvCell).join(','));
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `sales-report-${startDate}-to-${endDate}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  return (
    <Layout
      title="Sales Report"
      subtitle="Analyze daily revenue and top-performing menu items by date range"
      action={
        <div className="flex items-center gap-2.5 no-print">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {/* Report Controls */}
      <div className="mb-6 bg-white border border-neutral-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: '7d', label: 'Last 7 Days' },
                { id: '30d', label: 'Last 30 Days' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handlePresetClick(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  preset === opt.id
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-neutral-600 hover:text-neutral-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="report-start" className="text-neutral-600">
              From
            </label>
            <input
              id="report-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
              className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg font-mono text-xs text-neutral-900"
            />
            <label htmlFor="report-end" className="text-neutral-600">
              to
            </label>
            <input
              id="report-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
              className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded-lg font-mono text-xs text-neutral-900"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-neutral-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setStatusScope('done')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              statusScope === 'done'
                ? 'bg-white text-neutral-900 shadow-sm'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            Done only
          </button>
          <button
            type="button"
            onClick={() => setStatusScope('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              statusScope === 'all'
                ? 'bg-white text-neutral-900 shadow-sm'
                : 'text-neutral-600 hover:text-neutral-900'
            }`}
          >
            All orders
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-500">Total Revenue</div>
          <div className="mt-2 text-2xl font-bold font-mono text-neutral-900 tabular-nums">
            {loading ? '—' : formatCurrency(report.totalRevenue)}
          </div>
          <div className="mt-1 text-xs text-neutral-500">
            {statusScope === 'done' ? 'Completed orders' : 'Completed & pending orders'}
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-500">Total Orders</div>
          <div className="mt-2 text-2xl font-bold font-mono text-neutral-900 tabular-nums">
            {loading ? '—' : report.totalOrders}
          </div>
          <div className="mt-1 text-xs text-neutral-500 tabular-nums">
            {startDate} to {endDate}
          </div>
        </div>

        <div className="bg-white border border-neutral-200 rounded-xl p-5">
          <div className="text-xs font-medium text-neutral-500">Items Sold</div>
          <div className="mt-2 text-2xl font-bold font-mono text-neutral-900 tabular-nums">
            {loading ? '—' : report.totalItemsSold}
          </div>
          <div className="mt-1 text-xs text-neutral-500">Total drink &amp; pastry units</div>
        </div>
      </section>

      {/* Two Breakdown Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sales by Day */}
        <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200">
            <h2 className="text-base font-bold text-neutral-900">Sales by Day</h2>
          </div>
          {loading ? (
            <div className="p-5 space-y-2.5">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-10 rounded bg-neutral-100 animate-pulse" />
              ))}
            </div>
          ) : report.salesByDay.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              No sales data in the selected date range.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4 text-right">Orders</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {report.salesByDay.map((row) => (
                  <tr key={row.date} className="hover:bg-neutral-50/70">
                    <td className="py-2.5 px-4 font-mono text-xs text-neutral-800 tabular-nums">
                      {row.date}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-700">
                      {row.orderCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-neutral-900">
                      {formatCurrency(row.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Sales by Menu Item */}
        <section className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200">
            <h2 className="text-base font-bold text-neutral-900">Sales by Menu Item</h2>
          </div>
          {loading ? (
            <div className="p-5 space-y-2.5">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-10 rounded bg-neutral-100 animate-pulse" />
              ))}
            </div>
          ) : report.salesByItem.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              No item sales in the selected date range.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <th className="py-2.5 px-4">Item Name</th>
                  <th className="py-2.5 px-4 text-right">Qty Sold</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {report.salesByItem.map((row) => (
                  <tr key={row.itemName} className="hover:bg-neutral-50/70">
                    <td className="py-2.5 px-4 font-medium text-neutral-900">{row.itemName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-neutral-700">
                      {row.quantity}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-neutral-900">
                      {formatCurrency(row.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </Layout>
  );
}
