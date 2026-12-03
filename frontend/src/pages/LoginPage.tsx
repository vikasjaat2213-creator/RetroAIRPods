import { KeyRound, Mail, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { RetroPodsLogo } from '../components/RetroPodsLogo';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';

type AuthMode = 'email_login' | 'email_register' | 'mobile_otp';

export function LoginPage() {
  const { user, logoutCustomer, refreshAuthAndData } = useStore();
  const navigate = useNavigate();

  const [mode, setMode] = useState<AuthMode>('email_login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'email_login') {
        await apiRequest('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
      } else {
        await apiRequest('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, phone: phone || undefined, password }),
        });
      }
      await refreshAuthAndData();
      navigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async () => {
    setError(null);
    setOtpNotice(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setOtpRequested(true);
      setOtpNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, code: otpCode, name: name || undefined }),
      });
      await refreshAuthAndData();
      navigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (idToken: string) => {
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      await refreshAuthAndData();
      navigate('/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-12 bg-[#FBFBFD]">
      <div className="w-full max-w-md rounded-3xl border border-neutral-200 bg-white p-7 sm:p-8 shadow-elevated space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <RetroPodsLogo size="sm" />
          </div>
          <h1 className="text-2xl font-bold text-brand-black">Customer Account</h1>
          <p className="text-xs text-neutral-600">
            Manage saved addresses, wishlist, order tracking, and verified reviews.
          </p>
        </div>

        {user && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 flex items-center justify-between gap-2">
            <span>
              Signed in as <strong>{user.name}</strong>
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <Link to="/account" className="font-semibold text-brand-blue hover:underline">
                My Account
              </Link>
              <button
                type="button"
                onClick={logoutCustomer}
                className="text-neutral-600 hover:text-brand-black underline"
              >
                Sign out
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-brand-metallic text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('email_login');
              setError(null);
            }}
            className={`py-2 rounded-lg transition-colors inline-flex items-center justify-center gap-1 ${
              mode === 'email_login' ? 'bg-white text-brand-black shadow-sm' : 'text-neutral-600'
            }`}
          >
            <Mail className="w-3.5 h-3.5" /> Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('email_register');
              setError(null);
            }}
            className={`py-2 rounded-lg transition-colors inline-flex items-center justify-center gap-1 ${
              mode === 'email_register' ? 'bg-white text-brand-black shadow-sm' : 'text-neutral-600'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" /> Register
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('mobile_otp');
              setError(null);
            }}
            className={`py-2 rounded-lg transition-colors inline-flex items-center justify-center gap-1 ${
              mode === 'mobile_otp' ? 'bg-white text-brand-black shadow-sm' : 'text-neutral-600'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" /> Mobile OTP
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
            {error}
          </div>
        )}

        {mode !== 'mobile_otp' ? (
          <form onSubmit={handleEmailAuth} className="space-y-3.5">
            {mode === 'email_register' && (
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">Email Address</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
              />
            </div>
            {mode === 'email_register' && (
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Indian Mobile Number (Optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">Password</label>
              <input
                required
                type="password"
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-brand-blue hover:bg-brand-blue-dark text-white text-sm font-semibold transition-colors"
            >
              {loading
                ? 'Please wait...'
                : mode === 'email_login'
                  ? 'Sign In with Email'
                  : 'Create Customer Account'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3.5">
            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">
                Indian Mobile Number
              </label>
              <div className="flex gap-2">
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={loading || phone.length < 10}
                  className="px-4 py-2 rounded-xl bg-brand-black text-white text-xs font-semibold disabled:bg-neutral-300"
                >
                  Send OTP
                </button>
              </div>
            </div>

            {otpNotice && (
              <div className="rounded-xl bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-brand-blue">
                {otpNotice}
              </div>
            )}

            {otpRequested && (
              <>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    Your Name (for new accounts)
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Optional if returning"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-neutral-700 block mb-1">
                    6-Digit OTP Code
                  </label>
                  <input
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 font-mono tracking-widest"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-full bg-brand-blue text-white text-sm font-semibold"
                >
                  Verify OTP &amp; Sign In
                </button>
              </>
            )}
          </form>
        )}

        <div className="relative flex py-1 items-center">
          <div className="flex-grow border-t border-neutral-200" />
          <span className="shrink mx-3 text-[11px] uppercase tracking-wider text-neutral-400">or</span>
          <div className="flex-grow border-t border-neutral-200" />
        </div>

        <GoogleSignInButton onCredential={handleGoogleCredential} />

        <p className="text-center text-xs text-neutral-500">
          Prefer not to register?{' '}
          <Link to="/cart" className="text-brand-blue font-semibold hover:underline">
            Use Guest Checkout →
          </Link>
        </p>
      </div>
    </div>
  );
}
