import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { useMetrics } from '../hooks/useMetrics';
import type { UserSubmission } from '../hooks/useMetrics';
import { StatCard } from './StatCard';
import { SimpleBarChart } from './BarChart';
import { UsersTable } from './UsersTable';

interface Props {
  user: User;
  onSignOut: () => void;
}

// ── Label maps ────────────────────────────────────────────────────────────────

const TAB_LABELS: Record<string, string> = {
  home: 'Home', checkin: 'Check-in', trends: 'Trends',
  profile: 'Profile', journal: 'Journal', 'journal-entries': 'Journal Entries',
};
const FREQ_LABELS: Record<string, string> = {
  weekly: 'Weekly', 'twice-weekly': 'Twice-weekly', monthly: 'Monthly',
};
const TIME_LABELS: Record<string, string> = {
  morning: 'Morning (9 AM)', afternoon: 'Afternoon (2 PM)', night: 'Evening (8 PM)',
};
const SOURCE_LABELS: Record<string, string> = {
  onboarding: 'Onboarding', post_checkin: 'Post Check-in', post_ema: 'Post EMA',
};
const QT_LABELS: Record<string, string> = {
  phq9: 'PHQ-9', gad7: 'GAD-7', pss: 'PSS', rses: 'RSES',
};
const GAME_LABELS: Record<string, string> = {
  gonogo: 'Go/No-Go', attention: 'Attention', memory: 'Memory', counting: 'Counting',
};
const GAME_METRIC_LABELS: Record<string, Record<string, string>> = {
  gonogo:    { inhibitionScore: 'Inhibition Score', reactionTime: 'Reaction Time (ms)', hits: 'Hits', misses: 'Misses', falseAlarms: 'False Alarms' },
  attention: { accuracy: 'Accuracy', longestSequence: 'Longest Sequence', reactionTime: 'Reaction Time (ms)' },
  memory:    { accuracy: 'Accuracy', averageDigitSpan: 'Avg Digit Span', reactionTime: 'Reaction Time (ms)' },
  counting:  { accuracy: 'Accuracy', correctSteps: 'Correct Steps', incorrectSteps: 'Incorrect Steps' },
};
const EMA_SLOT_LABELS: Record<string, string> = {
  morning: 'Morning', afternoon: 'Afternoon', night: 'Night', unknown: 'Unknown',
};

// ── Questionnaire constants ───────────────────────────────────────────────────

type QtKey = 'phq9' | 'gad7' | 'pss' | 'rses';

const QT_ITEM_MAX: Record<QtKey, number> = { phq9: 3, gad7: 3, pss: 4, rses: 3 };
const QT_N_ITEMS: Record<QtKey, number>  = { phq9: 9, gad7: 7, pss: 10, rses: 10 };

const SEVERITY_ORDER_BY_QT: Record<QtKey, string[]> = {
  phq9: ['minimal', 'mild', 'moderate', 'moderately severe', 'severe'],
  gad7: ['minimal', 'mild', 'moderate', 'severe'],
  pss:  ['low', 'moderate', 'high'],
  rses: ['low', 'normal', 'high'],
};

const SEVERITY_COLORS_BY_QT: Record<QtKey, Record<string, string>> = {
  phq9: { minimal: '#22c55e', mild: '#ffb757', moderate: '#f97316', 'moderately severe': '#ef4444', severe: '#dc2626' },
  gad7: { minimal: '#22c55e', mild: '#ffb757', moderate: '#f97316', severe: '#dc2626' },
  pss:  { low: '#22c55e', moderate: '#f97316', high: '#dc2626' },
  rses: { low: '#dc2626', normal: '#ffb757', high: '#22c55e' },
};

const RESPONSE_LABELS: Record<QtKey, string[]> = {
  phq9: ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'],
  gad7: ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'],
  pss:  ['Never', 'Almost never', 'Sometimes', 'Fairly often', 'Very often'],
  rses: ['Strongly disagree', 'Disagree', 'Agree', 'Strongly agree'],
};

// ── Tab type ──────────────────────────────────────────────────────────────────

type Tab = 'overview' | 'notifications' | 'activity' | 'questionnaires' | 'games' | 'users';

