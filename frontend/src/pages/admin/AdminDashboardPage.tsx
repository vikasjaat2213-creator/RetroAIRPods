import {
  Bell,
  Box,
  CheckCircle2,
  FileText,
  FolderPlus,
  KeyRound,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  Pencil,
  Plus,
  Settings,
  ShoppingBag,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RetroPodsLogo } from '../../components/RetroPodsLogo';
import { apiRequest } from '../../lib/api';
import { formatDate, formatInr, formatStatusLabel } from '../../lib/format';
import type { Category, Order, Product } from '../../types/api';
import { AdminProductModal } from './AdminProductModal';

type TabKey = 'overview' | 'products' | 'orders' | 'cancellations' | 'settings' | 'security';

interface IntegrationsStatus {
  payment: {
    activeProvider: string;
    environment: string;
    configured: boolean;
  };
  cloudinary: { configured: boolean };
  email: { configured: boolean };
  whatsappCloud: { configured: boolean; supportNumberConfigured: boolean };
  googleAuth: { configured: boolean };
  shiprocket: { configured: boolean; mode: string };
}

interface OverviewData {
  kpis: {
    totalProducts: number;
    publishedProducts: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    pendingCancellations: number;
    grossSalesInr: number;
    collectedOnlineInr: number;
    pendingCodCollectionInr: number;
    totalStockUnits: number;
    outOfStockCount: number;
    lowStockCount: number;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    orderStatus: string;
    paymentStatus: string;
    totalAmountInr: number;
    createdAt: string;
  }>;
  integrations: IntegrationsStatus;
}

interface CancellationRow {
  id: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  adminNote: string | null;
  refundProcessed: boolean;
  refundReference: string | null;
  createdAt: string;
  order: Order;
}

interface AdminSettingsPayload {
  settings: {
    storeName: string;
    tagline: string;
    supportEmail: string;
    whatsappNumber: string;
    warehouseCity: string;
    warehouseAddress: string;
    codAdvanceInr: number;
    fullPaymentDiscountInr: number;
    shippingFeeInr: number;
    announcementBanner: string | null;
    announcementActive: boolean;
    delhiCheckoutEnabled: boolean;
    haryanaVisible: boolean;
    haryanaCheckoutEnabled: boolean;
    gstConfigured: boolean;
    gstin: string | null;
    gstLegalName: string | null;
    gstRegisteredState: string | null;
    gstProfessionalReviewed: boolean;
    noReturnPolicySummary: string;
    cancellationPolicySummary: string;
    shippingPolicySummary: string;
  };
  integrations: IntegrationsStatus;
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [adminUser, setAdminUser] = useState<{ id: string; name: string; email: string } | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [cancellations, setCancellations] = useState<CancellationRow[]>([]);
  const [settingsData, setSettingsData] = useState<AdminSettingsPayload | null>(null);
  const [notificationLogs, setNotificationLogs] = useState<
    Array<{
      id: string;
      channel: string;
      eventType: string;
      recipient: string;
      status: string;
      errorMessage: string | null;
      createdAt: string;
      order?: { orderNumber: string } | null;
    }>
  >([]);

