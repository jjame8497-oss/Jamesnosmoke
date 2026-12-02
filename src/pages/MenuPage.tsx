import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Layout } from '../components/Layout';
import { MenuItemThumbnail } from '../components/MenuItemThumbnail';
import {
  formatCurrency,
  getSafeImageUrl,
  MENU_PHOTOS_BUCKET,
  supabase,
} from '../lib/supabase';
import { MENU_CATEGORIES, type MenuItem } from '../types/database';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export function MenuPage() {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Form modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Espresso');
  const [price, setPrice] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchMenuItems = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('menu_items')
      .select('*')
      .order('category', { ascending: true })
      .order('name', { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setItems((data ?? []) as MenuItem[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchMenuItems();
  }, [fetchMenuItems]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCategory = categoryFilter === 'All' || item.category === categoryFilter;
      const matchesQuery =
        !query ||
        item.name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [items, categoryFilter, searchQuery]);

  const openAddModal = () => {
    setEditingItem(null);
    setName('');
    setCategory('Espresso');
    setPrice('');
    setImageUrl('');
    setIsAvailable(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setPrice(String(item.price));
    setImageUrl(item.image_url ?? '');
    setIsAvailable(item.is_available);
    setFormError(null);
    setModalOpen(true);
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase) return;

    setFormError(null);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFormError('Please select a JPEG, PNG, WebP, or GIF image.');
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFormError('Image file must be 5 MB or smaller.');
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    const filePath = `items/${Date.now()}-${crypto.randomUUID()}.${ext}`;

    setUploadingPhoto(true);
    const { error: uploadError } = await supabase.storage
      .from(MENU_PHOTOS_BUCKET)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (uploadError) {
      setFormError(`Photo upload failed: ${uploadError.message}`);
      setUploadingPhoto(false);
      return;
    }

    const { data: publicUrlData } = supabase.storage
      .from(MENU_PHOTOS_BUCKET)
      .getPublicUrl(filePath);

    setImageUrl(publicUrlData.publicUrl);
    setUploadingPhoto(false);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setFormError(null);

    const trimmedName = name.trim();
    const numericPrice = Number.parseFloat(price);

    if (!trimmedName) {
      setFormError('Menu item name is required.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      setFormError('Please enter a valid non-negative price.');
      return;
    }

    let safeUrl: string | null = null;
    if (imageUrl.trim()) {
      safeUrl = getSafeImageUrl(imageUrl);
      if (!safeUrl) {
        setFormError('Image URL must be a valid http(s) URL.');
        return;
      }
    }

    setSaving(true);
    const payload = {
      name: trimmedName,
      category,
      price: Number(numericPrice.toFixed(2)),
      image_url: safeUrl,
      is_available: isAvailable,
    };

    if (editingItem) {
      const { data, error: updateError } = await supabase
        .from('menu_items')
        .update(payload)
        .eq('id', editingItem.id)
        .select('*')
        .single();

      if (updateError) {
        setFormError(updateError.message);
        setSaving(false);
        return;
      }

      setItems((prev) =>
        prev.map((item) => (item.id === editingItem.id ? (data as MenuItem) : item)),
      );
    } else {
      const { data, error: insertError } = await supabase
        .from('menu_items')
        .insert(payload)
        .select('*')
        .single();

      if (insertError) {
        setFormError(insertError.message);
        setSaving(false);
        return;
      }

      setItems((prev) => [...prev, data as MenuItem]);
    }

    setSaving(false);
    setModalOpen(false);
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    if (!supabase) return;
    setTogglingId(item.id);
    setError(null);

    const nextValue = !item.is_available;
    const { error: updateError } = await supabase
      .from('menu_items')
      .update({ is_available: nextValue })
      .eq('id', item.id);

    if (updateError) {
      setError(updateError.message);
    } else {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, is_available: nextValue } : row)),
      );
    }
    setTogglingId(null);
  };

  const handleConfirmDelete = async () => {
    if (!supabase || !deleteTarget) return;
    setDeleting(true);
    setError(null);

    const { error: deleteError } = await supabase
      .from('menu_items')
      .delete()
      .eq('id', deleteTarget.id);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
    }

    setDeleting(false);
    setDeleteTarget(null);
  };

  return (
    <Layout
      title="Menu Items"
      subtitle="Manage drinks, pastries, prices, availability, and photos"
      action={
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Menu Item</span>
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

      {/* Filter Toolbar */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-200/70 rounded-lg w-fit">
          {['All', ...MENU_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search menu..."
            aria-label="Search menu items"
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
          />
        </div>
      </div>

      {/* Menu Table */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-14 rounded-lg bg-neutral-100 animate-pulse"
                aria-hidden="true"
              />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-neutral-900">
              {items.length === 0 ? 'No menu items yet.' : 'No menu items match your filter.'}
            </p>
            <p className="text-xs text-neutral-500 mt-1">
              Add espresso drinks, cold brews, teas, or pastries with photos and pricing.
            </p>
            {items.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add First Menu Item</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-500">
                  <th className="py-3 px-4">Item</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">Price</th>
                  <th className="py-3 px-4">Availability</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-neutral-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <MenuItemThumbnail
                          imageUrl={item.image_url}
                          name={item.name}
                          category={item.category}
                          size="md"
                        />
                        <span className="font-medium text-neutral-900">{item.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-neutral-600">{item.category}</td>
                    <td className="py-3 px-4 text-right font-mono font-medium text-neutral-900 tabular-nums">
                      {formatCurrency(item.price)}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={togglingId === item.id}
                        onClick={() => void handleToggleAvailable(item)}
                        className={`inline-flex items-center gap-2 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-50 ${
                          item.is_available
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-neutral-100 text-neutral-600 border-neutral-200 hover:bg-neutral-200'
                        }`}
                      >
                        <span>{item.is_available ? 'Available' : 'Unavailable'}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.name}`}
                          className="p-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          aria-label={`Delete ${item.name}`}
                          className="p-2 text-neutral-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Menu Item Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="menu-modal-title"
        >
          <div className="w-full max-w-lg bg-white border border-neutral-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h2 id="menu-modal-title" className="text-base font-bold text-neutral-900">
                {editingItem ? 'Edit Menu Item' : 'Add Menu Item'}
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
                  htmlFor="item-name"
                  className="block text-sm font-medium text-neutral-800 mb-1"
                >
                  Item name
                </label>
                <input
                  id="item-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Oat Cortado"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="item-category"
                    className="block text-sm font-medium text-neutral-800 mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="item-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                  >
                    {MENU_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="item-price"
                    className="block text-sm font-medium text-neutral-800 mb-1"
                  >
                    Price (USD)
                  </label>
                  <input
                    id="item-price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="4.75"
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                  />
                </div>
              </div>

              {/* Photo Upload + URL fallback */}
              <div className="space-y-2.5">
                <span className="block text-sm font-medium text-neutral-800">
                  Item photo (optional)
                </span>
                <div className="flex items-center gap-4">
                  <MenuItemThumbnail
                    imageUrl={imageUrl}
                    name={name || 'Preview'}
                    category={category}
                    size="lg"
                  />
                  <div className="flex-1 space-y-2">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {uploadingPhoto ? 'Uploading to Storage...' : 'Upload Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        disabled={uploadingPhoto}
                        onChange={(e) => void handlePhotoUpload(e)}
                        className="sr-only"
                      />
                    </label>
                    <p className="text-xs text-neutral-500">
                      Uploads to Supabase Storage bucket <code className="font-mono">menu-photos</code>.
                    </p>
                  </div>
                </div>

                <div>
                  <label htmlFor="item-image-url" className="block text-xs text-neutral-600 mb-1">
                    Or paste an image URL
                  </label>
                  <input
                    id="item-image-url"
                    type="url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs bg-white border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-700/30 focus:border-amber-800"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-neutral-800 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="w-4 h-4 rounded border-neutral-300 text-amber-800 focus:ring-amber-700"
                />
                <span>Available for new orders</span>
              </label>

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
                  disabled={saving || uploadingPhoto}
                  className="px-4 py-2 text-sm font-medium text-white bg-amber-800 rounded-lg hover:bg-amber-900 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete menu item?"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ''}"? Past orders will keep their recorded item name and price.`}
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </Layout>
  );
}
