import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { useMetrics } from '../hooks/useMetrics';
import type { UserSubmission, GameSession, JournalEntry, EmaEntry, DashboardMetrics } from '../hooks/useMetrics';
import { LAUNCH_DATE, MANUAL_EXCLUDE_UIDS, SUPPORT_FOLLOWUP_QUESTION } from '../testUserExclusions';
import { StatCard } from './StatCard';
import { SimpleBarChart } from './BarChart';
import { UsersTable } from './UsersTable';
import { FilterBar } from './FilterBar';
import type { FilterFieldDef } from './FilterBar';
import { ExpandableUserTable } from './ExpandableUserTable';
import type { SummaryColumn } from './ExpandableUserTable';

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
  gonogo: {
    inhibitionScore: 'Inhibition Score', averageReactionTime: 'Avg Reaction Time (ms)', reactionTime: 'Reaction Time (ms)',
    hits: 'Hits', misses: 'Misses', correctRejections: 'Correct Rejections', falseAlarms: 'False Alarms', totalTrials: 'Total Trials',
  },
  attention: {
    accuracy: 'Accuracy', longestSequence: 'Longest Sequence', averageReactionTime: 'Avg Reaction Time (ms)',
    reactionTime: 'Reaction Time (ms)', totalTrials: 'Total Trials', correctSequences: 'Correct Sequences', averageSpan: 'Avg Span',
  },
  memory: {
    accuracy: 'Accuracy', averageDigitSpan: 'Avg Digit Span', averageReactionTime: 'Avg Reaction Time (ms)',
    reactionTime: 'Reaction Time (ms)', totalTrials: 'Total Trials', longestSpan: 'Longest Span',
  },
  counting: {
    accuracy: 'Accuracy', correctSteps: 'Correct Steps', incorrectSteps: 'Incorrect Steps', totalSteps: 'Total Steps',
  },
};

// ── Game mean-metrics card grid ───────────────────────────────────────────────

interface MetricDef { key: string; label: string; unit?: string; bounded?: boolean; }
interface MetricGroup { title?: string; metrics: MetricDef[]; }

const GAME_METRIC_GROUPS: Record<string, MetricGroup[]> = {
  gonogo: [
    { title: 'Speed', metrics: [
      { key: 'averageReactionTime', label: 'Avg Reaction Time', unit: 'ms' },
      { key: 'reactionTime',        label: 'Reaction Time',     unit: 'ms' },
    ]},
    { title: 'Accuracy', metrics: [
      { key: 'inhibitionScore', label: 'Inhibition Score', unit: '%', bounded: true },
    ]},
    { title: 'Trial Breakdown', metrics: [
      { key: 'totalTrials',       label: 'Total Trials' },
      { key: 'hits',              label: 'Hits' },
      { key: 'misses',            label: 'Misses' },
      { key: 'correctRejections', label: 'Correct Rejections' },
      { key: 'falseAlarms',       label: 'False Alarms' },
    ]},
  ],
  attention: [
    { metrics: [
      { key: 'accuracy',            label: 'Accuracy',          unit: '%', bounded: true },
      { key: 'longestSequence',     label: 'Longest Sequence' },
      { key: 'averageReactionTime', label: 'Avg Reaction Time', unit: 'ms' },
      { key: 'reactionTime',        label: 'Reaction Time',     unit: 'ms' },
      { key: 'totalTrials',         label: 'Total Trials' },
      { key: 'correctSequences',    label: 'Correct Sequences' },
      { key: 'averageSpan',         label: 'Avg Span' },
    ]},
  ],
  memory: [
    { metrics: [
      { key: 'accuracy',            label: 'Accuracy',          unit: '%', bounded: true },
      { key: 'averageDigitSpan',    label: 'Avg Digit Span' },
      { key: 'averageReactionTime', label: 'Avg Reaction Time', unit: 'ms' },
      { key: 'reactionTime',        label: 'Reaction Time',     unit: 'ms' },
      { key: 'totalTrials',         label: 'Total Trials' },
      { key: 'longestSpan',         label: 'Longest Span' },
    ]},
  ],
  counting: [
    { metrics: [
      { key: 'accuracy',       label: 'Accuracy',        unit: '%', bounded: true },
      { key: 'correctSteps',   label: 'Correct Steps' },
      { key: 'incorrectSteps', label: 'Incorrect Steps' },
      { key: 'totalSteps',     label: 'Total Steps' },
    ]},
  ],
};
const EMA_SLOT_LABELS: Record<string, string> = {
  morning: 'Morning', afternoon: 'Afternoon', night: 'Night', unknown: 'Unknown',
};
const EMA_SLOT_COLORS: Record<string, string> = {
  morning: '#ffb757', afternoon: '#8d654c', night: '#6366f1', unknown: '#9ca3af',
};
const MOOD_COLORS: Record<string, string> = {
  great: '#22c55e', good: '#86efac', okay: '#ffb757', bad: '#f97316', terrible: '#ef4444',
  happy: '#22c55e', sad: '#ef4444', neutral: '#ffb757', anxious: '#f97316', calm: '#86efac',
};

// ── Questionnaire constants ───────────────────────────────────────────────────

type QtKey = 'phq9' | 'gad7' | 'pss' | 'rses';
type GameKey = 'gonogo' | 'attention' | 'memory' | 'counting';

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

// ── Filter field / sort-option constants ──────────────────────────────────────

