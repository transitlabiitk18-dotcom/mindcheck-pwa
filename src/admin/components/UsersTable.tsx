import { useState, useMemo } from 'react';
import type { UserRecord } from '../hooks/useMetrics';

function CopyUID({ uid }: { uid: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(uid).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="flex items-center gap-1.5 group">
      <span className="font-mono text-xs text-[#8d654c]/60">{uid.slice(0, 12)}...</span>
      <button
        onClick={copy}
        title="Copy UID"
        className="opacity-0 group-hover:opacity-100 transition-opacity text-[#8d654c]/40 hover:text-[#ffb757]"
      >
        {copied ? (
          <span className="text-green-500 text-xs font-semibold">✓</span>
        ) : (
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </button>
    </div>
  );
}

interface Props {
  users: UserRecord[];
}

function fmt(d: any): string {
  if (!d) return '—';
  const date = d?.toDate ? d.toDate() : d instanceof Date ? d : new Date(d);
  return isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Filters {
  cloudSync: '' | 'on' | 'off';
  reminders: '' | 'on' | 'off';
  fcmToken: '' | 'yes' | 'no';
  frequency: string;
  timePreference: string;
}

const EMPTY_FILTERS: Filters = {
  cloudSync: '',
  reminders: '',
  fcmToken: '',
  frequency: '',
  timePreference: '',
};

function FilterSelect({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className="mt-1 text-xs px-1.5 py-0.5 rounded border border-[#ddc4af]/40 bg-white text-[#8d654c] focus:outline-none focus:border-[#ffb757] w-full"
    >
      <option value="">All</option>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function UsersTable({ users }: Props) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [sortBy, setSortBy] = useState<'date' | 'frequency' | 'time'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const set = (key: keyof Filters) => (val: string) =>
    setFilters(prev => ({ ...prev, [key]: val }));

  const filtered = useMemo(() => {
    let result = [...users];

    if (filters.cloudSync === 'on') result = result.filter(u => u.cloudSyncEnabled);
    if (filters.cloudSync === 'off') result = result.filter(u => !u.cloudSyncEnabled);
    if (filters.reminders === 'on') result = result.filter(u => u.notificationPrefs?.reminders);
    if (filters.reminders === 'off') result = result.filter(u => !u.notificationPrefs?.reminders);
    if (filters.fcmToken === 'yes') result = result.filter(u => u.fcmToken);
    if (filters.fcmToken === 'no') result = result.filter(u => !u.fcmToken);
    if (filters.frequency) result = result.filter(u => u.notificationPrefs?.frequency === filters.frequency);
    if (filters.timePreference) result = result.filter(u => u.notificationPrefs?.timePreference === filters.timePreference);

    result.sort((a, b) => {
      let va: any, vb: any;
      if (sortBy === 'date') {
        va = a.firstSeenAt?.getTime?.() ?? 0;
        vb = b.firstSeenAt?.getTime?.() ?? 0;
      } else if (sortBy === 'frequency') {
        va = a.notificationPrefs?.frequency ?? '';
        vb = b.notificationPrefs?.frequency ?? '';
      } else {
        va = a.notificationPrefs?.timePreference ?? '';
        vb = b.notificationPrefs?.timePreference ?? '';
      }
      return sortDir === 'asc' ? (va > vb ? 1 : -1) : (va < vb ? 1 : -1);
    });

    return result;
  }, [users, filters, sortBy, sortDir]);

  const hasFilters = Object.values(filters).some(v => v !== '');

  const toggleSort = (col: 'date' | 'frequency' | 'time') => {
    if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(col); setSortDir('desc'); }
  };

  const SortIcon = ({ col }: { col: 'date' | 'frequency' | 'time' }) =>
    sortBy === col ? <span className="ml-1">{sortDir === 'asc' ? '↑' : '↓'}</span> : null;

  return (
    <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
      <div className="p-5 border-b border-[#ece5de] flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-[#8d654c]">Users ({filtered.length} / {users.length})</h3>
          <p className="text-xs text-[#8d654c]/40 mt-0.5">Use dropdowns in column headers to filter</p>
        </div>
        {hasFilters && (
          <button
            onClick={() => setFilters(EMPTY_FILTERS)}
            className="text-xs text-[#ffb757] font-semibold border border-[#ffb757]/40 px-3 py-1 rounded-lg"
          >
            Clear filters
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#ece5de]/60">
            <tr>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold">UID</th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold cursor-pointer" onClick={() => toggleSort('date')}>
                First Seen <SortIcon col="date" />
              </th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold">Consent Date</th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold">Cloud Sync</th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold">Reminders</th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold cursor-pointer" onClick={() => toggleSort('frequency')}>
                Frequency <SortIcon col="frequency" />
              </th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold cursor-pointer" onClick={() => toggleSort('time')}>
                Time <SortIcon col="time" />
              </th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold">FCM Token</th>
              <th className="text-left px-4 py-2 text-[#8d654c]/70 font-semibold">Last Notified</th>
            </tr>
            {/* Filter row */}
            <tr className="bg-[#ece5de]/30">
              <td className="px-4 pb-2" />
              <td className="px-4 pb-2" />
              <td className="px-4 pb-2">
                <FilterSelect value={filters.cloudSync} onChange={set('cloudSync')} options={[{ value: 'on', label: 'ON' }, { value: 'off', label: 'OFF' }]} />
              </td>
              <td className="px-4 pb-2">
                <FilterSelect value={filters.reminders} onChange={set('reminders')} options={[{ value: 'on', label: 'ON' }, { value: 'off', label: 'OFF' }]} />
              </td>
              <td className="px-4 pb-2">
                <FilterSelect value={filters.frequency} onChange={set('frequency')} options={[
                  { value: 'weekly', label: 'Weekly' },
                  { value: 'twice-weekly', label: 'Twice-weekly' },
                  { value: 'monthly', label: 'Monthly' },
                ]} />
              </td>
              <td className="px-4 pb-2">
                <FilterSelect value={filters.timePreference} onChange={set('timePreference')} options={[
                  { value: 'morning', label: 'Morning' },
                  { value: 'afternoon', label: 'Afternoon' },
                  { value: 'night', label: 'Evening' },
                ]} />
              </td>
              <td className="px-4 pb-2">
                <FilterSelect value={filters.fcmToken} onChange={set('fcmToken')} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
              </td>
              <td className="px-4 pb-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ece5de]/60">
            {filtered.map(u => (
              <tr key={u.uid} className="hover:bg-[#ece5de]/20">
                <td className="px-4 py-3"><CopyUID uid={u.uid} /></td>
                <td className="px-4 py-3 text-[#8d654c]">{fmt(u.firstSeenAt)}</td>
                <td className="px-4 py-3 text-[#8d654c]/60">{fmt(u.cloudSyncConsentAt)}</td>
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
        {filtered.length === 0 && (
          <p className="text-center text-[#8d654c]/40 py-8 text-sm">No users match the current filters</p>
        )}
      </div>
    </div>
  );
}
