import { Lock, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RetroPodsLogo } from '../../components/RetroPodsLogo';
import { apiRequest } from '../../lib/api';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1115] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md rounded-3xl bg-[#181A20] border border-white/10 p-8 shadow-elevated space-y-6 text-white">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <RetroPodsLogo dark size="md" />
          </div>
          <h1 className="text-xl font-bold tracking-tight pt-2">Administrator Portal</h1>
          <p className="text-xs text-neutral-400">
            Protected backend-verified access. Public registration is disabled.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-3 text-xs text-red-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-neutral-300 block mb-1.5">
              Administrator Email
            </label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="username"
              className="w-full px-4 py-2.5 text-sm rounded-xl bg-black/40 border border-white/15 text-white focus:outline-none focus:border-brand-blue"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-neutral-300 block mb-1.5">
              Password
            </label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full px-4 py-2.5 text-sm rounded-xl bg-black/40 border border-white/15 text-white focus:outline-none focus:border-brand-blue"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full bg-brand-blue hover:bg-brand-blue-dark text-white text-sm font-semibold transition-colors"
          >
            <Lock className="w-4 h-4" />
            {loading ? 'Verifying...' : 'Sign In to Dashboard'}
          </button>
        </form>

        <div className="text-center pt-2 border-t border-white/10">
          <Link to="/" className="text-xs text-neutral-400 hover:text-white">
            ← Return to Customer Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