const QT_SORT_OPTIONS = [
  { value: 'score_desc',     label: 'Score (High to Low)' },
  { value: 'score_asc',      label: 'Score (Low to High)' },
  { value: 'date_desc',      label: 'Date (Newest)' },
  { value: 'date_asc',       label: 'Date (Oldest)' },
  { value: 'checkins_desc',  label: 'Check-ins (Most)' },
  { value: 'checkins_asc',   label: 'Check-ins (Least)' },
];

const GAME_FILTER_FIELDS: FilterFieldDef[] = [
  { key: 'from', label: 'From', type: 'date' },
  { key: 'to',   label: 'To',   type: 'date' },
];
const GAME_SORT_OPTIONS = [
  { value: 'date_desc',      label: 'Date (Newest)' },
  { value: 'date_asc',       label: 'Date (Oldest)' },
  { value: 'sessions_desc',  label: 'Sessions (Most)' },
  { value: 'sessions_asc',   label: 'Sessions (Least)' },
];

const EMA_FILTER_FIELDS: FilterFieldDef[] = [
  { key: 'from', label: 'From', type: 'date' },
  { key: 'to',   label: 'To',   type: 'date' },
  {
    key: 'slot', label: 'Time Slot', type: 'select',
    options: [
      { value: 'morning',   label: 'Morning' },
      { value: 'afternoon', label: 'Afternoon' },
      { value: 'night',     label: 'Night' },
      { value: 'unknown',   label: 'Unknown' },
    ],
  },
];
const EMA_SORT_OPTIONS = [
  { value: 'date_desc',      label: 'Date (Newest)' },
  { value: 'date_asc',       label: 'Date (Oldest)' },
  { value: 'sessions_desc',  label: 'Sessions (Most)' },
  { value: 'sessions_asc',   label: 'Sessions (Least)' },
];

const JOURNAL_FILTER_FIELDS: FilterFieldDef[] = [
  { key: 'from', label: 'From', type: 'date' },
  { key: 'to',   label: 'To',   type: 'date' },
  {
    key: 'type', label: 'Type', type: 'select',
    options: [
      { value: 'guided',     label: 'Guided' },
      { value: 'standalone', label: 'Standalone' },
    ],
  },
];
const JOURNAL_SORT_OPTIONS = [
  { value: 'date_desc',    label: 'Date (Newest)' },
  { value: 'date_asc',     label: 'Date (Oldest)' },
  { value: 'entries_desc', label: 'Entries (Most)' },
  { value: 'entries_asc',  label: 'Entries (Least)' },
];

// ── Tab type ──────────────────────────────────────────────────────────────────

type Tab = 'overview' | 'notifications' | 'activity' | 'questionnaires' | 'games' | 'support' | 'users';

const TAB_DISPLAY: Record<Tab, string> = {
  overview: 'Overview', notifications: 'Notifications', activity: 'Activity',
  questionnaires: 'Questionnaires', games: 'Games & EMA', support: 'Support Follow-up', users: 'Users',
};

// ── Inclusion criteria panel ──────────────────────────────────────────────────

function fmtDate(d: Date | null): string {
  return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '—';
}

