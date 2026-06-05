import { useState } from 'react';
import { auth, signInWithEmailAndPassword } from '../firebase-admin';
import type { User } from 'firebase/auth';

interface Props {
  onLogin: (user: User) => void;
}

export function AdminLogin({ onLogin }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      onLogin(cred.user);
    } catch {
      setError('Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#ece5de] flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-[#ffb757] rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-white text-2xl font-bold">M</span>
          </div>
          <h1 className="text-2xl font-bold text-[#8d654c]">MindCheck Admin</h1>
          <p className="text-[#8d654c]/60 text-sm mt-1">TRANSiT Lab · IIT Kanpur</p>
        </div>

        <form onSubmit={handleLogin} className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-[#8d654c] mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              className="w-full px-4 py-3 rounded-xl border border-[#ddc4af]/40 bg-[#ece5de]/40 text-[#8d654c] focus:outline-none focus:border-[#ffb757]"
              placeholder="admin@iitk.ac.in"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-[#8d654c] mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              className="w-full px-4 py-3 rounded-xl border border-[#ddc4af]/40 bg-[#ece5de]/40 text-[#8d654c] focus:outline-none focus:border-[#ffb757]"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-red-500 text-sm text-center">{error}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-[#ffb757] text-white rounded-xl font-semibold disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