  const [editingProduct, setEditingProduct] = useState<Product | null | undefined>(undefined);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [orderFilterStatus, setOrderFilterStatus] = useState('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [courierForm, setCourierForm] = useState({
    courierCompany: '',
    trackingId: '',
    trackingUrl: '',
  });
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwStatus, setPwStatus] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [ov, prods, cats, ords, cancels, sets, logs] = await Promise.all([
      apiRequest<OverviewData>('/admin/overview'),
      apiRequest<Product[]>('/admin/products'),
      apiRequest<Category[]>('/admin/categories'),
      apiRequest<Order[]>(
        `/admin/orders?orderStatus=${encodeURIComponent(orderFilterStatus)}&search=${encodeURIComponent(
          orderSearch
        )}`
      ),
      apiRequest<CancellationRow[]>('/admin/cancellations'),
      apiRequest<AdminSettingsPayload>('/admin/settings'),
      apiRequest<typeof notificationLogs>('/admin/notifications'),
    ]);
    setOverview(ov);
    setProducts(prods);
    setCategories(cats);
    setOrders(ords);
    setCancellations(cancels);
    setSettingsData(sets);
    setNotificationLogs(logs);
  }, [orderFilterStatus, orderSearch]);

  useEffect(() => {
    apiRequest<{ admin: { id: string; name: string; email: string } }>('/admin/auth/me')
      .then((res) => {
        setAdminUser(res.admin);
        return loadAll();
      })
      .catch(() => {
        navigate('/admin/login');
      });
  }, [navigate, loadAll]);

  const handleLogout = async () => {
    await apiRequest('/admin/auth/logout', { method: 'POST' });
    navigate('/admin/login');
  };

  const handleToggleProductStatus = async (p: Product) => {
    const next = p.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    await apiRequest(`/admin/products/${p.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: next }),
    });
    await loadAll();
  };

  const handleDeleteProduct = async (id: string) => {
    await apiRequest(`/admin/products/${id}`, { method: 'DELETE' });
    await loadAll();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    await apiRequest('/admin/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName, description: newCatDesc }),
    });
    setNewCatName('');
    setNewCatDesc('');
    await loadAll();
  };

  const handleUpdateOrderStatus = async (orderNumber: string, orderStatus: string) => {
    setBannerMsg(null);
    try {
      await apiRequest(`/admin/orders/${orderNumber}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ orderStatus }),
      });
      await loadAll();
      setBannerMsg(`Order ${orderNumber} updated to ${orderStatus}.`);
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleUpdatePaymentStatus = async (orderNumber: string, paymentStatus: string) => {
    await apiRequest(`/admin/orders/${orderNumber}/payment-status`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentStatus }),
    });
    await loadAll();
  };

  const handleAssignShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    await apiRequest(`/admin/orders/${selectedOrder.orderNumber}/shipping`, {
      method: 'PATCH',
      body: JSON.stringify({
        courierCompany: courierForm.courierCompany,
        trackingId: courierForm.trackingId,
        trackingUrl: courierForm.trackingUrl || null,
        markShipped: true,
      }),
    });
    setSelectedOrder(null);
    setCourierForm({ courierCompany: '', trackingId: '', trackingUrl: '' });
    await loadAll();
  };

  const handleReviewCancellation = async (id: string, decision: 'APPROVE' | 'REJECT') => {
    setBannerMsg(null);
    try {
      const res = await apiRequest<{ refundOutcome?: { message: string } }>(
        `/admin/cancellations/${id}/review`,
        {
          method: 'POST',
          body: JSON.stringify({ decision }),
        }
      );
      await loadAll();
      setBannerMsg(
        decision === 'APPROVE'
          ? `Cancellation approved & stock restored. ${res.refundOutcome?.message || ''}`
          : 'Cancellation request declined.'
      );
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Review action failed.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsData) return;
    setBannerMsg(null);
    try {
      await apiRequest('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settingsData.settings),
      });
      await loadAll();
      setBannerMsg('Store and GST settings updated.');
    } catch (err) {
      setBannerMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);
    try {
      await apiRequest('/admin/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwForm),
      });
      setPwForm({ currentPassword: '', newPassword: '' });
      setPwStatus('Admin password rotated cleanly and active sessions refreshed.');
    } catch (err) {
      setPwStatus(err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  if (!adminUser || !overview) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-neutral-600">
        Loading RetroPods Admin Console...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F6F8]">
      {/* Top Admin Header */}
      <header className="bg-brand-black text-white border-b border-white/10 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <RetroPodsLogo dark size="sm" />
            <span className="hidden sm:inline-block px-2.5 py-0.5 rounded-full bg-brand-blue/20 text-brand-blue text-[11px] font-bold uppercase tracking-wider">
              Admin Console
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="text-neutral-400 hidden md:inline">{adminUser.email}</span>
            <Link to="/" className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20">
              View Storefront
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600/90 hover:bg-red-600 text-white font-semibold"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Responsive Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'overview', label: 'Overview', icon: LayoutDashboard },
            { key: 'products', label: `Products (${products.length})`, icon: Box },
            { key: 'orders', label: `Orders (${orders.length})`, icon: ShoppingBag },
            {
              key: 'cancellations',
              label: `Cancellations (${overview.kpis.pendingCancellations})`,
              icon: XCircle,
            },
            { key: 'settings', label: 'Store & GST Settings', icon: Settings },
            { key: 'security', label: 'Notifications & Security', icon: KeyRound },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key as TabKey)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition-colors ${
                  activeTab === tab.key
                    ? 'bg-brand-black text-white'
                    : 'bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {bannerMsg && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-xs font-medium text-brand-blue">
            {bannerMsg}
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Products', val: overview.kpis.totalProducts },
                { label: 'Total Orders', val: overview.kpis.totalOrders },
                { label: 'Pending Orders', val: overview.kpis.pendingOrders },
                { label: 'Delivered Orders', val: overview.kpis.completedOrders },
                { label: 'Gross Sales', val: formatInr(overview.kpis.grossSalesInr) },
                { label: 'Collected Online', val: formatInr(overview.kpis.collectedOnlineInr) },
                {
                  label: 'Pending COD Balance',
                  val: formatInr(overview.kpis.pendingCodCollectionInr),
                },
                {
                  label: 'Live Stock Units',
                  val: `${overview.kpis.totalStockUnits} (${overview.kpis.outOfStockCount} OOS)`,
                },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-2xl bg-white border border-neutral-200 p-5">
                  <p className="text-xs text-neutral-500 font-medium">{kpi.label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-brand-black tabular-nums">
                    {kpi.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              {/* External Integrations Readiness */}
              <div className="rounded-2xl bg-white border border-neutral-200 p-6 space-y-3">
                <h2 className="text-base font-bold">Live Integration Status (.env)</h2>
                <div className="space-y-2 text-xs">
                  {[
                    {
                      name: `Payment Gateway (${overview.integrations.payment.activeProvider.toUpperCase()} • ${overview.integrations.payment.environment})`,
                      ok: overview.integrations.payment.configured,
                    },
                    { name: 'Cloudinary Image Storage', ok: overview.integrations.cloudinary.configured },
                    { name: 'SMTP Transactional Email', ok: overview.integrations.email.configured },
                    {
                      name: 'WhatsApp Business Cloud API',
                      ok: overview.integrations.whatsappCloud.configured,
                    },
                    { name: 'Google Sign-In OAuth', ok: overview.integrations.googleAuth.configured },
                    { name: 'Shiprocket API (Future Hook)', ok: overview.integrations.shiprocket.configured },
                  ].map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between py-2 border-b border-neutral-100 last:border-0"
                    >
                      <span className="font-medium text-neutral-800">{item.name}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-semibold ${
                          item.ok
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {item.ok ? 'Configured' : 'Not Configured'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Orders */}
              <div className="rounded-2xl bg-white border border-neutral-200 p-6 space-y-3">
                <h2 className="text-base font-bold">Recent Orders</h2>
                {overview.recentOrders.length === 0 ? (
                  <p className="text-xs text-neutral-500">No orders placed yet.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {overview.recentOrders.map((o) => (
                      <div
                        key={o.id}
                        className="flex items-center justify-between py-2 border-b border-neutral-100 last:border-0"
                      >
                        <div>
                          <span className="font-mono font-bold">{o.orderNumber}</span>
                          <span className="text-neutral-500 ml-2">{o.customerName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            {formatInr(o.totalAmountInr)}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-neutral-100">
                            {formatStatusLabel(o.orderStatus)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PRODUCTS & CATEGORIES TAB */}
        {activeTab === 'products' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">Products &amp; Inventory ({products.length})</h2>
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-brand-blue text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Add iPod Listing
              </button>
            </div>

            {products.length === 0 ? (
              <div className="rounded-2xl bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-600">
                Database inventory is empty. Click <strong>Add iPod Listing</strong> above to create
                your first product.
              </div>
            ) : (
              <div className="grid gap-4">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-white border border-neutral-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4">
                      {p.primaryImage ? (
                        <img
                          src={p.primaryImage.url}
                          alt={p.name}
                          className="w-16 h-16 rounded-xl object-cover bg-neutral-100"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-brand-metallic flex items-center justify-center text-[10px] font-mono text-neutral-500">
                          No Img
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-sm text-brand-black">{p.name}</h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              p.status === 'PUBLISHED'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-neutral-100 text-neutral-600'
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600">
                          {p.category.name} • {p.generation} • {p.variants.length} variant(s) • Total
                          Stock: <strong>{p.totalStock}</strong>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleProductStatus(p)}
                        className="px-3 py-1.5 rounded-full border border-neutral-300 text-xs font-medium"
                      >
                        {p.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingProduct(p)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brand-metallic text-xs font-semibold"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit &amp; Images
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(p.id)}
                        className="p-2 rounded-full text-red-600 hover:bg-red-50"
                        title="Delete product"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Category Manager (Future Accessories Support) */}
            <div className="rounded-2xl bg-white border border-neutral-200 p-6 space-y-4">
              <h3 className="text-base font-bold flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-brand-blue" /> Categories (Add Accessories &amp;
                More Later)
              </h3>
              <div className="flex flex-wrap gap-2">
                {categories.map((c) => (
                  <span
                    key={c.id}
                    className="px-3 py-1.5 rounded-full bg-brand-metallic text-xs font-semibold"
                  >
                    {c.name} ({c._count?.products ?? 0})
                  </span>
                ))}
              </div>
              <form onSubmit={handleCreateCategory} className="grid sm:grid-cols-12 gap-2">
                <input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="New Category (e.g. Accessories)"
                  className="sm:col-span-4 px-3.5 py-2 text-xs rounded-xl border border-neutral-300"
                />
                <input
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Short description..."
                  className="sm:col-span-6 px-3.5 py-2 text-xs rounded-xl border border-neutral-300"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 py-2 rounded-xl bg-brand-black text-white text-xs font-semibold"
                >
                  Add Category
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ORDERS TAB */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search order #, customer, email, phone, PIN..."
                className="flex-1 min-w-[240px] px-4 py-2 text-sm rounded-full bg-white border border-neutral-300"
              />
              <select
                value={orderFilterStatus}
                onChange={(e) => setOrderFilterStatus(e.target.value)}
                className="px-4 py-2 text-sm rounded-full bg-white border border-neutral-300"
              >
                <option value="ALL">All Statuses</option>
                {[
                  'PENDING',
                  'CONFIRMED',
                  'PROCESSING',
                  'SHIPPED',
                  'OUT_FOR_DELIVERY',
                  'DELIVERED',
                  'CANCELLED',
                ].map((s) => (
                  <option key={s} value={s}>
                    {formatStatusLabel(s)}
                  </option>
                ))}
              </select>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-500">
                No orders match the current filter.
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 pb-3">
                      <div className="space-y-0.5 text-xs">
                        <span className="font-mono text-sm font-bold text-brand-black">
                          {order.orderNumber}
                        </span>
                        <p className="text-neutral-700">
                          <strong>{order.customerName}</strong> • {order.customerEmail} • +
                          {order.customerPhone}
                        </p>
                        <p className="text-neutral-500">
                          {order.shippingLine1}, {order.shippingCity}, {order.shippingState} —{' '}
                          {order.shippingPinCode}
                        </p>
                      </div>

                      <div className="text-right text-xs space-y-1">
                        <p className="font-bold text-base tabular-nums">
                          Total: {formatInr(order.totalAmountInr)}
                        </p>
                        <p>
                          Paid Online: <strong>{formatInr(order.onlinePaidInr)}</strong> | Remaining
                          COD: <strong>{formatInr(order.codRemainingInr)}</strong>
                        </p>
                        <p className="text-neutral-500">{formatDate(order.createdAt)}</p>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      {order.items.map((item) => (
                        <div key={item.id} className="flex justify-between">
                          <span>
                            {item.productNameSnapshot} ({item.storageSnapshot} /{' '}
                            {item.colorSnapshot}) × {item.quantity}
                          </span>
                          <span className="tabular-nums">{formatInr(item.lineTotalInr)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-100 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="font-medium text-neutral-500">Order Status:</label>
                        <select
                          value={order.orderStatus}
                          onChange={(e) =>
                            handleUpdateOrderStatus(order.orderNumber, e.target.value)
                          }
                          className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white font-semibold"
                        >
                          {[
                            'PENDING',
                            'CONFIRMED',
                            'PROCESSING',
                            'SHIPPED',
                            'OUT_FOR_DELIVERY',
                            'DELIVERED',
                            'CANCELLED',
                          ].map((s) => (
                            <option key={s} value={s}>
                              {formatStatusLabel(s)}
                            </option>
                          ))}
                        </select>

                        <label className="font-medium text-neutral-500 ml-2">Payment:</label>
                        <select
                          value={order.paymentStatus}
                          onChange={(e) =>
                            handleUpdatePaymentStatus(order.orderNumber, e.target.value)
                          }
                          className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white font-semibold"
                        >
                          {[
                            'PENDING',
                            'ADVANCE_PAID',
                            'FULLY_PAID',
                            'COD_BALANCE_PENDING',
                            'REFUNDED',
                            'PARTIALLY_REFUNDED',
                          ].map((ps) => (
                            <option key={ps} value={ps}>
                              {formatStatusLabel(ps)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrder(order);
                            setCourierForm({
                              courierCompany: order.courierCompany || '',
                              trackingId: order.trackingId || '',
                              trackingUrl: order.trackingUrl || '',
                            });
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-brand-metallic font-semibold"
                        >
                          <Truck className="w-3.5 h-3.5 text-brand-blue" /> Courier Details
                        </button>
                        <Link
                          to={`/admin/receipt/${encodeURIComponent(order.orderNumber)}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-neutral-300 font-semibold"
                        >
                          <FileText className="w-3.5 h-3.5" /> Receipt
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Courier Modal */}
            {selectedOrder && (
              <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                <form
                  onSubmit={handleAssignShipping}
                  className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-elevated"
                >
                  <h3 className="font-bold text-lg">
                    Courier Tracking — {selectedOrder.orderNumber}
                  </h3>
                  <input
                    required
                    value={courierForm.courierCompany}
                    onChange={(e) =>
                      setCourierForm({ ...courierForm, courierCompany: e.target.value })
                    }
                    placeholder="Courier Company (e.g. Delhivery, BlueDart)"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
                  />
                  <input
                    required
                    value={courierForm.trackingId}
                    onChange={(e) =>
                      setCourierForm({ ...courierForm, trackingId: e.target.value })
                    }
                    placeholder="Tracking ID / AWB"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300 font-mono"
                  />
                  <input
                    type="url"
                    value={courierForm.trackingUrl}
                    onChange={(e) =>
                      setCourierForm({ ...courierForm, trackingUrl: e.target.value })
                    }
                    placeholder="External Tracking URL (Optional)"
                    className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(null)}
                      className="px-4 py-2 rounded-full border border-neutral-300 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-full bg-brand-blue text-white text-xs font-semibold"
                    >
                      Save &amp; Mark Shipped
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* CANCELLATIONS TAB */}
        {activeTab === 'cancellations' && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Cancellation Requests</h2>
            {cancellations.length === 0 ? (
              <div className="rounded-2xl bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-500">
                No customer cancellation requests yet.
              </div>
            ) : (
              cancellations.map((reqRow) => (
                <div
                  key={reqRow.id}
                  className="rounded-2xl bg-white border border-neutral-200 p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs">
                      <span className="font-mono font-bold text-sm">{reqRow.order.orderNumber}</span>
                      <span className="ml-2 text-neutral-600">
                        {reqRow.order.customerName} • Online Paid:{' '}
                        {formatInr(reqRow.order.onlinePaidInr)}
                      </span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-brand-metallic text-xs font-bold">
                      {reqRow.status}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-700">
                    <strong>Reason:</strong> {reqRow.reason}
                  </p>
                  {reqRow.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleReviewCancellation(reqRow.id, 'APPROVE')}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-emerald-600 text-white text-xs font-semibold"
                      >
                        <PackageCheck className="w-3.5 h-3.5" /> Approve, Restore Stock &amp; Refund
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReviewCancellation(reqRow.id, 'REJECT')}
                        className="px-4 py-2 rounded-full border border-red-300 text-red-700 text-xs font-semibold"
                      >
                        Reject Request
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* STORE & GST SETTINGS TAB */}
        {activeTab === 'settings' && settingsData && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl bg-white border border-neutral-200 p-6 space-y-6"
          >
            <h2 className="text-xl font-bold">Store, Pricing, Delivery Coverage &amp; GST</h2>
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="font-semibold block mb-1">Store Name</label>
                <input
                  value={settingsData.settings.storeName}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, storeName: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Support Email</label>
                <input
                  type="email"
                  value={settingsData.settings.supportEmail}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, supportEmail: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">WhatsApp Number</label>
                <input
                  value={settingsData.settings.whatsappNumber}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, whatsappNumber: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300 font-mono"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">COD Advance (INR ₹)</label>
                <input
                  type="number"
                  value={settingsData.settings.codAdvanceInr}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, codAdvanceInr: Number(e.target.value) },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Full Online Discount (INR ₹)</label>
                <input
                  type="number"
                  value={settingsData.settings.fullPaymentDiscountInr}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: {
                        ...settingsData.settings,
                        fullPaymentDiscountInr: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300"
                />
              </div>
              <div>
                <label className="font-semibold block mb-1">Shipping Fee (INR ₹)</label>
                <input
                  type="number"
                  value={settingsData.settings.shippingFeeInr}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: {
                        ...settingsData.settings,
                        shippingFeeInr: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-neutral-300"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="font-semibold block">Announcement Banner</label>
              <input
                value={settingsData.settings.announcementBanner || ''}
                onChange={(e) =>
                  setSettingsData({
                    ...settingsData,
                    settings: { ...settingsData.settings, announcementBanner: e.target.value },
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-neutral-300"
              />
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={settingsData.settings.announcementActive}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, announcementActive: e.target.checked },
                    })
                  }
                />
                Show announcement bar on storefront
              </label>
            </div>

            {/* GST & Interstate Delivery Controls */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 space-y-4 text-xs">
              <h3 className="font-bold text-sm text-brand-black">
                GST Registration &amp; Interstate Delivery Compliance
              </h3>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  value={settingsData.settings.gstin || ''}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, gstin: e.target.value },
                    })
                  }
                  placeholder="15-digit GSTIN (Leave empty if unregistered)"
                  className="px-3 py-2 rounded-xl border border-neutral-300 bg-white font-mono uppercase"
                />
                <input
                  value={settingsData.settings.gstLegalName || ''}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, gstLegalName: e.target.value },
                    })
                  }
                  placeholder="Legal Business Name"
                  className="px-3 py-2 rounded-xl border border-neutral-300 bg-white"
                />
                <input
                  value={settingsData.settings.gstRegisteredState || ''}
                  onChange={(e) =>
                    setSettingsData({
                      ...settingsData,
                      settings: { ...settingsData.settings, gstRegisteredState: e.target.value },
                    })
                  }
                  placeholder="Registered State (Delhi)"
                  className="px-3 py-2 rounded-xl border border-neutral-300 bg-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-2">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsData.settings.delhiCheckoutEnabled}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: {
                          ...settingsData.settings,
                          delhiCheckoutEnabled: e.target.checked,
                        },
                      })
                    }
                  />
                  Delhi Checkout Enabled
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsData.settings.haryanaVisible}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: { ...settingsData.settings, haryanaVisible: e.target.checked },
                      })
                    }
                  />
                  Haryana Visible on Storefront
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsData.settings.gstConfigured}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: { ...settingsData.settings, gstConfigured: e.target.checked },
                      })
                    }
                  />
                  GSTIN Configured (Enables Tax Invoice labels)
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={settingsData.settings.gstProfessionalReviewed}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: {
                          ...settingsData.settings,
                          gstProfessionalReviewed: e.target.checked,
                        },
                      })
                    }
                  />
                  Tax Professional Reviewed Interstate Rules
                </label>
                <label className="inline-flex items-center gap-2 sm:col-span-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={settingsData.settings.haryanaCheckoutEnabled}
                    onChange={(e) =>
                      setSettingsData({
                        ...settingsData,
                        settings: {
                          ...settingsData.settings,
                          haryanaCheckoutEnabled: e.target.checked,
                        },
                      })
                    }
                  />
                  Enable Haryana Interstate Checkout (Blocked unless GSTIN + Tax Review checked)
                </label>
              </div>
            </div>

            <button
              type="submit"
              className="px-6 py-3 rounded-full bg-brand-blue text-white text-xs font-semibold"
            >
              Save Store &amp; GST Settings
            </button>
          </form>
        )}

        {/* NOTIFICATIONS & SECURITY TAB */}
        {activeTab === 'security' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleChangeAdminPassword}
              className="lg:col-span-5 rounded-2xl bg-white border border-neutral-200 p-6 space-y-4 h-fit"
            >
              <h2 className="text-lg font-bold flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-brand-blue" /> Change Admin Password
              </h2>
              <p className="text-xs text-neutral-600">
                Requires at least 10 characters with uppercase, lowercase, digit, and symbol.
                Updating invalidates prior admin tokens.
              </p>
              <input
                required
                type="password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                placeholder="Current Admin Password"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
              />
              <input
                required
                type="password"
                minLength={10}
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                placeholder="New Strong Password"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
              />
              {pwStatus && <p className="text-xs font-medium text-brand-blue">{pwStatus}</p>}
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold"
              >
                Update Admin Password
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl bg-white border border-neutral-200 p-6 space-y-3">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Bell className="w-5 h-5 text-brand-orange" /> Notification Dispatch Audit Logs
              </h2>
              {notificationLogs.length === 0 ? (
                <p className="text-xs text-neutral-500">No notification attempts recorded yet.</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
                  {notificationLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start justify-between gap-3 py-2 border-b border-neutral-100"
                    >
                      <div>
                        <p className="font-semibold">
                          [{log.channel}] {log.eventType} → {log.recipient}
                        </p>
                        {log.errorMessage && (
                          <p className="text-neutral-500 text-[11px]">{log.errorMessage}</p>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold shrink-0 inline-flex items-center gap-1 ${
                          log.status === 'SENT'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" /> {log.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {editingProduct !== undefined && (
        <AdminProductModal
          product={editingProduct}
          categories={categories}
          cloudinaryConfigured={overview.integrations.cloudinary.configured}
          onClose={() => setEditingProduct(undefined)}
          onSaved={loadAll}
        />
      )}
    </div>
  );
}
