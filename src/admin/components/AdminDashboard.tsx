import { useState } from 'react';
import type { User } from 'firebase/auth';
import { useMetrics } from '../hooks/useMetrics';
import { StatCard } from './StatCard';
import { SimpleBarChart } from './BarChart';
import { UsersTable } from './UsersTable';

interface Props {
  user: User;
  onSignOut: () => void;
}

const TAB_LABELS: Record<string, string> = {
  home: 'Home',
  checkin: 'Check-in',
  trends: 'Trends',
  profile: 'Profile',
  journal: 'Journal',
  'journal-entries': 'Journal Entries',
};

const FREQ_LABELS: Record<string, string> = {
  weekly: 'Weekly',
  'twice-weekly': 'Twice-weekly',
  monthly: 'Monthly',
};

const TIME_LABELS: Record<string, string> = {
  morning: 'Morning (9 AM)',
  afternoon: 'Afternoon (2 PM)',
  night: 'Evening (8 PM)',
};

const SOURCE_LABELS: Record<string, string> = {
  onboarding: 'Onboarding',
  post_checkin: 'Post Check-in',
  post_ema: 'Post EMA',
};

type Tab = 'overview' | 'notifications' | 'activity' | 'users';

export function AdminDashboard({ user, onSignOut }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [fromDate, setFromDate] = useState('');
  const { metrics, reload } = useMetrics(fromDate || undefined);

  const pct = (n: number) => metrics.totalUsers > 0 ? `${Math.round((n / metrics.totalUsers) * 100)}%` : '0%';

  const sortedDates = Object.entries(metrics.appOpensByDate)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14);

  return (
    <div className="min-h-screen bg-[#ece5de]">
      {/* Header */}
      <header className="bg-white shadow-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-[#ffb757] rounded-lg flex items-center justify-center">
              <span className="text-white text-sm font-bold">M</span>
            </div>
            <div>
              <h1 className="font-bold text-[#8d654c]">MindCheck Admin</h1>
              <p className="text-xs text-[#8d654c]/50">TRANSiT Lab · IIT Kanpur</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-[#8d654c]/60">{user.email}</span>
            {metrics.lastUpdated && (
              <span className="text-xs text-[#8d654c]/40">
                Updated {metrics.lastUpdated.toLocaleTimeString()}
              </span>
            )}
            <button
              onClick={reload}
              disabled={metrics.loading}
              className="px-3 py-1.5 text-xs bg-[#ece5de] text-[#8d654c] rounded-lg font-semibold disabled:opacity-50"
            >
              {metrics.loading ? 'Loading...' : '↻ Refresh'}
            </button>
            <button
              onClick={onSignOut}
              className="px-3 py-1.5 text-xs bg-red-50 text-red-500 rounded-lg font-semibold"
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Date filter */}
        <div className="max-w-7xl mx-auto px-6 pb-3 flex items-center gap-3">
          <label className="text-xs text-[#8d654c]/60 font-medium">Show users created from:</label>
          <input
            type="date"
            value={fromDate}
            onChange={e => setFromDate(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-white text-[#8d654c] focus:outline-none focus:border-[#ffb757]"
          />
          {fromDate && (
            <button onClick={() => setFromDate('')} className="text-xs text-[#8d654c]/50 underline">
              Clear
            </button>
          )}
        </div>

        {/* Nav tabs */}
        <div className="max-w-7xl mx-auto px-6 pb-3 border-t border-[#ece5de] pt-3">
          <div className="inline-flex gap-1 bg-[#ece5de]/60 rounded-xl p-1">
            {(['overview', 'notifications', 'activity', 'users'] as Tab[]).map(t => (
              <button
                key={t}
                onClick={() => setActiveTab(t)}
                className={`px-4 py-2 text-sm font-semibold capitalize rounded-lg transition-all ${
                  activeTab === t
                    ? 'bg-[#ffb757] text-white shadow-sm'
                    : 'text-[#8d654c]/60 hover:text-[#8d654c] hover:bg-white/40'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {metrics.error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-red-600 text-sm">
            Error: {metrics.error}
          </div>
        )}

        {/* ── OVERVIEW ─────────────────────────────────────────────────── */}
        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Total Users" value={metrics.totalUsers} sub="opted-in to cloud sync" />
              <StatCard label="Cloud Sync ON" value={metrics.cloudSyncEnabled} sub={pct(metrics.cloudSyncEnabled)} color="#22c55e" />
              <StatCard label="Cloud Sync OFF" value={metrics.cloudSyncDisabled} sub={pct(metrics.cloudSyncDisabled)} color="#ef4444" />
              <StatCard label="Guided Check-ins" value={metrics.guidedCompleted} sub="completed" color="#8d654c" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SimpleBarChart
                data={metrics.tabVisits}
                title="Tab Visit Distribution"
                labelMap={TAB_LABELS}
              />
              <SimpleBarChart
                data={metrics.consentSources}
                title="Consent Modal Trigger Point"
                labelMap={SOURCE_LABELS}
                color="#8d654c"
              />
            </div>

            {/* Daily app opens */}
            <div className="bg-white rounded-2xl p-5 shadow-sm">
              <h3 className="font-semibold text-[#8d654c] mb-4">Daily App Opens (last 14 days)</h3>
              {sortedDates.length === 0 ? (
                <p className="text-sm text-[#8d654c]/40 text-center py-4">No data yet</p>
              ) : (
                <div className="flex items-end gap-1 h-32">
                  {sortedDates.map(([date, count]) => {
                    const max = Math.max(...sortedDates.map(e => e[1]), 1);
                    return (
                      <div key={date} className="flex-1 flex flex-col items-center gap-1">
                        <span className="text-xs text-[#8d654c]/60">{count}</span>
                        <div
                          className="w-full bg-[#ffb757] rounded-t-sm"
                          style={{ height: `${(count / max) * 80}px` }}
                        />
                        <span className="text-[10px] text-[#8d654c]/40 rotate-45 origin-left">{date.slice(5)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {/* ── NOTIFICATIONS ────────────────────────────────────────────── */}
        {activeTab === 'notifications' && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Reminders ON" value={metrics.notifRemindersOn} sub={pct(metrics.notifRemindersOn)} />
              <StatCard label="FCM Token Saved" value={metrics.fcmTokenRegistered} sub={pct(metrics.fcmTokenRegistered)} color="#22c55e" />
              <StatCard
                label="Missing Token"
                value={metrics.notifRemindersOn - metrics.fcmTokenRegistered}
                sub="reminders ON but no token"
                color="#ef4444"
              />
              <StatCard
                label="Not Configured"
                value={metrics.totalUsers - metrics.notifRemindersOn}
                sub="reminders OFF"
                color="#8d654c"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SimpleBarChart
                data={metrics.notifFrequency}
                title="Notification Frequency"
                labelMap={FREQ_LABELS}
              />
              <SimpleBarChart
                data={metrics.notifTimePreference}
                title="Preferred Notification Time"
                labelMap={TIME_LABELS}
                color="#8d654c"
              />
            </div>

            {metrics.notifRemindersOn - metrics.fcmTokenRegistered > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-5">
                <h3 className="font-semibold text-red-700 mb-2">⚠️ Critical</h3>
                <p className="text-sm text-red-600">
                  <strong>{metrics.notifRemindersOn - metrics.fcmTokenRegistered} users</strong> have notifications enabled but no FCM token.
                  They will not receive any push notifications. These users need to re-enable notifications from the in-app banner or Profile settings.
                </p>
              </div>
            )}
          </>
        )}

        {/* ── ACTIVITY ─────────────────────────────────────────────────── */}
        {activeTab === 'activity' && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard
                label="Total App Opens"
                value={Object.values(metrics.appOpensByDate).reduce((a, b) => a + b, 0)}
              />
              <StatCard label="Guided Check-ins" value={metrics.guidedCompleted} color="#22c55e" />
              <StatCard label="Individual Check-ins" value={metrics.individualCompleted} color="#8d654c" />
              <StatCard
                label="Active Days"
                value={Object.keys(metrics.appOpensByDate).length}
                sub="days with app opens"
              />
            </div>

            <SimpleBarChart
              data={metrics.tabVisits}
              title="Most Visited Tabs"
              labelMap={TAB_LABELS}
            />

            <div className="bg-white rounded-2xl p-5 shadow-sm">
              <h3 className="font-semibold text-[#8d654c] mb-4">App Opens by Date</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#ece5de]">
                      <th className="text-left py-2 text-[#8d654c]/60">Date</th>
                      <th className="text-right py-2 text-[#8d654c]/60">App Opens</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(metrics.appOpensByDate)
                      .sort((a, b) => b[0].localeCompare(a[0]))
                      .map(([date, count]) => (
                        <tr key={date} className="border-b border-[#ece5de]/40">
                          <td className="py-2 text-[#8d654c]">{date}</td>
                          <td className="py-2 text-right font-semibold text-[#ffb757]">{count}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* ── USERS ────────────────────────────────────────────────────── */}
        {activeTab === 'users' && (
          <UsersTable users={metrics.users} />
        )}
      </main>
    </div>
  );
}
