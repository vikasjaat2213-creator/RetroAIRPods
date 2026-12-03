import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { apiRequest } from '../../lib/api';
import type {
  Category,
  ConditionType,
  CosmeticConditionType,
  Product,
  ProductImage,
} from '../../types/api';

interface VariantFormRow {
  id?: string;
  sku: string;
  label: string;
  condition: ConditionType;
  storageCapacity: string;
  color: string;
  priceInr: string;
  discountedPriceInr: string;
  stock: string;
  isActive: boolean;
  isDefault: boolean;
  batteryHealthPct: string;
  cosmeticCondition: CosmeticConditionType;
  defectsOrIssues: string;
  functionalCondition: string;
}

function makeEmptyVariant(idx = 0): VariantFormRow {
  return {
    sku: `RP-IPOD-${Date.now().toString().slice(-4)}-${idx + 1}`,
    label: '',
    condition: 'PRE_OWNED',
    storageCapacity: '80GB',
    color: 'Silver',
    priceInr: '5000',
    discountedPriceInr: '',
    stock: '1',
    isActive: true,
    isDefault: idx === 0,
    batteryHealthPct: '92',
    cosmeticCondition: 'EXCELLENT',
    defectsOrIssues: 'Minor hairline marks on stainless backplate; screen clean.',
    functionalCondition: 'Click wheel, hold switch, 3.5mm jack, and sync tested 100% functional.',
  };
}