const TAB_DISPLAY: Record<Tab, string> = {
  overview: 'Overview', notifications: 'Notifications', activity: 'Activity',
  questionnaires: 'Questionnaires', games: 'Games & EMA', users: 'Users',
};

// ── Vertical bar chart (ordered, no sort) ─────────────────────────────────────

interface VBar { label: string; value: number; color: string }

function VerticalBars({ bars, title }: { bars: VBar[]; title: string }) {
  const chartH = 150;
  const max = Math.max(...bars.map(b => b.value), 1);
  const hasData = bars.some(b => b.value > 0);
  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm h-full">
      <h3 className="font-semibold text-[#8d654c] mb-4 text-sm">{title}</h3>
      {!hasData ? (
        <p className="text-sm text-[#8d654c]/40 text-center py-8">No data yet</p>
      ) : (
        <div className="flex items-end gap-1 justify-around" style={{ height: chartH + 44 }}>
          {bars.map(({ label, value, color }) => (
            <div key={label} className="flex flex-col items-center gap-1 flex-1 min-w-0">
              <span className="text-[11px] font-semibold text-[#8d654c]">
                {value > 0 ? (Number.isInteger(value) ? value : value.toFixed(2)) : ''}
              </span>
              <div className="flex items-end w-full" style={{ height: chartH }}>
                <div
                  className="w-full rounded-t-md"
                  style={{
                    height: value > 0 ? `${Math.max((value / max) * chartH, 4)}px` : '0',
                    backgroundColor: color,
                  }}
                />
              </div>
              <span className="text-[10px] text-[#8d654c]/60 text-center leading-tight w-full px-0.5 break-words">
                {label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function AdminDashboard({ user, onSignOut }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [fromDate, setFromDate] = useState('');
  const { metrics, reload } = useMetrics(fromDate || undefined);

  // Questionnaire sub-tab state
  const [qtSubTab, setQtSubTab] = useState<QtKey>('phq9');
  const [expandedUids, setExpandedUids] = useState<Set<string>>(new Set());
  const [qtSeverityFilter, setQtSeverityFilter] = useState('');
  const [qtFromDate, setQtFromDate] = useState('');
  const [qtToDate, setQtToDate] = useState('');
  const [qtMinScore, setQtMinScore] = useState('');
  const [qtMaxScore, setQtMaxScore] = useState('');
  const [qtSortBy, setQtSortBy] = useState('score_desc');

  const switchQtSubTab = (tab: QtKey) => {
    setQtSubTab(tab);
    setExpandedUids(new Set());
    setQtSeverityFilter('');
    setQtFromDate('');
    setQtToDate('');
    setQtMinScore('');
    setQtMaxScore('');
    setQtSortBy('score_desc');
  };

  const toggleUid = (uid: string) => {
    setExpandedUids(prev => {
      const next = new Set(prev);
      next.has(uid) ? next.delete(uid) : next.add(uid);
      return next;
    });
  };

  const pct = (n: number) => metrics.totalUsers > 0 ? `${Math.round((n / metrics.totalUsers) * 100)}%` : '0%';

  const sortedDates = Object.entries(metrics.appOpensByDate)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14);

  const journalSkipped = Math.max(0, metrics.guidedCompleted - metrics.journalWrittenGuided);

  // Helpers for questionnaire tab
  const mostCommonSeverity = (qt: QtKey): string => {
    const sev = metrics.questionnaireSeverity[qt] ?? {};
    const entries = Object.entries(sev);
    if (!entries.length) return '—';
    return entries.reduce((a, b) => b[1] > a[1] ? b : a)[0];
  };

  const filterSubs = (subs: UserSubmission[]) =>
    subs.filter(s => {
      if (qtSeverityFilter && s.severity_label !== qtSeverityFilter) return false;
      if (qtFromDate && s.date < qtFromDate) return false;
      if (qtToDate && s.date > qtToDate) return false;
      if (qtMinScore !== '' && s.total_score < Number(qtMinScore)) return false;
      if (qtMaxScore !== '' && s.total_score > Number(qtMaxScore)) return false;
      return true;
    });

  const buildUserRows = (qt: QtKey) => {
    const filtered = filterSubs(metrics.questionnaireSubmissions[qt] ?? []);
    const byUid: Record<string, UserSubmission[]> = {};
    for (const s of filtered) {
      if (!byUid[s.uid]) byUid[s.uid] = [];
      byUid[s.uid].push(s);
    }
    const rows = Object.entries(byUid).map(([uid, userSubs]) => {
      const sorted = [...userSubs].sort((a, b) => b.date.localeCompare(a.date));
      return { uid, submissions: sorted, latestScore: sorted[0].total_score, latestSeverity: sorted[0].severity_label };
    });
    switch (qtSortBy) {
      case 'score_asc':      return rows.sort((a, b) => a.latestScore - b.latestScore);
      case 'date_desc':      return rows.sort((a, b) => b.submissions[0].date.localeCompare(a.submissions[0].date));
      case 'date_asc':       return rows.sort((a, b) => a.submissions[0].date.localeCompare(b.submissions[0].date));
      case 'checkins_desc':  return rows.sort((a, b) => b.submissions.length - a.submissions.length);
      case 'checkins_asc':   return rows.sort((a, b) => a.submissions.length - b.submissions.length);
      default:               return rows.sort((a, b) => b.latestScore - a.latestScore);
    }
  };

  const exportCSV = (qt: QtKey) => {
    const n = QT_N_ITEMS[qt];
    const subs = filterSubs(metrics.questionnaireSubmissions[qt] ?? []);

    // Sort by UID then date ascending so each user's submissions are grouped chronologically
    const sorted = [...subs].sort((a, b) =>
      a.uid !== b.uid ? a.uid.localeCompare(b.uid) : a.date.localeCompare(b.date)
    );

    // Count total submissions per UID
    const totalByUid: Record<string, number> = {};
    for (const s of sorted) totalByUid[s.uid] = (totalByUid[s.uid] ?? 0) + 1;

    // Track per-UID sequential check-in number
    const checkinNumByUid: Record<string, number> = {};
    const rows = sorted.map(s => {
      checkinNumByUid[s.uid] = (checkinNumByUid[s.uid] ?? 0) + 1;
      return [
        s.uid,
        String(checkinNumByUid[s.uid]),
        String(totalByUid[s.uid]),
        s.date,
        s.total_score,
        s.severity_label,
        ...s.individual_question_scores.slice(0, n).map(String),
      ];
    });

    const headers = ['UID', 'Check-in #', 'Total Check-ins', 'Date', 'Total Score', 'Severity', ...Array.from({ length: n }, (_, i) => `Q${i + 1}`)];
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${qt}_submissions_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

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
            <button onClick={() => setFromDate('')} className="text-xs text-[#8d654c]/50 underline">Clear</button>
          )}
        </div>

        {/* Nav tabs */}
        <div className="max-w-7xl mx-auto px-6 pb-3 border-t border-[#ece5de] pt-3">
          <div className="inline-flex gap-1 bg-[#ece5de]/60 rounded-xl p-1 flex-wrap">
            {(Object.keys(TAB_DISPLAY) as Tab[]).map(t => (
              <button
                key={t}
                onClick={() => setActiveTab(t)}
                className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
                  activeTab === t
                    ? 'bg-[#ffb757] text-white shadow-sm'
                    : 'text-[#8d654c]/60 hover:text-[#8d654c] hover:bg-white/40'
                }`}
              >
                {TAB_DISPLAY[t]}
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
              <SimpleBarChart data={metrics.tabVisits} title="Tab Visit Distribution" labelMap={TAB_LABELS} />
              <SimpleBarChart data={metrics.consentSources} title="Consent Modal Trigger Point" labelMap={SOURCE_LABELS} color="#8d654c" />
            </div>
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
                        <div className="w-full bg-[#ffb757] rounded-t-sm" style={{ height: `${(count / max) * 80}px` }} />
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
              <StatCard label="Missing Token" value={metrics.notifRemindersOn - metrics.fcmTokenRegistered} sub="reminders ON but no token" color="#ef4444" />
              <StatCard label="Not Configured" value={metrics.totalUsers - metrics.notifRemindersOn} sub="reminders OFF" color="#8d654c" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SimpleBarChart data={metrics.notifFrequency} title="Notification Frequency" labelMap={FREQ_LABELS} />
              <SimpleBarChart data={metrics.notifTimePreference} title="Preferred Notification Time" labelMap={TIME_LABELS} color="#8d654c" />
            </div>
            {metrics.notifRemindersOn - metrics.fcmTokenRegistered > 0 && (
              <div className="bg-red-50 border border-red-200 rounded-2xl p-5">
                <h3 className="font-semibold text-red-700 mb-2">⚠️ Critical</h3>
                <p className="text-sm text-red-600">
                  <strong>{metrics.notifRemindersOn - metrics.fcmTokenRegistered} users</strong> have notifications enabled but no FCM token.
                  They will not receive any push notifications.
                </p>
              </div>
            )}
          </>
        )}

        {/* ── ACTIVITY ─────────────────────────────────────────────────── */}
        {activeTab === 'activity' && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Total App Opens" value={Object.values(metrics.appOpensByDate).reduce((a, b) => a + b, 0)} />
              <StatCard label="Guided Check-ins" value={metrics.guidedCompleted} color="#22c55e" />
              <StatCard label="Individual Check-ins" value={metrics.individualCompleted} color="#8d654c" />
              <StatCard label="Active Days" value={Object.keys(metrics.appOpensByDate).length} sub="days with app opens" />
            </div>
            <SimpleBarChart data={metrics.tabVisits} title="Most Visited Tabs" labelMap={TAB_LABELS} />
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
                    {Object.entries(metrics.appOpensByDate).sort((a, b) => b[0].localeCompare(a[0])).map(([date, count]) => (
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

        {/* ── QUESTIONNAIRES ───────────────────────────────────────────── */}
        {activeTab === 'questionnaires' && (() => {
          const qt = qtSubTab;
          const sevColors = SEVERITY_COLORS_BY_QT[qt];
          const sevOrder = SEVERITY_ORDER_BY_QT[qt];
          const sevData = metrics.questionnaireSeverity[qt] ?? {};
          const itemMeans = metrics.questionnaireItemMeans[qt] ?? [];
          const itemMax = QT_ITEM_MAX[qt];
          const nItems = QT_N_ITEMS[qt];
          const respLabels = RESPONSE_LABELS[qt];
          const userRows = buildUserRows(qt);

          const severityBars: VBar[] = sevOrder.map(s => ({
            label: s.charAt(0).toUpperCase() + s.slice(1),
            value: sevData[s] ?? 0,
            color: sevColors[s] ?? '#ccc',
          }));

          const itemBars: VBar[] = Array.from({ length: nItems }, (_, i) => ({
            label: `Q${i + 1}`,
            value: itemMeans[i] ?? 0,
            color: '#8d654c',
          }));

          return (
            <>
              {/* Sub-tabs */}
              <div className="flex gap-2">
                {(['phq9', 'gad7', 'pss', 'rses'] as QtKey[]).map(t => (
                  <button
                    key={t}
                    onClick={() => switchQtSubTab(t)}
                    className={`px-5 py-2 text-sm font-semibold rounded-xl transition-all ${
                      qtSubTab === t
                        ? 'bg-[#8d654c] text-white shadow-sm'
                        : 'bg-white text-[#8d654c]/60 hover:text-[#8d654c] shadow-sm'
                    }`}
                  >
                    {QT_LABELS[t]}
                  </button>
                ))}
              </div>

              {/* Row 1 — Stat cards */}
              <div className="grid grid-cols-3 gap-4">
                <StatCard
                  label={`${QT_LABELS[qt]} Mean Score`}
                  value={metrics.questionnaireMeanScore[qt] != null ? metrics.questionnaireMeanScore[qt].toFixed(1) : '—'}
                  sub="across all submissions"
                  color="#8d654c"
                />
                <StatCard
                  label="Total Completions"
                  value={metrics.questionnaireCompletions[qt] ?? 0}
                  sub="submissions recorded"
                  color="#ffb757"
                />
                <StatCard
                  label="Most Common Severity"
                  value={mostCommonSeverity(qt)}
                  color={sevColors[mostCommonSeverity(qt)] ?? '#8d654c'}
                />
              </div>

              {/* Row 2 — Charts */}
              <div className="grid grid-cols-2 gap-4">
                <VerticalBars bars={severityBars} title="Severity Distribution" />
                <VerticalBars bars={itemBars} title={`Per-Question Mean Scores (0–${itemMax})`} />
              </div>

              {/* Row 3 — Filters + table */}
              <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                {/* Filter bar */}
                <div className="p-4 border-b border-[#ece5de] flex flex-wrap items-end gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">From</label>
                    <input
                      type="date"
                      value={qtFromDate}
                      onChange={e => setQtFromDate(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-[#faf8f6] text-[#8d654c] focus:outline-none focus:border-[#ffb757]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">To</label>
                    <input
                      type="date"
                      value={qtToDate}
                      onChange={e => setQtToDate(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-[#faf8f6] text-[#8d654c] focus:outline-none focus:border-[#ffb757]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">Min Score</label>
                    <input
                      type="number"
                      min={0}
                      value={qtMinScore}
                      onChange={e => setQtMinScore(e.target.value)}
                      placeholder="—"
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-[#faf8f6] text-[#8d654c] focus:outline-none focus:border-[#ffb757] w-24"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">Max Score</label>
                    <input
                      type="number"
                      min={0}
                      value={qtMaxScore}
                      onChange={e => setQtMaxScore(e.target.value)}
                      placeholder="—"
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-[#faf8f6] text-[#8d654c] focus:outline-none focus:border-[#ffb757] w-24"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">Severity</label>
                    <select
                      value={qtSeverityFilter}
                      onChange={e => setQtSeverityFilter(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-[#faf8f6] text-[#8d654c] focus:outline-none focus:border-[#ffb757]"
                    >
                      <option value="">All</option>
                      {sevOrder.map(s => (
                        <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-semibold text-[#8d654c]/50 uppercase tracking-wide">Sort By</label>
                    <select
                      value={qtSortBy}
                      onChange={e => setQtSortBy(e.target.value)}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[#ddc4af]/40 bg-[#faf8f6] text-[#8d654c] focus:outline-none focus:border-[#ffb757]"
                    >
                      <option value="score_desc">Score (High to Low)</option>
                      <option value="score_asc">Score (Low to High)</option>
                      <option value="date_desc">Date (Newest)</option>
                      <option value="date_asc">Date (Oldest)</option>
                      <option value="checkins_desc">Check-ins (Most)</option>
                      <option value="checkins_asc">Check-ins (Least)</option>
                    </select>
                  </div>
                  <div className="ml-auto flex items-end">
                    <button
                      onClick={() => exportCSV(qt)}
                      className="text-xs px-3 py-1.5 rounded-lg bg-[#8d654c] text-white font-semibold hover:bg-[#7a5640] transition-colors"
                    >
                      Export CSV
                    </button>
                  </div>
                </div>

                {/* Table header summary */}
                <div className="px-5 py-3 border-b border-[#ece5de] flex items-center justify-between">
                  <h3 className="font-semibold text-[#8d654c]">User Submissions</h3>
                  <span className="text-xs text-[#8d654c]/50">{userRows.length} user{userRows.length !== 1 ? 's' : ''}</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[#ece5de] bg-[#faf8f6]">
                        <th className="w-8 px-3 py-3" />
                        <th className="text-left px-4 py-3 text-xs font-semibold text-[#8d654c]/60">UID</th>
                        <th className="text-center px-4 py-3 text-xs font-semibold text-[#8d654c]/60">Check-ins</th>
                        <th className="text-center px-4 py-3 text-xs font-semibold text-[#8d654c]/60">Latest Score</th>
                        <th className="px-4 py-3 text-xs font-semibold text-[#8d654c]/60">Latest Severity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userRows.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-8 text-sm text-[#8d654c]/40">No data yet</td>
                        </tr>
                      ) : userRows.map(row => {
                        const isExpanded = expandedUids.has(row.uid);
                        return (
                          <React.Fragment key={row.uid}>
                            {/* Main row */}
                            <tr
                              className="border-b border-[#ece5de]/60 cursor-pointer hover:bg-[#faf8f6]"
                              onClick={() => toggleUid(row.uid)}
                            >
                              <td className="pl-3 pr-1 py-3 text-[#8d654c] text-[11px] select-none w-8">
                                {isExpanded ? '▼' : '▶'}
                              </td>
                              <td className="px-4 py-3 font-mono text-xs text-[#8d654c]">{row.uid.slice(0, 8)}</td>
                              <td className="px-4 py-3 text-center text-[#8d654c]">{row.submissions.length}</td>
                              <td className="px-4 py-3 text-center font-semibold text-[#ffb757]">{row.latestScore}</td>
                              <td className="px-4 py-3">
                                <span
                                  className="px-2 py-0.5 rounded-full text-xs font-medium text-white"
                                  style={{ backgroundColor: sevColors[row.latestSeverity] ?? '#8d654c' }}
                                >
                                  {row.latestSeverity || '—'}
                                </span>
                              </td>
                            </tr>

                            {/* Expanded — compact strip per submission */}
                            {isExpanded && (
                              <tr className="border-b border-[#ece5de]/60">
                                <td colSpan={5} className="px-4 py-1 bg-[#f0ebe5]">
                                  <div className="py-1.5 space-y-1">
                                    {row.submissions.map((sub, si) => (
                                      <div key={si} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 px-2 bg-white rounded-lg border border-[#ddd5cc] text-[11px]">
                                        <span className="font-semibold text-[#8d654c]">{sub.date || '—'}</span>
                                        <span className="text-[#8d654c]/40">·</span>
                                        <span className="font-semibold text-[#ffb757]">Score {sub.total_score}</span>
                                        <span className="text-[#8d654c]/40">·</span>
                                        <span
                                          className="px-1.5 py-0.5 rounded-full text-[10px] font-medium text-white"
                                          style={{ backgroundColor: sevColors[sub.severity_label] ?? '#8d654c' }}
                                        >
                                          {sub.severity_label || '—'}
                                        </span>
                                        <span className="text-[#8d654c]/40">·</span>
                                        {sub.individual_question_scores.slice(0, nItems).map((score, qi) => (
                                          <span
                                            key={qi}
                                            title={respLabels[score] ?? String(score)}
                                            className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#f0ebe5] text-[#8d654c] cursor-default"
                                          >
                                            <span className="text-[#8d654c]/50">Q{qi + 1}:</span>{score}
                                          </span>
                                        ))}
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          );
        })()}

        {/* ── GAMES & EMA ──────────────────────────────────────────────── */}
        {activeTab === 'games' && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {['gonogo', 'attention', 'memory', 'counting'].map(gt => (
                <StatCard key={gt} label={GAME_LABELS[gt] ?? gt} value={metrics.gamesPlayed[gt] ?? 0} sub="sessions played" color="#ffb757" />
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {['gonogo', 'attention', 'memory', 'counting'].map(gt => {
                const means = metrics.gameMeans[gt];
                if (!means || Object.keys(means).length === 0) return null;
                const labelMap = GAME_METRIC_LABELS[gt] ?? {};
                const data: Record<string, number> = {};
                for (const [k, v] of Object.entries(means)) data[labelMap[k] ?? k] = parseFloat(v.toFixed(2));
                return <SimpleBarChart key={gt} data={data} title={`${GAME_LABELS[gt] ?? gt} — Mean Metrics`} color="#8d654c" />;
              })}
            </div>

            <div>
              <h2 className="text-sm font-bold text-[#8d654c]/50 uppercase tracking-widest mb-3">Journal</h2>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <StatCard label="Total Journal Entries" value={metrics.journalTotal} sub="all entries written" color="#ffb757" />
                <StatCard label="Written in Check-ins" value={metrics.journalWrittenGuided} sub="from guided check-ins" color="#22c55e" />
                <StatCard label="Skipped in Check-ins" value={journalSkipped} sub="guided check-ins without journal" color="#ef4444" />
              </div>
            </div>

            <div>
              <h2 className="text-sm font-bold text-[#8d654c]/50 uppercase tracking-widest mb-3">EMA</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <StatCard label="EMA Sessions" value={metrics.emaSessions} sub="total completed" color="#8d654c" />
                <div className="md:col-span-2">
                  <SimpleBarChart data={metrics.emaByTimeSlot} title="EMA Sessions by Time Slot" labelMap={EMA_SLOT_LABELS} color="#ffb757" />
                </div>
              </div>
            </div>
          </>
        )}

        {/* ── USERS ────────────────────────────────────────────────────── */}
        {activeTab === 'users' && <UsersTable users={metrics.users} />}
      </main>
    </div>
  );
}
