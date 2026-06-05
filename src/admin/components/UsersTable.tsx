import type { UserRecord } from '../hooks/useMetrics';

interface Props {
  users: UserRecord[];
}

function fmt(d: any): string {
  if (!d) return '—';
  // Handle Firestore Timestamp objects
  const date = d?.toDate ? d.toDate() : d instanceof Date ? d : new Date(d);
  return isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function UsersTable({ users }: Props) {
  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <div className="p-5 border-b border-[#ece5de]">
        <h3 className="font-semibold text-[#8d654c]">Users ({users.length})</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#ece5de]/60">
            <tr>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">UID</th>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">Consent Date</th>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">Cloud Sync</th>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">Reminders</th>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">Frequency</th>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">Time</th>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">FCM Token</th>
              <th className="text-left px-4 py-3 text-[#8d654c]/70 font-semibold">Last Notified</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ece5de]/60">
            {users.map(u => (
              <tr key={u.uid} className="hover:bg-[#ece5de]/20">
                <td className="px-4 py-3 font-mono text-xs text-[#8d654c]/60">{u.uid.slice(0, 12)}...</td>
                <td className="px-4 py-3 text-[#8d654c]">{fmt(u.cloudSyncConsentAt)}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.cloudSyncEnabled ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-500'}`}>
                    {u.cloudSyncEnabled ? 'ON' : 'OFF'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.notificationPrefs?.reminders ? 'bg-[#ffb757]/20 text-[#8d654c]' : 'bg-[#ece5de] text-[#8d654c]/50'}`}>
                    {u.notificationPrefs?.reminders ? 'ON' : 'OFF'}
                  </span>
                </td>
                <td className="px-4 py-3 text-[#8d654c] capitalize">{u.notificationPrefs?.frequency ?? '—'}</td>
                <td className="px-4 py-3 text-[#8d654c] capitalize">{u.notificationPrefs?.timePreference ?? '—'}</td>
                <td className="px-4 py-3">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.fcmToken ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-500'}`}>
                    {u.fcmToken ? '✓ Yes' : '✗ No'}
                  </span>
                </td>
                <td className="px-4 py-3 text-[#8d654c]/60 text-xs">{fmt(u.notificationPrefs?.lastNotifiedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {users.length === 0 && (
          <p className="text-center text-[#8d654c]/40 py-8 text-sm">No users found</p>
        )}
      </div>
    </div>
  );
}