export function AdminProductModal({
  product,
  categories,
  cloudinaryConfigured,
  onClose,
  onSaved,
}: {
  product: Product | null;
  categories: Category[];
  cloudinaryConfigured: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(product?.name || '');
  const [categoryId, setCategoryId] = useState(product?.categoryId || categories[0]?.id || '');
  const [generation, setGeneration] = useState(product?.generation || '5th Gen');
  const [condition, setCondition] = useState<ConditionType>(product?.condition || 'PRE_OWNED');
  const [description, setDescription] = useState(product?.description || '');
  const [warrantyDuration, setWarrantyDuration] = useState(
    product?.warrantyDuration || '6 Months RetroPods Warranty'
  );
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>(
    product?.status || 'PUBLISHED'
  );
  const [isFeatured, setIsFeatured] = useState(product?.isFeatured ?? true);

  const [specsList, setSpecsList] = useState<Array<{ key: string; value: string }>>(() => {
    const entries = Object.entries(product?.specs || {});
    return entries.length > 0
      ? entries.map(([key, value]) => ({ key, value }))
      : [
          { key: 'DAC', value: 'Wolfson WM8758' },
          { key: 'Connectivity', value: '30-pin USB + 3.5mm Headphone Jack' },
        ];
  });

  const [variants, setVariants] = useState<VariantFormRow[]>(() =>
    product?.variants.length
      ? product.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          label: v.label || '',
          condition: v.condition,
          storageCapacity: v.storageCapacity,
          color: v.color,
          priceInr: String(v.priceInr),
          discountedPriceInr: v.discountedPriceInr ? String(v.discountedPriceInr) : '',
          stock: String(v.stock),
          isActive: v.isActive,
          isDefault: v.isDefault,
          batteryHealthPct: v.batteryHealthPct ? String(v.batteryHealthPct) : '90',
          cosmeticCondition: v.cosmeticCondition || 'EXCELLENT',
          defectsOrIssues: v.defectsOrIssues || '',
          functionalCondition: v.functionalCondition || '',
        }))
      : [makeEmptyVariant(0)]
  );

  // Image management
  const [savedProductId, setSavedProductId] = useState<string | null>(product?.id || null);
  const [images, setImages] = useState<ProductImage[]>(product?.images || []);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [pendingInitialUrl, setPendingInitialUrl] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [imgNotice, setImgNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const updateVariant = (idx: number, patch: Partial<VariantFormRow>) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const specsObj: Record<string, string> = {};
      for (const s of specsList) {
        if (s.key.trim() && s.value.trim()) {
          specsObj[s.key.trim()] = s.value.trim();
        }
      }

      const payload = {
        name,
        categoryId,
        generation,
        condition,
        description,
        specs: specsObj,
        warrantyDuration,
        status,
        isFeatured,
        variants: variants.map((v) => ({
          ...(v.id ? { id: v.id } : {}),
          sku: v.sku,
          label: v.label || `${v.storageCapacity} • ${v.color}`,
          condition: v.condition,
          storageCapacity: v.storageCapacity,
          color: v.color,
          priceInr: Number(v.priceInr),
          discountedPriceInr: v.discountedPriceInr ? Number(v.discountedPriceInr) : null,
          stock: Number(v.stock),
          isActive: v.isActive,
          isDefault: v.isDefault,
          batteryHealthPct: v.condition === 'PRE_OWNED' ? Number(v.batteryHealthPct) : null,
          cosmeticCondition: v.condition === 'PRE_OWNED' ? v.cosmeticCondition : null,
          defectsOrIssues: v.condition === 'PRE_OWNED' ? v.defectsOrIssues : null,
          functionalCondition: v.condition === 'PRE_OWNED' ? v.functionalCondition : null,
        })),
        ...(!savedProductId && pendingInitialUrl.trim()
          ? { imageUrls: [{ url: pendingInitialUrl.trim(), isPrimary: true }] }
          : {}),
      };

      const saved = savedProductId
        ? await apiRequest<Product>(`/admin/products/${savedProductId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<Product>('/admin/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      setSavedProductId(saved.id);
      setImages(saved.images || []);
      await onSaved();
      if (savedProductId) {
        onClose();
      } else {
        setImgNotice('Product saved! You can now upload or reorder additional product images below, or close.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !savedProductId) return;
    setImgNotice(null);
    setError(null);
    const fd = new FormData();
    Array.from(files).forEach((f) => fd.append('images', f));
    try {
      const created = await apiRequest<ProductImage[]>(
        `/admin/products/${savedProductId}/images/upload`,
        { method: 'POST', body: fd }
      );
      setImages((prev) => [...prev, ...created]);
      await onSaved();
      setImgNotice(`Uploaded ${created.length} image(s) to Cloudinary.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    }
  };

  const handleAddImageUrl = async () => {
    if (!newImageUrl.trim() || !savedProductId) return;
    setError(null);
    try {
      const img = await apiRequest<ProductImage>(`/admin/products/${savedProductId}/images/url`, {
        method: 'POST',
        body: JSON.stringify({ url: newImageUrl.trim() }),
      });
      setImages((prev) => [...prev, img]);
      setNewImageUrl('');
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to attach image URL.');
    }
  };

  const handleSetPrimary = async (imageId: string) => {
    if (!savedProductId) return;
    const updated = await apiRequest<ProductImage[]>(
      `/admin/products/${savedProductId}/images/${imageId}/primary`,
      { method: 'PATCH' }
    );
    setImages(updated);
    await onSaved();
  };

  const handleMoveImage = async (idx: number, dir: -1 | 1) => {
    if (!savedProductId) return;
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setImages(copy);
    const updated = await apiRequest<ProductImage[]>(
      `/admin/products/${savedProductId}/images/reorder`,
      {
        method: 'PATCH',
        body: JSON.stringify({ imageIds: copy.map((i) => i.id) }),
      }
    );
    setImages(updated);
    await onSaved();
  };

  const handleReplaceImage = async (imageId: string, file: File) => {
    if (!savedProductId) return;
    const fd = new FormData();
    fd.append('image', file);
    try {
      const upd = await apiRequest<ProductImage>(
        `/admin/products/${savedProductId}/images/${imageId}/replace`,
        { method: 'POST', body: fd }
      );
      setImages((prev) => prev.map((img) => (img.id === imageId ? upd : img)));
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to replace image.');
    }
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!savedProductId) return;
    await apiRequest(`/admin/products/${savedProductId}/images/${imageId}`, { method: 'DELETE' });
    setImages((prev) => prev.filter((img) => img.id !== imageId));
    await onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 shadow-elevated space-y-6">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-4">
          <h2 className="text-xl font-bold text-brand-black">
            {savedProductId ? 'Edit iPod Listing & Media' : 'Add New iPod Listing'}
          </h2>
          <button type="button" onClick={onClose} className="p-2 rounded-full hover:bg-neutral-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}
        {imgNotice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-medium">
            {imgNotice}
          </div>
        )}

        <form onSubmit={handleSaveProduct} className="space-y-6">
          {/* Core Listing Fields */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold block mb-1">Product Name *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Apple iPod Classic 5.5th Gen Enhanced"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
              />
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">Category *</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">Generation *</label>
              <input
                required
                value={generation}
                onChange={(e) => setGeneration(e.target.value)}
                placeholder="5th Gen / 7th Gen / 4th Gen"
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
              />
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">Primary Condition *</label>
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as ConditionType)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
              >
                <option value="PRE_OWNED">Pre-Owned</option>
                <option value="NEW">Brand New</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">Warranty Duration *</label>
              <input
                required
                value={warrantyDuration}
                onChange={(e) => setWarrantyDuration(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
              />
            </div>

            <div>
              <label className="text-xs font-semibold block mb-1">Listing Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED')}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
              >
                <option value="PUBLISHED">Published (Visible in Store)</option>
                <option value="DRAFT">Draft (Hidden)</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>

            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                Feature in Homepage Collections
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-semibold block mb-1">Description *</label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
              />
            </div>

            {!savedProductId && (
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold block mb-1">
                  Initial Image URL (Optional — or upload via Cloudinary right after saving)
                </label>
                <input
                  type="url"
                  value={pendingInitialUrl}
                  onChange={(e) => setPendingInitialUrl(e.target.value)}
                  placeholder="https://res.cloudinary.com/..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
                />
              </div>
            )}
          </div>

          {/* Technical Specifications */}
          <div className="space-y-2 border-t border-neutral-200 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">Technical Specifications</h3>
              <button
                type="button"
                onClick={() => setSpecsList((s) => [...s, { key: '', value: '' }])}
                className="text-xs font-semibold text-brand-blue inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Spec
              </button>
            </div>
            <div className="space-y-2">
              {specsList.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <input
                    value={row.key}
                    onChange={(e) =>
                      setSpecsList((s) => s.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r)))
                    }
                    placeholder="Spec name (e.g. Display)"
                    className="col-span-5 px-3 py-1.5 text-xs rounded-lg border border-neutral-300"
                  />
                  <input
                    value={row.value}
                    onChange={(e) =>
                      setSpecsList((s) => s.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))
                    }
                    placeholder="Value (e.g. 2.5-inch Color LCD)"
                    className="col-span-6 px-3 py-1.5 text-xs rounded-lg border border-neutral-300"
                  />
                  <button
                    type="button"
                    onClick={() => setSpecsList((s) => s.filter((_, i) => i !== idx))}
                    className="col-span-1 text-red-500 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Variants Editor (independent price, inventory, condition) */}
          <div className="space-y-3 border-t border-neutral-200 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Variants / Configurations</h3>
                <p className="text-[11px] text-neutral-500">
                  Each variant carries independent pricing, stock, and condition (battery &amp;
                  defects mandatory for Pre-Owned).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariants((v) => [...v, makeEmptyVariant(v.length)])}
                className="px-3 py-1.5 rounded-full bg-brand-metallic text-xs font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Variant
              </button>
            </div>

            {variants.map((v, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-brand-black">Variant #{idx + 1}</span>
                  {variants.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setVariants((list) => list.filter((_, i) => i !== idx))}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                <div className="grid sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="font-medium block mb-1">SKU *</label>
                    <input
                      required
                      value={v.sku}
                      onChange={(e) => updateVariant(idx, { sku: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Condition *</label>
                    <select
                      value={v.condition}
                      onChange={(e) =>
                        updateVariant(idx, { condition: e.target.value as ConditionType })
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white"
                    >
                      <option value="PRE_OWNED">Pre-Owned</option>
                      <option value="NEW">Brand New</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Storage *</label>
                    <input
                      required
                      value={v.storageCapacity}
                      onChange={(e) => updateVariant(idx, { storageCapacity: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Colour *</label>
                    <input
                      required
                      value={v.color}
                      onChange={(e) => updateVariant(idx, { color: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Price (INR ₹) *</label>
                    <input
                      required
                      type="number"
                      min={1}
                      value={v.priceInr}
                      onChange={(e) => updateVariant(idx, { priceInr: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Discounted Price (₹)</label>
                    <input
                      type="number"
                      min={1}
                      value={v.discountedPriceInr}
                      onChange={(e) => updateVariant(idx, { discountedPriceInr: e.target.value })}
                      placeholder="Optional"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-medium block mb-1">Available Stock *</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={v.stock}
                      onChange={(e) => updateVariant(idx, { stock: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-1.5 font-medium">
                      <input
                        type="checkbox"
                        checked={v.isDefault}
                        onChange={(e) =>
                          setVariants((list) =>
                            list.map((row, rIdx) => ({
                              ...row,
                              isDefault: rIdx === idx ? e.target.checked : false,
                            }))
                          )
                        }
                      />
                      Default
                    </label>
                  </div>
                </div>

                {v.condition === 'PRE_OWNED' && (
                  <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-amber-200 bg-amber-50/40 p-3 rounded-xl text-xs">
                    <div>
                      <label className="font-semibold text-amber-900 block mb-1">
                        Battery Health (%) *
                      </label>
                      <input
                        required
                        type="number"
                        min={1}
                        max={100}
                        value={v.batteryHealthPct}
                        onChange={(e) => updateVariant(idx, { batteryHealthPct: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-amber-900 block mb-1">
                        Cosmetic Condition *
                      </label>
                      <select
                        value={v.cosmeticCondition}
                        onChange={(e) =>
                          updateVariant(idx, {
                            cosmeticCondition: e.target.value as CosmeticConditionType,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
                      >
                        <option value="LIKE_NEW">Like New</option>
                        <option value="EXCELLENT">Excellent</option>
                        <option value="GOOD">Good</option>
                        <option value="FAIR">Fair</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-amber-900 block mb-1">
                        Disclosed Defects / Issues *
                      </label>
                      <input
                        required
                        value={v.defectsOrIssues}
                        onChange={(e) => updateVariant(idx, { defectsOrIssues: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-amber-900 block mb-1">
                        Functional Condition *
                      </label>
                      <input
                        required
                        value={v.functionalCondition}
                        onChange={(e) => updateVariant(idx, { functionalCondition: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full border border-neutral-300 text-xs font-semibold"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-full bg-brand-blue text-white text-xs font-semibold"
            >
              {saving ? 'Saving...' : savedProductId ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </form>

        {/* Image Management Section (Available once Product Exists) */}
        {savedProductId && (
          <div className="border-t border-neutral-200 pt-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <ImagePlus className="w-4 h-4 text-brand-blue" /> Product Images (Cloudinary &amp;
                  URLs)
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Cloudinary status:{' '}
                  <strong>
                    {cloudinaryConfigured ? 'Configured & Ready' : 'Not Configured (Use URLs or configure Cloudinary keys in .env)'}
                  </strong>
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-black text-white text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Files (Cloudinary)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  multiple
                  onChange={(e) => handleFileUpload(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <input
                type="url"
                value={newImageUrl}
                onChange={(e) => setNewImageUrl(e.target.value)}
                placeholder="Or paste permanent image URL (https://...)"
                className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-neutral-300"
              />
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="px-4 py-2 rounded-xl bg-brand-blue text-white text-xs font-semibold"
              >
                Add URL
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className={`rounded-xl border p-2 space-y-2 ${
                      img.isPrimary ? 'border-brand-blue bg-blue-50/40' : 'border-neutral-200'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.altText || ''}
                      className="w-full h-24 object-cover rounded-lg bg-neutral-100"
                    />
                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(img.id)}
                        className={`inline-flex items-center gap-0.5 font-semibold ${
                          img.isPrimary ? 'text-brand-blue' : 'text-neutral-600'
                        }`}
                      >
                        <Star className="w-3 h-3" /> {img.isPrimary ? 'Primary' : 'Make Primary'}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMoveImage(idx, -1)}
                          disabled={idx === 0}
                          className="p-0.5 disabled:opacity-30"
                          title="Move left"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveImage(idx, 1)}
                          disabled={idx === images.length - 1}
                          className="p-0.5 disabled:opacity-30"
                          title="Move right"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <label title="Replace image" className="p-0.5 cursor-pointer text-brand-blue">
                          <RefreshCw className="w-3 h-3" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files?.[0]) handleReplaceImage(img.id, e.target.files[0]);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteImage(img.id)}
                          className="p-0.5 text-red-600"
                          title="Delete image"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