function InclusionCriteria({ metrics, fromDate }: { metrics: DashboardMetrics; fromDate: string }) {
  const ex = metrics.exclusions;
  const total = ex.manualUid.length + ex.testFlag.length + ex.preLaunch.length;
  const rows: { rule: string; detail: string; count: number }[] = [
    {
      rule: 'Launch date',
      detail: `Exclude users first seen before ${fmtDate(new Date(`${LAUNCH_DATE}T00:00:00+05:30`))} (IST). First seen = earliest of cloud-sync consent, FCM registration, any activity event, any questionnaire/game/journal/day-log entry, or support follow-up answer.`,
      count: ex.preLaunch.length,
    },
    {
      rule: 'Test build flag',
      detail: 'Exclude users whose profile (or support follow-up record) has isTestUser = true — written by the mindcheck-pwa-test build.',
      count: ex.testFlag.length,
    },
    {
      rule: 'Known tester IDs',
      detail: `Exclude ${MANUAL_EXCLUDE_UIDS.length} hard-coded tester UIDs (src/admin/testUserExclusions.ts).`,
      count: ex.manualUid.length,
    },
  ];
  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="font-semibold text-[#8d654c]">Inclusion criteria (applied to every tab &amp; export)</h3>
        <span className="text-xs text-[#8d654c]/50">{total} excluded · {metrics.totalUsers} included</span>
      </div>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(r => (
            <tr key={r.rule} className="border-t border-[#ece5de] align-top">
              <td className="py-2 pr-4 font-semibold text-[#8d654c] whitespace-nowrap">{r.rule}</td>
              <td className="py-2 pr-4 text-[#8d654c]/70">{r.detail}</td>
              <td className="py-2 text-right font-semibold text-[#ef4444] whitespace-nowrap">−{r.count}</td>
            </tr>
          ))}
          {fromDate && (
            <tr className="border-t border-[#ece5de] align-top">
              <td className="py-2 pr-4 font-semibold text-[#8d654c] whitespace-nowrap">Date picker</td>
              <td className="py-2 pr-4 text-[#8d654c]/70">Hiding users first seen before {fmtDate(new Date(`${fromDate}T00:00:00+05:30`))} (view filter, not an exclusion).</td>
              <td className="py-2 text-right font-semibold text-[#8d654c]/60 whitespace-nowrap">−{metrics.hiddenByDateFilter}</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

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

// ── CSV download helper ───────────────────────────────────────────────────────

function downloadCSV(filename: string, rows: (string | number)[][]) {
  const csv = rows.map(r => r.join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Shared chip / strip styles ────────────────────────────────────────────────

const stripCls = 'flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5 px-2 bg-white rounded-lg border border-[#ddd5cc] text-[11px]';
const chipCls  = 'inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#f0ebe5] text-[#8d654c] cursor-default';
const dotCls   = 'text-[#8d654c]/40';
const pillCls  = 'px-1.5 py-0.5 rounded-full text-[10px] font-medium text-white';

// ── Game mean-metrics card components ────────────────────────────────────────

function MetricCard({ label, value, unit, bounded }: MetricDef & { value: number }) {
  const display = Number.isInteger(value) ? value : value.toFixed(1);
  return (
    <div className="bg-[#faf8f6] rounded-xl p-4 border border-[#ece5de]">
      <p className="text-xs text-[#8d654c]/60 font-medium leading-snug mb-2 min-h-[2.25rem]">{label}</p>
      <div className="flex items-baseline gap-1">
        <span className="text-xl font-bold text-[#8d654c]">{display}</span>
        {unit && <span className="text-xs text-[#8d654c]/50">{unit}</span>}
      </div>
      {bounded && (
        <div className="mt-2 h-1.5 bg-[#ece5de] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-[#ffb757]"
            style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
          />
        </div>
      )}
    </div>
  );
}

function GameMeanCards({ gt, means }: { gt: string; means: Record<string, number> }) {
  const groups = GAME_METRIC_GROUPS[gt] ?? [];
  const definedKeys = new Set(groups.flatMap(g => g.metrics.map(m => m.key)));
  const extraKeys = Object.keys(means).filter(k => !definedKeys.has(k));

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm space-y-5">
      <h3 className="font-semibold text-[#8d654c] text-sm">Mean Metrics</h3>
      {groups.map((group, gi) => {
        const visible = group.metrics.filter(m => means[m.key] != null);
        if (!visible.length) return null;
        return (
          <div key={gi}>
            {group.title && (
              <h4 className="text-[10px] font-semibold text-[#8d654c]/40 uppercase tracking-widest mb-2">{group.title}</h4>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {visible.map(def => (
                <MetricCard key={def.key} {...def} value={means[def.key]} />
              ))}
            </div>
          </div>
        );
      })}
      {extraKeys.length > 0 && (
        <div>
          <h4 className="text-[10px] font-semibold text-[#8d654c]/40 uppercase tracking-widest mb-2">Other</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {extraKeys.map(k => (
              <MetricCard key={k} label={k} value={means[k]} />
            ))}
          </div>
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

  // ── Questionnaire tab state ──────────────────────────────────────────────
  const [qtSubTab, setQtSubTab] = useState<QtKey>('phq9');
  const [qtFilterValues, setQtFilterValues] = useState<Record<string, string>>({});
  const [qtSortBy, setQtSortBy] = useState('score_desc');

  const switchQtSubTab = (tab: QtKey) => {
    setQtSubTab(tab);
    setQtFilterValues({});
    setQtSortBy('score_desc');
  };

  // ── Games & EMA tab state ────────────────────────────────────────────────
  const [gameSubTab, setGameSubTab]           = useState<GameKey>('gonogo');
  const [gameFilterValues, setGameFilterValues] = useState<Record<string, string>>({});
  const [gameSortBy, setGameSortBy]           = useState('date_desc');

  const [emaFilterValues, setEmaFilterValues]   = useState<Record<string, string>>({});
  const [emaSortBy, setEmaSortBy]               = useState('date_desc');

  const [journalFilterValues, setJournalFilterValues] = useState<Record<string, string>>({});
  const [journalSortBy, setJournalSortBy]             = useState('date_desc');

  const switchGameSubTab = (gt: GameKey) => {
    setGameSubTab(gt);
    setGameFilterValues({});
    setGameSortBy('date_desc');
  };

  // ── Derived ──────────────────────────────────────────────────────────────
  const pct = (n: number) => metrics.totalUsers > 0 ? `${Math.round((n / metrics.totalUsers) * 100)}%` : '0%';
  const sortedDates = Object.entries(metrics.appOpensByDate).sort((a, b) => a[0].localeCompare(b[0])).slice(-14);
  const journalSkipped = Math.max(0, metrics.guidedCompleted - metrics.journalWrittenGuided);

  // ── Questionnaire helpers ─────────────────────────────────────────────────

  const mostCommonSeverity = (qt: QtKey): string => {
    const entries = Object.entries(metrics.questionnaireSeverity[qt] ?? {});
    if (!entries.length) return '—';
    return entries.reduce((a, b) => b[1] > a[1] ? b : a)[0];
  };

  const filterSubs = (subs: UserSubmission[], fv: Record<string, string>) =>
    subs.filter(s => {
      if (fv.severity && s.severity_label !== fv.severity) return false;
      if (fv.from && s.date < fv.from) return false;
      if (fv.to && s.date > fv.to) return false;
      if (fv.minScore && s.total_score < Number(fv.minScore)) return false;
      if (fv.maxScore && s.total_score > Number(fv.maxScore)) return false;
      return true;
    });

  const buildUserRows = (qt: QtKey) => {
    const filtered = filterSubs(metrics.questionnaireSubmissions[qt] ?? [], qtFilterValues);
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

  const exportQtCSV = (qt: QtKey) => {
    const n = QT_N_ITEMS[qt];
    const subs = filterSubs(metrics.questionnaireSubmissions[qt] ?? [], qtFilterValues);
    const sorted = [...subs].sort((a, b) =>
      a.uid !== b.uid ? a.uid.localeCompare(b.uid) : a.date.localeCompare(b.date)
    );
    const totalByUid: Record<string, number> = {};
    for (const s of sorted) totalByUid[s.uid] = (totalByUid[s.uid] ?? 0) + 1;
    const numByUid: Record<string, number> = {};
    const rows = sorted.map(s => {
      numByUid[s.uid] = (numByUid[s.uid] ?? 0) + 1;
      return [s.uid, String(numByUid[s.uid]), String(totalByUid[s.uid]), s.date, s.total_score, s.severity_label,
        ...s.individual_question_scores.slice(0, n).map(String)];
    });
    const headers = ['UID', 'Check-in #', 'Total Check-ins', 'Date', 'Total Score', 'Severity',
      ...Array.from({ length: n }, (_, i) => `Q${i + 1}`)];
    downloadCSV(`${qt}_submissions_${new Date().toISOString().slice(0, 10)}.csv`, [headers, ...rows]);
  };

  // ── Games helpers ─────────────────────────────────────────────────────────

  const filterGameSessions = (sessions: GameSession[], fv: Record<string, string>) =>
    sessions.filter(s => {
      if (fv.from && s.date < fv.from) return false;
      if (fv.to && s.date > fv.to) return false;
      return true;
    });

  const buildGameRows = (gt: GameKey) => {
    const sessions = filterGameSessions(metrics.gameSubmissions[gt] ?? [], gameFilterValues);
    const byUid: Record<string, GameSession[]> = {};
    for (const s of sessions) {
      if (!byUid[s.uid]) byUid[s.uid] = [];
      byUid[s.uid].push(s);
    }
    const rows = Object.entries(byUid).map(([uid, userSessions]) => {
      const sorted = [...userSessions].sort((a, b) => b.date.localeCompare(a.date));
      return { uid, sessions: sorted, latestDate: sorted[0]?.date ?? '', count: sorted.length };
    });
    switch (gameSortBy) {
      case 'date_asc':      return rows.sort((a, b) => a.latestDate.localeCompare(b.latestDate));
      case 'sessions_desc': return rows.sort((a, b) => b.count - a.count);
      case 'sessions_asc':  return rows.sort((a, b) => a.count - b.count);
      default:              return rows.sort((a, b) => b.latestDate.localeCompare(a.latestDate));
    }
  };

  const exportGameCSV = (gt: GameKey) => {
    const metricKeys = Object.keys(GAME_METRIC_LABELS[gt] ?? {});
    const labelMap = GAME_METRIC_LABELS[gt] ?? {};
    const sessions = filterGameSessions(metrics.gameSubmissions[gt] ?? [], gameFilterValues);
    const sorted = [...sessions].sort((a, b) =>
      a.uid !== b.uid ? a.uid.localeCompare(b.uid) : a.date.localeCompare(b.date)
    );
    const totalByUid: Record<string, number> = {};
    for (const s of sorted) totalByUid[s.uid] = (totalByUid[s.uid] ?? 0) + 1;
    const numByUid: Record<string, number> = {};
    const rows = sorted.map(s => {
      numByUid[s.uid] = (numByUid[s.uid] ?? 0) + 1;
      return [s.uid, String(numByUid[s.uid]), String(totalByUid[s.uid]), s.date,
        ...metricKeys.map(k => s.metrics[k] != null ? String(s.metrics[k]) : '')];
    });
    const headers = ['UID', 'Session #', 'Total Sessions', 'Date',
      ...metricKeys.map(k => labelMap[k] ?? k)];
    downloadCSV(`${gt}_sessions_${new Date().toISOString().slice(0, 10)}.csv`, [headers, ...rows]);
  };

  // ── EMA helpers ───────────────────────────────────────────────────────────

  const filterEmaEntries = (entries: EmaEntry[], fv: Record<string, string>) =>
    entries.filter(e => {
      if (fv.from && e.date < fv.from) return false;
      if (fv.to && e.date > fv.to) return false;
      if (fv.slot && e.timeOfDay !== fv.slot) return false;
      return true;
    });

  const buildEmaRows = () => {
    const entries = filterEmaEntries(metrics.emaEntries, emaFilterValues);
    const byUid: Record<string, EmaEntry[]> = {};
    for (const e of entries) {
      if (!byUid[e.uid]) byUid[e.uid] = [];
      byUid[e.uid].push(e);
    }
    const rows = Object.entries(byUid).map(([uid, userEntries]) => {
      const sorted = [...userEntries].sort((a, b) => b.date.localeCompare(a.date));
      const slotCounts: Record<string, number> = {};
      for (const e of sorted) slotCounts[e.timeOfDay] = (slotCounts[e.timeOfDay] ?? 0) + 1;
      const topSlot = Object.entries(slotCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'unknown';
      return { uid, entries: sorted, latestDate: sorted[0]?.date ?? '', count: sorted.length, topSlot };
    });
    switch (emaSortBy) {
      case 'date_asc':      return rows.sort((a, b) => a.latestDate.localeCompare(b.latestDate));
      case 'sessions_desc': return rows.sort((a, b) => b.count - a.count);
      case 'sessions_asc':  return rows.sort((a, b) => a.count - b.count);
      default:              return rows.sort((a, b) => b.latestDate.localeCompare(a.latestDate));
    }
  };

  const exportEmaCSV = () => {
    const entries = filterEmaEntries(metrics.emaEntries, emaFilterValues);
    const sorted = [...entries].sort((a, b) =>
      a.uid !== b.uid ? a.uid.localeCompare(b.uid) : a.date.localeCompare(b.date)
    );
    const allKeys = Array.from(new Set(sorted.flatMap(e => Object.keys(e.responses))));
    const totalByUid: Record<string, number> = {};
    for (const e of sorted) totalByUid[e.uid] = (totalByUid[e.uid] ?? 0) + 1;
    const numByUid: Record<string, number> = {};
    const rows = sorted.map(e => {
      numByUid[e.uid] = (numByUid[e.uid] ?? 0) + 1;
      return [e.uid, String(numByUid[e.uid]), String(totalByUid[e.uid]), e.date, e.timeOfDay,
        ...allKeys.map(k => e.responses[k] != null ? String(e.responses[k]) : '')];
    });
    downloadCSV(`ema_sessions_${new Date().toISOString().slice(0, 10)}.csv`,
      [['UID', 'Session #', 'Total Sessions', 'Date', 'Time Slot', ...allKeys], ...rows]);
  };

  // ── Journal helpers ───────────────────────────────────────────────────────

  const filterJournalEntries = (entries: JournalEntry[], fv: Record<string, string>) =>
    entries.filter(e => {
      if (fv.from && e.date < fv.from) return false;
      if (fv.to && e.date > fv.to) return false;
      if (fv.type === 'guided' && e.checkinType !== 'guided') return false;
      if (fv.type === 'standalone' && e.checkinType === 'guided') return false;
      return true;
    });

  const buildJournalRows = () => {
    const entries = filterJournalEntries(metrics.journalEntries, journalFilterValues);
    const byUid: Record<string, JournalEntry[]> = {};
    for (const e of entries) {
      if (!byUid[e.uid]) byUid[e.uid] = [];
      byUid[e.uid].push(e);
    }
    const rows = Object.entries(byUid).map(([uid, userEntries]) => {
      const sorted = [...userEntries].sort((a, b) => b.date.localeCompare(a.date));
      const guidedCount = sorted.filter(e => e.checkinType === 'guided').length;
      return { uid, entries: sorted, latestDate: sorted[0]?.date ?? '', count: sorted.length, guidedCount };
    });
    switch (journalSortBy) {
      case 'date_asc':     return rows.sort((a, b) => a.latestDate.localeCompare(b.latestDate));
      case 'entries_desc': return rows.sort((a, b) => b.count - a.count);
      case 'entries_asc':  return rows.sort((a, b) => a.count - b.count);
      default:             return rows.sort((a, b) => b.latestDate.localeCompare(a.latestDate));
    }
  };

  const exportJournalCSV = () => {
    const entries = filterJournalEntries(metrics.journalEntries, journalFilterValues);
    const sorted = [...entries].sort((a, b) =>
      a.uid !== b.uid ? a.uid.localeCompare(b.uid) : a.date.localeCompare(b.date)
    );
    const totalByUid: Record<string, number> = {};
    for (const e of sorted) totalByUid[e.uid] = (totalByUid[e.uid] ?? 0) + 1;
    const numByUid: Record<string, number> = {};
    const rows = sorted.map(e => {
      numByUid[e.uid] = (numByUid[e.uid] ?? 0) + 1;
      return [e.uid, String(numByUid[e.uid]), String(totalByUid[e.uid]), e.date, e.checkinType, e.mood ?? ''];
    });
    downloadCSV(`journal_entries_${new Date().toISOString().slice(0, 10)}.csv`,
      [['UID', 'Entry #', 'Total Entries', 'Date', 'Type', 'Mood'], ...rows]);
  };

  // ── Render ────────────────────────────────────────────────────────────────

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
          <label className="text-xs text-[#8d654c]/60 font-medium">Show users first seen from:</label>
          <input
            type="date"
            min={LAUNCH_DATE}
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
        {!metrics.loading && metrics.failedReads > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-amber-700 text-sm">
            Warning: {metrics.failedReads} data read{metrics.failedReads !== 1 ? 's' : ''} failed — some users' entries may be missing from these numbers. Click Refresh to retry.
          </div>
        )}

        {/* ── OVERVIEW ─────────────────────────────────────────────────── */}
        {activeTab === 'overview' && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <StatCard label="Total Users" value={metrics.totalUsers} sub="real participants (sync ON + OFF)" />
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
            <InclusionCriteria metrics={metrics} fromDate={fromDate} />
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

          const qtFilterFields: FilterFieldDef[] = [
            { key: 'from',      label: 'From',      type: 'date' },
            { key: 'to',        label: 'To',        type: 'date' },
            { key: 'minScore',  label: 'Min Score', type: 'number', width: 'w-24' },
            { key: 'maxScore',  label: 'Max Score', type: 'number', width: 'w-24' },
            {
              key: 'severity', label: 'Severity', type: 'select',
              options: sevOrder.map(s => ({ value: s, label: s.charAt(0).toUpperCase() + s.slice(1) })),
            },
          ];

          const qtSumCols: SummaryColumn[] = [
            { header: 'Check-ins', align: 'center', render: row => row.submissions.length },
            {
              header: 'Latest Score', align: 'center',
              render: row => <span className="font-semibold text-[#ffb757]">{row.latestScore}</span>,
            },
            {
              header: 'Latest Severity', align: 'left',
              render: row => (
                <span className={`${pillCls} text-xs px-2 py-0.5`}
                  style={{ backgroundColor: sevColors[row.latestSeverity] ?? '#8d654c' }}>
                  {row.latestSeverity || '—'}
                </span>
              ),
            },
          ];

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

              {/* Stat cards */}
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

              {/* Charts */}
              <div className="grid grid-cols-2 gap-4">
                <VerticalBars bars={severityBars} title="Severity Distribution" />
                <VerticalBars bars={itemBars} title={`Per-Question Mean Scores (0–${itemMax})`} />
              </div>

              {/* Filter bar + table */}
              <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                <FilterBar
                  fields={qtFilterFields}
                  values={qtFilterValues}
                  onChange={(k, v) => setQtFilterValues(prev => ({ ...prev, [k]: v }))}
                  sortOptions={QT_SORT_OPTIONS}
                  sortValue={qtSortBy}
                  onSortChange={setQtSortBy}
                  onExport={() => exportQtCSV(qt)}
                />
                <ExpandableUserTable
                  key={qt}
                  title="User Submissions"
                  rows={userRows}
                  summaryColumns={qtSumCols}
                  renderExpanded={row =>
                    (row.submissions as UserSubmission[]).map((sub, si) => (
                      <div key={si} className={stripCls}>
                        <span className="font-semibold text-[#8d654c]">{sub.date || '—'}</span>
                        <span className={dotCls}>·</span>
                        <span className="font-semibold text-[#ffb757]">Score {sub.total_score}</span>
                        <span className={dotCls}>·</span>
                        <span className={pillCls}
                          style={{ backgroundColor: sevColors[sub.severity_label] ?? '#8d654c' }}>
                          {sub.severity_label || '—'}
                        </span>
                        <span className={dotCls}>·</span>
                        {sub.individual_question_scores.slice(0, nItems).map((score, qi) => (
                          <span key={qi} title={respLabels[score] ?? String(score)} className={chipCls}>
                            <span className="text-[#8d654c]/50">Q{qi + 1}:</span>{score}
                          </span>
                        ))}
                      </div>
                    ))
                  }
                />
              </div>
            </>
          );
        })()}

        {/* ── GAMES & EMA ──────────────────────────────────────────────── */}
        {activeTab === 'games' && (
          <>
            {/* ─ Games ─ */}
            <h2 className="text-sm font-bold text-[#8d654c]/50 uppercase tracking-widest">Games</h2>

            {/* Game sub-tabs */}
            <div className="flex gap-2">
              {(['gonogo', 'attention', 'memory', 'counting'] as GameKey[]).map(gt => (
                <button
                  key={gt}
                  onClick={() => switchGameSubTab(gt)}
                  className={`px-5 py-2 text-sm font-semibold rounded-xl transition-all ${
                    gameSubTab === gt
                      ? 'bg-[#8d654c] text-white shadow-sm'
                      : 'bg-white text-[#8d654c]/60 hover:text-[#8d654c] shadow-sm'
                  }`}
                >
                  {GAME_LABELS[gt]}
                </button>
              ))}
            </div>

            {/* Selected game: stat cards + chart + table */}
            {(() => {
              const gt = gameSubTab;
              const uniqueUsers = new Set((metrics.gameSubmissions[gt] ?? []).map(s => s.uid)).size;
              const means = metrics.gameMeans[gt];
              const gameRows = buildGameRows(gt);

              const gameSumCols: SummaryColumn[] = [
                { header: 'Sessions',    align: 'center', render: row => row.count },
                { header: 'Latest Date', align: 'center', render: row => (
                  <span className="font-mono text-xs">{row.latestDate || '—'}</span>
                )},
              ];

              return (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <StatCard
                      label={`${GAME_LABELS[gt]} Sessions`}
                      value={metrics.gamesPlayed[gt] ?? 0}
                      sub="sessions played"
                      color="#ffb757"
                    />
                    <StatCard
                      label="Users Played"
                      value={uniqueUsers}
                      sub="unique users"
                      color="#8d654c"
                    />
                  </div>
                  {means && Object.keys(means).length > 0 && (
                    <GameMeanCards gt={gt} means={means} />
                  )}
                  <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                    <FilterBar
                      fields={GAME_FILTER_FIELDS}
                      values={gameFilterValues}
                      onChange={(k, v) => setGameFilterValues(prev => ({ ...prev, [k]: v }))}
                      sortOptions={GAME_SORT_OPTIONS}
                      sortValue={gameSortBy}
                      onSortChange={setGameSortBy}
                      onExport={() => exportGameCSV(gt)}
                    />
                    <ExpandableUserTable
                      key={gt}
                      title={`${GAME_LABELS[gt]} — User Sessions`}
                      rows={gameRows}
                      summaryColumns={gameSumCols}
                      renderExpanded={row =>
                        (row.sessions as GameSession[]).map((session, si) => (
                          <div key={si} className={stripCls}>
                            <span className="font-semibold text-[#8d654c]">{session.date || '—'}</span>
                            <span className={dotCls}>·</span>
                            {Object.entries(GAME_METRIC_LABELS[gt] ?? {}).map(([key, label]) => {
                              const val = session.metrics[key];
                              if (val == null) return null;
                              return (
                                <span key={key} className={chipCls}>
                                  <span className="text-[#8d654c]/50">{label}:</span>
                                  {Number.isInteger(val) ? val : val.toFixed(2)}
                                </span>
                              );
                            })}
                          </div>
                        ))
                      }
                    />
                  </div>
                </>
              );
            })()}

            {/* ─ Journal ─ */}
            <h2 className="text-sm font-bold text-[#8d654c]/50 uppercase tracking-widest mt-2">Journal</h2>
            {(() => {
              const moodCounts: Record<string, number> = {};
              for (const e of metrics.journalEntries) {
                if (e.mood) moodCounts[e.mood] = (moodCounts[e.mood] ?? 0) + 1;
              }
              const hasMoodData = Object.keys(moodCounts).length > 0;
              const moodBars: VBar[] = Object.entries(moodCounts)
                .sort(([, a], [, b]) => b - a)
                .map(([mood, count]) => ({
                  label: mood.charAt(0).toUpperCase() + mood.slice(1),
                  value: count,
                  color: MOOD_COLORS[mood.toLowerCase()] ?? '#8d654c',
                }));
              const journalRows = buildJournalRows();
              const journalSumCols: SummaryColumn[] = [
                { header: 'Entries', align: 'center', render: row => row.count },
                { header: 'Guided',  align: 'center', render: row => (
                  <span className="text-[#22c55e] font-semibold">{row.guidedCount}</span>
                )},
                { header: 'Latest Date', align: 'center', render: row => (
                  <span className="font-mono text-xs">{row.latestDate || '—'}</span>
                )},
              ];

              return (
                <>
                  <div className={`grid gap-4 ${hasMoodData ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-2 md:grid-cols-3'}`}>
                    <StatCard label="Total Journal Entries" value={metrics.journalTotal} sub="all entries written" color="#ffb757" />
                    <StatCard label="Written in Check-ins" value={metrics.journalWrittenGuided} sub="from guided check-ins" color="#22c55e" />
                    <StatCard label="Skipped in Check-ins" value={journalSkipped} sub="guided check-ins without journal" color="#ef4444" />
                    {hasMoodData && (
                      <StatCard
                        label="Moods Logged"
                        value={Object.values(moodCounts).reduce((a, b) => a + b, 0)}
                        sub={`${Object.keys(moodCounts).length} distinct mood${Object.keys(moodCounts).length !== 1 ? 's' : ''}`}
                        color="#8d654c"
                      />
                    )}
                  </div>
                  {hasMoodData && <VerticalBars bars={moodBars} title="Mood Distribution" />}
                  <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                    <FilterBar
                      fields={JOURNAL_FILTER_FIELDS}
                      values={journalFilterValues}
                      onChange={(k, v) => setJournalFilterValues(prev => ({ ...prev, [k]: v }))}
                      sortOptions={JOURNAL_SORT_OPTIONS}
                      sortValue={journalSortBy}
                      onSortChange={setJournalSortBy}
                      onExport={exportJournalCSV}
                    />
                    <ExpandableUserTable
                      title="Journal — User Entries"
                      rows={journalRows}
                      summaryColumns={journalSumCols}
                      renderExpanded={row =>
                        (row.entries as JournalEntry[]).map((entry, ei) => (
                          <div key={ei} className={stripCls}>
                            <span className="font-semibold text-[#8d654c]">{entry.date || '—'}</span>
                            <span className={dotCls}>·</span>
                            <span className={pillCls}
                              style={{ backgroundColor: entry.checkinType === 'guided' ? '#22c55e' : '#8d654c' }}>
                              {entry.checkinType === 'guided' ? 'Guided' : 'Standalone'}
                            </span>
                            {entry.mood && (
                              <>
                                <span className={dotCls}>·</span>
                                <span className={chipCls}>
                                  <span className="text-[#8d654c]/50">Mood:</span>{entry.mood}
                                </span>
                              </>
                            )}
                          </div>
                        ))
                      }
                    />
                  </div>
                </>
              );
            })()}

            {/* ─ EMA ─ */}
            <h2 className="text-sm font-bold text-[#8d654c]/50 uppercase tracking-widest mt-2">EMA</h2>
            {(() => {
              const emaRows = buildEmaRows();
              const emaSumCols: SummaryColumn[] = [
                { header: 'Sessions',    align: 'center', render: row => row.count },
                { header: 'Latest Date', align: 'center', render: row => (
                  <span className="font-mono text-xs">{row.latestDate || '—'}</span>
                )},
                { header: 'Top Slot', align: 'left', render: row => (
                  <span className={`${pillCls} text-xs px-2 py-0.5`}
                    style={{ backgroundColor: EMA_SLOT_COLORS[row.topSlot] ?? '#8d654c' }}>
                    {EMA_SLOT_LABELS[row.topSlot] ?? row.topSlot}
                  </span>
                )},
              ];

              return (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <StatCard label="EMA Sessions" value={metrics.emaSessions} sub="total completed" color="#8d654c" />
                    <div className="md:col-span-2">
                      <SimpleBarChart data={metrics.emaByTimeSlot} title="EMA Sessions by Time Slot" labelMap={EMA_SLOT_LABELS} color="#ffb757" />
                    </div>
                  </div>
                  <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                    <FilterBar
                      fields={EMA_FILTER_FIELDS}
                      values={emaFilterValues}
                      onChange={(k, v) => setEmaFilterValues(prev => ({ ...prev, [k]: v }))}
                      sortOptions={EMA_SORT_OPTIONS}
                      sortValue={emaSortBy}
                      onSortChange={setEmaSortBy}
                      onExport={exportEmaCSV}
                    />
                    <ExpandableUserTable
                      title="EMA — User Sessions"
                      rows={emaRows}
                      summaryColumns={emaSumCols}
                      renderExpanded={row =>
                        (row.entries as EmaEntry[]).map((entry, ei) => (
                          <div key={ei} className={stripCls}>
                            <span className="font-semibold text-[#8d654c]">{entry.date || '—'}</span>
                            <span className={dotCls}>·</span>
                            <span className={pillCls}
                              style={{ backgroundColor: EMA_SLOT_COLORS[entry.timeOfDay] ?? '#8d654c' }}>
                              {EMA_SLOT_LABELS[entry.timeOfDay] ?? entry.timeOfDay}
                            </span>
                            {Object.entries(entry.responses).map(([k, v]) => (
                              <React.Fragment key={k}>
                                <span className={dotCls}>·</span>
                                <span className={chipCls}>
                                  <span className="text-[#8d654c]/50">{k}:</span>{String(v)}
                                </span>
                              </React.Fragment>
                            ))}
                          </div>
                        ))
                      }
                    />
                  </div>
                </>
              );
            })()}
          </>
        )}

        {/* ── SUPPORT FOLLOW-UP ────────────────────────────────────────── */}
        {activeTab === 'support' && (() => {
          const sf = metrics.supportFollowup;
          const total = sf.yes + sf.no;
          const p = (n: number) => total > 0 ? `${Math.round((n / total) * 100)}%` : '0%';
          const entries = [...sf.entries].sort((a, b) => (b.answeredAt?.getTime() ?? 0) - (a.answeredAt?.getTime() ?? 0));
          const exportCSV = () => downloadCSV(
            `support_followup_${new Date().toISOString().slice(0, 10)}.csv`,
            [['UID', 'Response', 'Answered At (ISO)', 'Has Profile Doc'],
             ...entries.map(e => [e.uid, e.response, e.answeredAt?.toISOString() ?? '', e.hasUserDoc ? 'yes' : 'no'])],
          );
          return (
            <>
              <div className="bg-white rounded-2xl p-5 shadow-sm">
                <p className="text-xs font-semibold text-[#8d654c]/50 uppercase tracking-wide">Support follow-up question</p>
                <h2 className="text-lg font-semibold text-[#8d654c] mt-1">“{SUPPORT_FOLLOWUP_QUESTION}”</h2>
                <p className="text-xs text-[#8d654c]/50 mt-1">Asked once per user on the Home screen.</p>
              </div>
              {sf.coverage === 'partial' && !metrics.loading && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-amber-700 text-sm">
                  Partial coverage: only users with a profile record (cloud sync or notifications set up) are counted.
                  Users who answered but never set up either can't be read — Firestore rules block the collection-group query
                  {sf.coverageError ? ` (${sf.coverageError})` : ''}.
                </div>
              )}
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                <StatCard label="Answered" value={total} sub="total responses" color="#8d654c" />
                <StatCard label="Yes" value={sf.yes} sub={p(sf.yes)} color="#22c55e" />
                <StatCard label="No" value={sf.no} sub={p(sf.no)} color="#ef4444" />
              </div>
              <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
                <div className="p-4 border-b border-[#ece5de] flex items-center justify-between">
                  <h3 className="font-semibold text-[#8d654c]">Responses</h3>
                  <button onClick={exportCSV} className="text-xs px-3 py-1.5 rounded-lg bg-[#8d654c] text-white font-semibold hover:bg-[#7a5640] transition-colors">
                    Export CSV
                  </button>
                </div>
                {entries.length === 0 ? (
                  <p className="text-sm text-[#8d654c]/40 text-center py-6">No responses yet</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead className="bg-[#faf8f6] text-[#8d654c]/60 text-xs uppercase">
                      <tr>
                        <th className="text-left px-4 py-2">UID</th>
                        <th className="text-left px-4 py-2">Response</th>
                        <th className="text-left px-4 py-2">Answered</th>
                        <th className="text-left px-4 py-2">Profile doc</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map(e => (
                        <tr key={e.uid} className="border-t border-[#ece5de]">
                          <td className="px-4 py-2 font-mono text-xs text-[#8d654c]/70">{e.uid}</td>
                          <td className="px-4 py-2">
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full text-white ${e.response === 'yes' ? 'bg-[#22c55e]' : 'bg-[#ef4444]'}`}>
                              {e.response === 'yes' ? 'Yes' : 'No'}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-[#8d654c]">{e.answeredAt ? e.answeredAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '—'}</td>
                          <td className="px-4 py-2 text-[#8d654c]/60">{e.hasUserDoc ? 'Yes' : 'No'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          );
        })()}

        {/* ── USERS ────────────────────────────────────────────────────── */}
        {activeTab === 'users' && <UsersTable users={metrics.users} />}
      </main>
    </div>
  );
}
