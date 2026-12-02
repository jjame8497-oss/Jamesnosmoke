import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Minus, Plus, Search, UserPlus, X } from 'lucide-react';
import { Layout } from '../components/Layout';
import { MenuItemThumbnail } from '../components/MenuItemThumbnail';
import { formatCurrency, formatDateTime, supabase } from '../lib/supabase';
import type {
  Customer,
  MenuItem,
  OrderStatus,
  OrderWithDetails,
} from '../types/database';

type FilterTab = 'all' | 'pending' | 'done';

interface CartEntry {
  menuItem: MenuItem;
  quantity: number;
}

export function OrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Create order drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [quickAddCustomer, setQuickAddCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [orderNotes, setOrderNotes] = useState('');
  const [initialStatus, setInitialStatus] = useState<OrderStatus>('pending');
  const [menuSearch, setMenuSearch] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderFormError, setOrderFormError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const [ordersRes, menuRes, customersRes] = await Promise.all([
      supabase
        .from('orders')
        .select(
          'id, order_number, customer_id, status, total_amount, notes, created_at, updated_at, customer:customers(id, full_name, phone, email), order_items(*)',
        )
        .order('created_at', { ascending: false }),
      supabase
        .from('menu_items')
        .select('*')
        .eq('is_available', true)
        .order('category', { ascending: true })
        .order('name', { ascending: true }),
      supabase.from('customers').select('*').order('full_name', { ascending: true }),
    ]);

    if (ordersRes.error) {
      setError(ordersRes.error.message);
    } else {
      setOrders((ordersRes.data ?? []) as unknown as OrderWithDetails[]);
    }

    if (!menuRes.error && menuRes.data) {
      setMenuItems(menuRes.data as MenuItem[]);
    }
    if (!customersRes.error && customersRes.data) {
      setCustomers(customersRes.data as Customer[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setDrawerOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const counts = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'pending').length;
    const done = orders.filter((o) => o.status === 'done').length;
    return { all: orders.length, pending, done };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase().replace(/^#/, '');
    return orders.filter((order) => {
      if (filterTab !== 'all' && order.status !== filterTab) return false;
      if (!query) return true;
      const orderNum = String(order.order_number);
      const customerName = (order.customer?.full_name ?? 'Walk-in Customer').toLowerCase();
      return orderNum.includes(query) || customerName.includes(query);
    });
  }, [orders, filterTab, searchQuery]);

  const filteredAvailableMenu = useMemo(() => {
    const query = menuSearch.trim().toLowerCase();
    if (!query) return menuItems;
    return menuItems.filter(
      (item) =>
        item.name.toLowerCase().includes(query) || item.category.toLowerCase().includes(query),
    );
  }, [menuItems, menuSearch]);

  const cartEntries = useMemo(() => Object.values(cart), [cart]);

  const cartTotal = useMemo(() => {
    return cartEntries.reduce(
      (sum, entry) => sum + Number(entry.menuItem.price) * entry.quantity,
      0,
    );
  }, [cartEntries]);

  const updateCartQuantity = (item: MenuItem, delta: number) => {
    setCart((prev) => {
      const existing = prev[item.id];
      const nextQty = (existing?.quantity ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      return {
        ...prev,
        [item.id]: { menuItem: item, quantity: nextQty },
      };
    });
  };

  const resetOrderForm = () => {
    setSelectedCustomerId('');
    setQuickAddCustomer(false);
    setNewCustName('');
    setNewCustPhone('');
    setCart({});
    setOrderNotes('');
    setInitialStatus('pending');
    setMenuSearch('');
    setOrderFormError(null);
  };

  const handleToggleStatus = async (order: OrderWithDetails) => {
    if (!supabase) return;
    const nextStatus: OrderStatus = order.status === 'pending' ? 'done' : 'pending';
    setUpdatingId(order.id);
    setError(null);

    const { error: updateError } = await supabase
      .from('orders')
      .update({ status: nextStatus })
      .eq('id', order.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setOrders((prev) =>
        prev.map((row) => (row.id === order.id ? { ...row, status: nextStatus } : row)),
      );
    }
    setUpdatingId(null);
  };

  const handleCreateOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setOrderFormError(null);

    if (cartEntries.length === 0) {
      setOrderFormError('Add at least one menu item to create an order.');
      return;
    }

    setSubmittingOrder(true);

    let customerIdToUse: string | null = selectedCustomerId || null;

    // Optional quick-create customer inline
    if (quickAddCustomer) {
      const trimmedName = newCustName.trim();
      if (!trimmedName) {
        setOrderFormError('Enter the new customer name or switch back to customer selector.');
        setSubmittingOrder(false);
        return;
      }

      const { data: createdCustomer, error: custError } = await supabase
        .from('customers')
        .insert({
          full_name: trimmedName,
          phone: newCustPhone.trim() || null,
        })
        .select('*')
        .single();

      if (custError) {
        setOrderFormError(`Could not create customer: ${custError.message}`);
        setSubmittingOrder(false);
        return;
      }

      const typedCust = createdCustomer as Customer;
      customerIdToUse = typedCust.id;
      setCustomers((prev) =>
        [...prev, typedCust].sort((a, b) => a.full_name.localeCompare(b.full_name)),
      );
    }

    const totalAmount = Number(cartTotal.toFixed(2));

    const { data: createdOrder, error: orderError } = await supabase
      .from('orders')
      .insert({
        customer_id: customerIdToUse,
        status: initialStatus,
        total_amount: totalAmount,
        notes: orderNotes.trim() || null,
      })
      .select('id')
      .single();

    if (orderError || !createdOrder) {
      setOrderFormError(orderError?.message ?? 'Failed to save order.');
      setSubmittingOrder(false);
      return;
    }

    const itemsPayload = cartEntries.map((entry) => ({
      order_id: createdOrder.id,
      menu_item_id: entry.menuItem.id,
      item_name: entry.menuItem.name,
      quantity: entry.quantity,
      unit_price: Number(Number(entry.menuItem.price).toFixed(2)),
    }));

    const { error: itemsError } = await supabase.from('order_items').insert(itemsPayload);

    if (itemsError) {
      // Roll back order header if line items fail
      await supabase.from('orders').delete().eq('id', createdOrder.id);
      setOrderFormError(`Failed to save order items: ${itemsError.message}`);
      setSubmittingOrder(false);
      return;
    }

    const { data: fullOrder } = await supabase
      .from('orders')
      .select(
        'id, order_number, customer_id, status, total_amount, notes, created_at, updated_at, customer:customers(id, full_name, phone, email), order_items(*)',
      )
      .eq('id', createdOrder.id)
      .single();

    if (fullOrder) {
      setOrders((prev) => [fullOrder as unknown as OrderWithDetails, ...prev]);
    } else {
      await fetchData();
    }

    setSubmittingOrder(false);
    setDrawerOpen(false);
    resetOrderForm();
  };

  return (
    <Layout
      title="Orders"
      subtitle="Track pending orders, mark completed handoffs, and ring up new counter orders"
      action={
        <button
          type="button"
          onClick={() => {
            resetOrderForm();
            setDrawerOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Order</span>
        </button>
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

      {/* Filters */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-neutral-200/70 rounded-lg w-fit">
          {(
            [
              { id: 'all', label: `All (${counts.all})` },
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'done', label: `Done (${counts.done})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                filterTab === tab.id
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search #order or customer..."
            aria-label="Search orders by order number or customer name"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-16 rounded-lg bg-neutral-100 animate-pulse"
                aria-hidden="true"
              />
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-neutral-900">
              {orders.length === 0 ? 'No orders yet.' : 'No orders match your current filter.'}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Ring up a customer order to start tracking preparation and daily sales.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <th className="py-3 px-4">Order</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Items</th>
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {filteredOrders.map((order) => {
                  const itemsSummary = (order.order_items ?? [])
                    .map((item) => `${item.quantity}× ${item.item_name}`)
                    .join(', ');
                  const isUpdating = updatingId === order.id;

                  return (
                    <tr key={order.id} className="hover:bg-neutral-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-semibold text-neutral-900 tabular-nums whitespace-nowrap">
                        #{order.order_number}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-neutral-900 whitespace-nowrap">
                        {order.customer?.full_name ?? 'Walk-in'}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="text-neutral-800 truncate" title={itemsSummary}>
                          {itemsSummary || '—'}
                        </div>
                        {order.notes && (
                          <div className="text-xs text-neutral-500 truncate" title={order.notes}>
                            Note: {order.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-neutral-500 tabular-nums whitespace-nowrap">
                        {formatDateTime(order.created_at)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {order.status === 'done' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Done</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pending</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-neutral-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(order.total_amount)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => void handleToggleStatus(order)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-50 ${
                            order.status === 'pending'
                              ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                              : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-50'
                          }`}
                        >
                          {isUpdating
                            ? 'Saving...'
                            : order.status === 'pending'
                              ? 'Mark Done'
                              : 'Reopen'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Order Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-order-title"
        >
          <div className="w-full max-w-2xl bg-white h-full flex flex-col border-l border-neutral-200 shadow-xl">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between shrink-0">
              <div>
                <h2 id="create-order-title" className="text-base font-bold text-neutral-900">
                  Create New Order
                </h2>
                <p className="text-xs text-neutral-500">
                  Select a customer and add available menu items.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close order drawer"
                className="p-1.5 text-neutral-500 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateOrder(e)}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {orderFormError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                  >
                    {orderFormError}
                  </div>
                )}

                {/* Customer Selection */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="order-customer-select"
                      className="text-sm font-medium text-neutral-800"
                    >
                      Customer
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickAddCustomer((prev) => !prev);
                        setSelectedCustomerId('');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 hover:text-amber-900 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{quickAddCustomer ? 'Select existing' : 'Quick add customer'}</span>
                    </button>
                  </div>

                  {quickAddCustomer ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 bg-neutral-50 border border-neutral-200 rounded-lg">
                      <div>
                        <label htmlFor="quick-cust-name" className="block text-xs text-neutral-600 mb-1">
                          Full name
                        </label>
                        <input
                          id="quick-cust-name"
                          type="text"
                          value={newCustName}
                          onChange={(e) => setNewCustName(e.target.value)}
                          placeholder="Alex Morgan"
                          className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                        />
                      </div>
                      <div>
                        <label htmlFor="quick-cust-phone" className="block text-xs text-neutral-600 mb-1">
                          Phone (optional)
                        </label>
                        <input
                          id="quick-cust-phone"
                          type="tel"
                          value={newCustPhone}
                          onChange={(e) => setNewCustPhone(e.target.value)}
                          placeholder="555-0199"
                          className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                        />
                      </div>
                    </div>
                  ) : (
                    <select
                      id="order-customer-select"
                      value={selectedCustomerId}
                      onChange={(e) => setSelectedCustomerId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                    >
                      <option value="">Walk-in Customer (no profile)</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name}
                          {c.phone ? ` · ${c.phone}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Available Menu Picker */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium text-neutral-800">Menu Items</span>
                    <div className="relative w-52">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={menuSearch}
                        onChange={(e) => setMenuSearch(e.target.value)}
                        placeholder="Filter menu..."
                        aria-label="Filter available menu items"
                        className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                      />
                    </div>
                  </div>

                  {menuItems.length === 0 ? (
                    <div className="p-4 border border-neutral-200 rounded-lg text-xs text-neutral-600">
                      No available menu items found. Add or enable items on the Menu page first.
                    </div>
                  ) : (
                    <div className="border border-neutral-200 rounded-lg divide-y divide-neutral-200 max-h-72 overflow-y-auto">
                      {filteredAvailableMenu.map((item) => {
                        const qty = cart[item.id]?.quantity ?? 0;
                        return (
                          <div
                            key={item.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-neutral-50"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <MenuItemThumbnail
                                imageUrl={item.image_url}
                                name={item.name}
                                category={item.category}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-neutral-900 truncate">
                                  {item.name}
                                </div>
                                <div className="text-xs text-neutral-500 tabular-nums">
                                  {item.category} · {formatCurrency(item.price)}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item, -1)}
                                disabled={qty === 0}
                                aria-label={`Decrease ${item.name} quantity`}
                                className="w-8 h-8 flex items-center justify-center rounded-md border border-neutral-300 text-neutral-700 hover:bg-neutral-100 disabled:opacity-35 cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item, 1)}
                                aria-label={`Increase ${item.name} quantity`}
                                className="w-8 h-8 flex items-center justify-center rounded-md border border-neutral-300 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Selected Items Summary */}
                {cartEntries.length > 0 && (
                  <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-4 space-y-2">
                    <div className="text-xs font-semibold text-neutral-700">Order Summary</div>
                    <div className="divide-y divide-neutral-200">
                      {cartEntries.map(({ menuItem, quantity }) => (
                        <div
                          key={menuItem.id}
                          className="py-1.5 flex items-center justify-between text-sm"
                        >
                          <span className="text-neutral-800">
                            <span className="font-mono tabular-nums">{quantity}×</span>{' '}
                            {menuItem.name}
                          </span>
                          <span className="font-mono text-neutral-900 tabular-nums">
                            {formatCurrency(Number(menuItem.price) * quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Notes & Initial Status */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="order-notes"
                      className="block text-sm font-medium text-neutral-800 mb-1"
                    >
                      Order notes (optional)
                    </label>
                    <input
                      id="order-notes"
                      type="text"
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Less ice, oat milk..."
                      className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="order-initial-status"
                      className="block text-sm font-medium text-neutral-800 mb-1"
                    >
                      Initial status
                    </label>
                    <select
                      id="order-initial-status"
                      value={initialStatus}
                      onChange={(e) => setInitialStatus(e.target.value as OrderStatus)}
                      className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                    >
                      <option value="pending">Pending (In queue)</option>
                      <option value="done">Done (Completed immediately)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex items-center justify-between gap-4 shrink-0">
                <div>
                  <div className="text-xs text-neutral-500">Order Total</div>
                  <div className="text-xl font-bold font-mono text-neutral-900 tabular-nums">
                    {formatCurrency(cartTotal)}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingOrder || cartEntries.length === 0}
                    className="px-5 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submittingOrder ? 'Saving...' : 'Place Order'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}
