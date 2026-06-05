import { useState, useEffect } from 'react';
import { auth, onAuthStateChanged, signOut } from './firebase-admin';
import { AdminLogin } from './components/AdminLogin';
import { AdminDashboard } from './components/AdminDashboard';
import type { User } from 'firebase/auth';

export default function AdminApp() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      console.log('[Admin] auth state:', u?.email, u?.uid, 'isAnon:', u?.isAnonymous);
      // Only treat as logged in if they have a real email (not anonymous)
      setUser(u && u.email ? u : null);
      setLoading(false);
    });
    return unsub;
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#ece5de] flex items-center justify-center">
        <div className="text-[#8d654c] text-lg">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <AdminLogin onLogin={setUser} />;
  }

  return <AdminDashboard user={user} onSignOut={() => signOut(auth)} />;
}
