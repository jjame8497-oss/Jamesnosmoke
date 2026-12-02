import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Clock, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Layout } from '../components/Layout';
import { formatCurrency, formatDateTime, supabase } from '../lib/supabase';
import type { Customer, OrderWithDetails } from '../types/database';

interface CustomerStats {
  totalOrders: number;
  totalSpent: number;
}

export function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Add / Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Customer order history drawer
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const fetchData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    const [customersRes, ordersRes] = await Promise.all([
      supabase.from('customers').select('*').order('full_name', { ascending: true }),
      supabase
        .from('orders')
        .select(
          'id, order_number, customer_id, status, total_amount, notes, created_at, updated_at, order_items(*)',
        )
        .not('customer_id', 'is', null)
        .order('created_at', { ascending: false }),
    ]);

    if (customersRes.error) {
      setError(customersRes.error.message);
    } else {
      setCustomers((customersRes.data ?? []) as Customer[]);
    }

    if (!ordersRes.error && ordersRes.data) {
      setOrders((ordersRes.data ?? []) as unknown as OrderWithDetails[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const statsByCustomer = useMemo(() => {
    const map = new Map<string, CustomerStats>();
    for (const order of orders) {
      if (!order.customer_id) continue;
      const current = map.get(order.customer_id) ?? { totalOrders: 0, totalSpent: 0 };
      current.totalOrders += 1;
      current.totalSpent += Number(order.total_amount || 0);
      map.set(order.customer_id, current);
    }
    return map;
  }, [orders]);

  const filteredCustomers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(query) ||
        (c.phone ?? '').toLowerCase().includes(query) ||
        (c.email ?? '').toLowerCase().includes(query),
    );
  }, [customers, searchQuery]);

  const selectedCustomerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders.filter((o) => o.customer_id === selectedCustomer.id);
  }, [orders, selectedCustomer]);

  const openAddModal = () => {
    setEditingCustomer(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (customer: Customer) => {
    setEditingCustomer(customer);
    setFullName(customer.full_name);
    setPhone(customer.phone ?? '');
    setEmail(customer.email ?? '');
    setNotes(customer.notes ?? '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFormError(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setFormError('Customer name is required.');
      return;
    }

    setSaving(true);
    const payload = {
      full_name: trimmedName,
      phone: phone.trim() || null,
      email: email.trim() || null,
      notes: notes.trim() || null,
    };

    if (editingCustomer) {
      const { data, error: updateError } = await supabase
        .from('customers')
        .update(payload)
        .eq('id', editingCustomer.id)
        .select('*')
        .single();

      if (updateError) {
        setFormError(updateError.message);
        setSaving(false);
        return;
      }

      const updated = data as Customer;
      setCustomers((prev) => prev.map((c) => (c.id === editingCustomer.id ? updated : c)));
      if (selectedCustomer?.id === editingCustomer.id) {
        setSelectedCustomer(updated);
      }
    } else {
      const { data, error: insertError } = await supabase
        .from('customers')
        .insert(payload)
        .select('*')
        .single();

      if (insertError) {
        setFormError(insertError.message);
        setSaving(false);
        return;
      }

      setCustomers((prev) =>
        [...prev, data as Customer].sort((a, b) => a.full_name.localeCompare(b.full_name)),
      );
    }

    setSaving(false);
    setModalOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!supabase || !deleteTarget) return;
    setDeleting(true);
    setError(null);

    const { error: deleteError } = await supabase
      .from('customers')
      .delete()
      .eq('id', deleteTarget.id);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setCustomers((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (selectedCustomer?.id === deleteTarget.id) {
        setSelectedCustomer(null);
      }
    }

    setDeleting(false);
    setDeleteTarget(null);
  };

  return (
    <Layout
      title="Customers"
      subtitle="Manage regular guests, drink preferences, and order history"
      action={
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Customer</span>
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

      {/* Search */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, phone, or email..."
            aria-label="Search customers"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
          />
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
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
        ) : filteredCustomers.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-neutral-900">
              {customers.length === 0 ? 'No customers saved yet.' : 'No customers match your search.'}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Save regular customers and their drink notes to track order history.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-4 text-right">Orders</th>
                  <th className="py-3 px-4 text-right">Total Spent</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {filteredCustomers.map((customer) => {
                  const stats = statsByCustomer.get(customer.id) ?? {
                    totalOrders: 0,
                    totalSpent: 0,
                  };
                  return (
                    <tr
                      key={customer.id}
                      onClick={() => setSelectedCustomer(customer)}
                      className="hover:bg-neutral-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-medium text-neutral-900 whitespace-nowrap">
                        {customer.full_name}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-neutral-600">
                        <div>{customer.phone || '—'}</div>
                        {customer.email && (
                          <div className="text-neutral-500">{customer.email}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-neutral-600 max-w-xs truncate">
                        {customer.notes || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-neutral-900">
                        {stats.totalOrders}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-neutral-900">
                        {formatCurrency(stats.totalSpent)}
                      </td>
                      <td
                        className="py-3.5 px-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(customer)}
                            aria-label={`Edit ${customer.full_name}`}
                            className="p-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(customer)}
                            aria-label={`Delete ${customer.full_name}`}
                            className="p-2 text-neutral-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-modal-title"
        >
          <div className="w-full max-w-md bg-white border border-neutral-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h2 id="customer-modal-title" className="text-base font-bold text-neutral-900">
                {editingCustomer ? 'Edit Customer' : 'Add Customer'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-neutral-500 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSave(e)} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
                >
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="cust-name"
                  className="block text-sm font-medium text-neutral-800 mb-1"
                >
                  Full name
                </label>
                <input
                  id="cust-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Maya Lin"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="cust-phone"
                    className="block text-sm font-medium text-neutral-800 mb-1"
                  >
                    Phone (optional)
                  </label>
                  <input
                    id="cust-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="555-0142"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cust-email"
                    className="block text-sm font-medium text-neutral-800 mb-1"
                  >
                    Email (optional)
                  </label>
                  <input
                    id="cust-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="maya@example.com"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cust-notes"
                  className="block text-sm font-medium text-neutral-800 mb-1"
                >
                  Preferences / Notes (optional)
                </label>
                <textarea
                  id="cust-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Prefers oat milk, extra hot..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                />
              </div>

              <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingCustomer ? 'Save Changes' : 'Add Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Past Orders Drawer */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-history-title"
        >
          <div className="w-full max-w-lg bg-white h-full flex flex-col border-l border-neutral-200 shadow-xl">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-start justify-between gap-4">
              <div>
                <h2 id="customer-history-title" className="text-base font-bold text-neutral-900">
                  {selectedCustomer.full_name}
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {[selectedCustomer.phone, selectedCustomer.email].filter(Boolean).join(' · ') ||
                    'No contact details on file'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
                className="p-1.5 text-neutral-500 hover:text-neutral-900 rounded-lg hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {selectedCustomer.notes && (
                <div className="p-3.5 bg-neutral-50 border border-neutral-200 rounded-lg text-xs text-neutral-700">
                  <span className="font-semibold text-neutral-900">Notes: </span>
                  {selectedCustomer.notes}
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-neutral-900 mb-3">
                  Past Orders ({selectedCustomerOrders.length})
                </h3>

                {selectedCustomerOrders.length === 0 ? (
                  <div className="p-6 border border-neutral-200 rounded-lg text-center text-xs text-neutral-500">
                    No orders recorded for this customer yet.
                  </div>
                ) : (
                  <div className="border border-neutral-200 rounded-lg divide-y divide-neutral-200">
                    {selectedCustomerOrders.map((order) => (
                      <div key={order.id} className="p-4 space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-neutral-900 tabular-nums">
                              #{order.order_number}
                            </span>
                            <span className="text-neutral-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs text-neutral-500 tabular-nums">
                              {formatDateTime(order.created_at)}
                            </span>
                          </div>
                          <span className="font-mono font-semibold text-neutral-900 tabular-nums">
                            {formatCurrency(order.total_amount)}
                          </span>
                        </div>

                        <div className="text-xs text-neutral-700">
                          {(order.order_items ?? [])
                            .map((item) => `${item.quantity}× ${item.item_name}`)
                            .join(', ') || 'No items'}
                        </div>

                        <div className="flex items-center justify-between text-xs">
                          {order.status === 'done' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Done</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                              <Clock className="w-3.5 h-3.5" />
                              <span>Pending</span>
                            </span>
                          )}
                          {order.notes && (
                            <span className="text-neutral-500 truncate max-w-[220px]">
                              {order.notes}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete customer?"
        description={`Delete "${deleteTarget?.full_name ?? ''}"? Past orders will remain in your sales history as unlinked orders.`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </Layout>
  );
}
