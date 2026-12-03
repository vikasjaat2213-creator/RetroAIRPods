import { Heart, MapPin, Package, Plus, Trash2, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

export function AccountPage() {
  const { user, addresses, authLoading, refreshAuthAndData } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [profileMsg, setProfileMsg] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    landmark: '',
    city: 'New Delhi',
    state: 'Delhi',
    pinCode: '',
    isDefault: true,
  });

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email || '');
      setPhone(user.phone ? user.phone.slice(-10) : '');
    }
  }, [user]);

  if (authLoading) {
    return <div className="max-w-5xl mx-auto px-4 py-16 text-sm text-neutral-500">Loading account...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    try {
      await apiRequest('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ name, email: email || null, phone: phone || null }),
      });
      await refreshAuthAndData();
      setProfileMsg('Profile saved.');
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          ...(user.hasPassword ? { currentPassword } : {}),
          newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      await refreshAuthAndData();
      setPwMsg('Password updated.');
    } catch (err) {
      setPwMsg(err instanceof Error ? err.message : 'Failed to update password.');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/auth/addresses', {
      method: 'POST',
      body: JSON.stringify(addrForm),
    });
    setShowAddrForm(false);
    setAddrForm({
      fullName: '',
      phone: '',
      line1: '',
      line2: '',
      landmark: '',
      city: 'New Delhi',
      state: 'Delhi',
      pinCode: '',
      isDefault: false,
    });
    await refreshAuthAndData();
  };

  const handleDeleteAddress = async (id: string) => {
    await apiRequest(`/auth/addresses/${id}`, { method: 'DELETE' });
    await refreshAuthAndData();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">My Account</p>
          <h1 className="mt-1 text-3xl font-bold text-brand-black">Welcome, {user.name}</h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to="/orders"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-metallic hover:bg-neutral-200 text-xs font-semibold"
          >
            <Package className="w-4 h-4 text-brand-blue" /> Order History
          </Link>
          <Link
            to="/wishlist"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-brand-metallic hover:bg-neutral-200 text-xs font-semibold"
          >
            <Heart className="w-4 h-4 text-brand-orange" /> Wishlist
          </Link>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Profile Form */}
        <form onSubmit={handleSaveProfile} className="rounded-2xl border border-neutral-200 p-6 space-y-4 bg-white">
          <div className="flex items-center gap-2 font-bold text-lg">
            <User className="w-5 h-5 text-brand-blue" /> Profile Details
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-700 block mb-1">Full Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-700 block mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-700 block mb-1">Mobile Number</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
            />
          </div>
          {profileMsg && <p className="text-xs font-medium text-brand-blue">{profileMsg}</p>}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold"
          >
            Save Profile
          </button>
        </form>

        {/* Password Form */}
        <form onSubmit={handleChangePassword} className="rounded-2xl border border-neutral-200 p-6 space-y-4 bg-white">
          <h2 className="font-bold text-lg">
            {user.hasPassword ? 'Change Account Password' : 'Set a Password'}
          </h2>
          {user.hasPassword && (
            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">
                Current Password
              </label>
              <input
                required
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
              />
            </div>
          )}
          <div>
            <label className="text-xs font-medium text-neutral-700 block mb-1">
              New Password (min 8 chars, letters + digits)
            </label>
            <input
              required
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
            />
          </div>
          {pwMsg && <p className="text-xs font-medium text-brand-blue">{pwMsg}</p>}
          <button
            type="submit"
            className="px-5 py-2.5 rounded-full bg-brand-blue text-white text-xs font-semibold"
          >
            Update Password
          </button>
        </form>
      </div>

      {/* Saved Addresses */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-brand-black inline-flex items-center gap-2">
            <MapPin className="w-5 h-5 text-brand-blue" /> Saved Delivery Addresses
          </h2>
          <button
            type="button"
            onClick={() => setShowAddrForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-black text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" /> Add Address
          </button>
        </div>

        {showAddrForm && (
          <form onSubmit={handleAddAddress} className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-5 grid sm:grid-cols-2 gap-3">
            <input
              required
              placeholder="Recipient Name"
              value={addrForm.fullName}
              onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })}
              className="px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            />
            <input
              required
              placeholder="10-digit Mobile"
              value={addrForm.phone}
              onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
              className="px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            />
            <input
              required
              placeholder="Address Line 1"
              value={addrForm.line1}
              onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
              className="sm:col-span-2 px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            />
            <input
              placeholder="Address Line 2 (Optional)"
              value={addrForm.line2}
              onChange={(e) => setAddrForm({ ...addrForm, line2: e.target.value })}
              className="px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            />
            <input
              required
              placeholder="City"
              value={addrForm.city}
              onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
              className="px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            />
            <select
              value={addrForm.state}
              onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
              className="px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            >
              <option value="Delhi">Delhi</option>
              <option value="Haryana">Haryana</option>
            </select>
            <input
              required
              maxLength={6}
              placeholder="6-digit PIN Code"
              value={addrForm.pinCode}
              onChange={(e) => setAddrForm({ ...addrForm, pinCode: e.target.value.replace(/\D/g, '') })}
              className="px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white font-mono"
            />
            <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={addrForm.isDefault}
                onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
              />
              Set as default address
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-full bg-brand-blue text-white text-xs font-semibold"
              >
                Save Address
              </button>
            </div>
          </form>
        )}

        {addresses.length === 0 ? (
          <p className="text-sm text-neutral-500">No saved delivery addresses yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {addresses.map((addr) => (
              <div key={addr.id} className="rounded-2xl border border-neutral-200 p-4 bg-white space-y-1.5 relative">
                {addr.isDefault && (
                  <span className="inline-block px-2 py-0.5 rounded-full bg-blue-50 text-brand-blue text-[10px] font-bold">
                    DEFAULT
                  </span>
                )}
                <p className="font-semibold text-sm">{addr.fullName}</p>
                <p className="text-xs text-neutral-600">{addr.line1}</p>
                {addr.line2 && <p className="text-xs text-neutral-600">{addr.line2}</p>}
                <p className="text-xs text-neutral-600">
                  {addr.city}, {addr.state} — {addr.pinCode}
                </p>
                <p className="text-xs text-neutral-500 font-mono">+{addr.phone}</p>
                <button
                  type="button"
                  onClick={() => handleDeleteAddress(addr.id)}
                  className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 pt-2"
                >
                  <Trash2 className="w-3 h-3" /> Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
