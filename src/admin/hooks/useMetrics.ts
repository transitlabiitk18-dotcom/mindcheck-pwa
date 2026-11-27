import { useState, useEffect } from 'react';
import { db, collection, collectionGroup, getDocs } from '../firebase-admin';
import { LAUNCH_CUTOFF, MANUAL_EXCLUDE_UIDS } from '../testUserExclusions';

export interface UserSubmission {
  uid: string;
  date: string;
  total_score: number;
  severity_label: string;
  individual_question_scores: number[];
}

export interface GameSession {
  uid: string;
  date: string;
  gameType: string;
  metrics: Record<string, number>;
}

export interface JournalEntry {
  uid: string;
  date: string;
  checkinType: string;
  mood?: string;
}

export interface EmaEntry {
  uid: string;
  date: string;
  timeOfDay: string;
  responses: Record<string, string | number>;
}

export interface SupportFollowupEntry {
  uid: string;
  response: 'yes' | 'no';
  answeredAt: Date | null;
  /** false = user answered but has no users/{uid} profile doc (never enabled sync or notifications) */
  hasUserDoc: boolean;
}

export interface SupportFollowupMetrics {
  yes: number;
  no: number;
  entries: SupportFollowupEntry[];
  /** 'full' = collection-group query succeeded (includes users without a profile doc).
   *  'partial' = only users listed in the users collection could be read. */
  coverage: 'full' | 'partial';
  coverageError?: string;
}

export interface ExclusionSummary {
  manualUid: string[];
  testFlag: string[];
  preLaunch: string[];
}

// ── Timestamp helpers ─────────────────────────────────────────────────────────

/** Doc IDs are `{epochMs}-{suffix}`; returns epoch ms or null. */
function tsFromDocId(docId: string): number | null {
  const lastDash = docId.lastIndexOf('-');
  const tsStr = lastDash > 0 ? docId.slice(0, lastDash) : '';
  if (tsStr && /^\d{10,}$/.test(tsStr)) {
    const n = parseInt(tsStr);
    return isNaN(n) ? null : n;
  }
  return null;
}

/** Firestore Timestamp | Date | ISO string | 'YYYY-MM-DD' → epoch ms or null. */
function toMs(v: any): number | null {
  if (!v) return null;
  if (typeof v.toDate === 'function') return v.toDate().getTime();
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.getTime();
  if (typeof v === 'string') {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00+05:30`) : new Date(v);
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  return null;
}

function extractDate(docId: string, tsField?: any): string {
  const ms = tsFromDocId(docId) ?? toMs(tsField);
  return ms != null ? new Date(ms).toISOString().slice(0, 10) : '';
}

function minMs(values: (number | null)[]): number | null {
  let m: number | null = null;
  for (const v of values) if (v != null && (m == null || v < m)) m = v;
  return m;
}

export interface DashboardMetrics {
  // 1.1 User Base
  totalUsers: number;
  // 1.2 Consent
  cloudSyncEnabled: number;
  cloudSyncDisabled: number;
  // 1.3 Notifications
  notifRemindersOn: number;
  notifFrequency: Record<string, number>;
  notifTimePreference: Record<string, number>;
  fcmTokenRegistered: number;
  // Activity
  appOpensByDate: Record<string, number>;
  tabVisits: Record<string, number>;
  consentSources: Record<string, number>;
  // Check-ins
  guidedCompleted: number;
  individualCompleted: number;
  // Questionnaires
  questionnaireCompletions: Record<string, number>;
  questionnaireSeverity: Record<string, Record<string, number>>;
  questionnaireMeanScore: Record<string, number>;
  questionnaireItemMeans: Record<string, number[]>;
  questionnaireSubmissions: Record<string, UserSubmission[]>;
  // Games
  gamesPlayed: Record<string, number>;
  gameMeans: Record<string, Record<string, number>>;
  gameSubmissions: Record<string, GameSession[]>;
  // Journal & EMA
  journalTotal: number;
  journalWrittenGuided: number;
  journalEntries: JournalEntry[];
  emaSessions: number;
  emaByTimeSlot: Record<string, number>;
  emaEntries: EmaEntry[];
  // Support follow-up
  supportFollowup: SupportFollowupMetrics;
  // Users list
  users: UserRecord[];
  exclusions: ExclusionSummary;
  /** Included users hidden only by the UI "first seen from" date picker */
  hiddenByDateFilter: number;
  /** Number of per-user subcollection reads that failed (data from those is missing) */
  failedReads: number;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

export interface UserRecord {
  uid: string;
  cloudSyncEnabled: boolean;
  cloudSyncConsentAt: any;
  firstSeenAt: Date | null;
  fcmToken: boolean;
  fcmRegistered: boolean;
  notificationPrefs: {
    reminders: boolean;
    frequency: string;
    timePreference: string;
    lastNotifiedAt: any;
  };
  updatedAt: any;
}

const EMPTY: DashboardMetrics = {
  totalUsers: 0,
  cloudSyncEnabled: 0,
  cloudSyncDisabled: 0,
  notifRemindersOn: 0,
  notifFrequency: {},
  notifTimePreference: {},
  fcmTokenRegistered: 0,
  appOpensByDate: {},
  tabVisits: {},
  consentSources: {},
  guidedCompleted: 0,
  individualCompleted: 0,
  questionnaireCompletions: {},
  questionnaireSeverity: {},
  questionnaireMeanScore: {},
  questionnaireItemMeans: {},
  questionnaireSubmissions: {},
  gamesPlayed: {},
  gameMeans: {},
  gameSubmissions: {},
  journalTotal: 0,
  journalWrittenGuided: 0,
  journalEntries: [],
  emaSessions: 0,
  emaByTimeSlot: {},
  emaEntries: [],
  supportFollowup: { yes: 0, no: 0, entries: [], coverage: 'partial' },
  users: [],
  exclusions: { manualUid: [], testFlag: [], preLaunch: [] },
  hiddenByDateFilter: 0,
  failedReads: 0,
  loading: true,
  error: null,
  lastUpdated: null,
};

type RawDoc = { id: string; data: any };

interface RawUser {
  uid: string;
  data: any;
  activity: RawDoc[];
  questionnaires: RawDoc[];
  games: RawDoc[];
  journal: RawDoc[];
  daylogs: RawDoc[];
  support: any | null;
}

const SUBCOLLECTIONS = ['activity', 'questionnaires', 'games', 'journal', 'daylogs', 'supportFollowup'] as const;

/** Earliest timestamp seen anywhere for this user. */
function computeFirstSeen(u: RawUser): number | null {
  const candidates: (number | null)[] = [
    toMs(u.data.cloudSyncConsentAt),
    toMs(u.data.fcmRegisteredAt),
    toMs(u.support?.answeredAt),
  ];
  for (const a of u.activity) candidates.push(toMs(a.data._ts) ?? toMs(a.data.date));
  for (const col of [u.questionnaires, u.games, u.journal, u.daylogs]) {
    for (const d of col) candidates.push(tsFromDocId(d.id) ?? toMs(d.data._ts));
  }
  return minMs(candidates);
}

export function useMetrics(fromDate?: string) {
  const [metrics, setMetrics] = useState<DashboardMetrics>(EMPTY);

  const load = async () => {
    setMetrics(prev => ({ ...prev, loading: true, error: null }));
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      console.log('[Admin] users fetched:', usersSnap.size);

      // ── Phase 1: fetch everything per user ────────────────────────────────
      let failedReads = 0;
      const rawUsers: RawUser[] = await Promise.all(usersSnap.docs.map(async userDoc => {
        const uid = userDoc.id;
        const results = await Promise.all(SUBCOLLECTIONS.map(col =>
          getDocs(collection(db, 'users', uid, col))
            .then(s => s.docs.map(d => ({ id: d.id, data: d.data() })))
            .catch(err => {
              failedReads++;
              console.warn(`[Admin] failed to read users/${uid}/${col}:`, err?.message);
              return [] as RawDoc[];
            })
        ));
        const [activity, questionnaires, games, journal, daylogs, support] = results;
        return {
          uid,
          data: userDoc.data(),
          activity, questionnaires, games, journal, daylogs,
          support: support.find(d => d.id === 'response')?.data ?? null,
        };
      }));

      // Support follow-up is written for ALL users (not gated by cloud backup), and
      // writing a subcollection doc does not create the parent users/{uid} doc —
      // so users who never enabled sync/notifications are invisible to the loop above.
      // A collection-group query catches them, if Firestore rules allow it.
      let supportCoverage: 'full' | 'partial' = 'partial';
      let supportCoverageError: string | undefined;
      const orphanSupport: { uid: string; data: any }[] = [];
      try {
        const cg = await getDocs(collectionGroup(db, 'supportFollowup'));
        const known = new Set(rawUsers.map(u => u.uid));
        for (const d of cg.docs) {
          const uid = d.ref.parent.parent?.id;
          if (uid && !known.has(uid) && d.id === 'response') orphanSupport.push({ uid, data: d.data() });
        }
        supportCoverage = 'full';
      } catch (err: any) {
        supportCoverageError = err?.message ?? String(err);
        console.warn('[Admin] supportFollowup collection-group query failed:', supportCoverageError);
      }

      // ── Phase 2: inclusion rules ──────────────────────────────────────────
      const exclusions: ExclusionSummary = { manualUid: [], testFlag: [], preLaunch: [] };
      const fromCutoff = fromDate ? new Date(`${fromDate}T00:00:00+05:30`).getTime() : null;
      let hiddenByDateFilter = 0;

      const included: { u: RawUser; firstSeen: number | null }[] = [];
      for (const u of rawUsers) {
        if (MANUAL_EXCLUDE_UIDS.includes(u.uid)) { exclusions.manualUid.push(u.uid); continue; }
        if (u.data.isTestUser === true || u.support?.isTestUser === true) { exclusions.testFlag.push(u.uid); continue; }
        const firstSeen = computeFirstSeen(u);
        if (firstSeen != null && firstSeen < LAUNCH_CUTOFF.getTime()) { exclusions.preLaunch.push(u.uid); continue; }
        if (fromCutoff != null && firstSeen != null && firstSeen < fromCutoff) { hiddenByDateFilter++; continue; }
        included.push({ u, firstSeen });
      }

      // ── Phase 3: aggregate over included users only ───────────────────────
      const users: UserRecord[] = [];
      let cloudSyncEnabled = 0;
      let cloudSyncDisabled = 0;
      let notifRemindersOn = 0;
      let fcmTokenRegistered = 0;
      const notifFrequency: Record<string, number> = {};
      const notifTimePreference: Record<string, number> = {};
      const appOpensByDate: Record<string, number> = {};
      const tabVisits: Record<string, number> = {};
      const consentSources: Record<string, number> = {};
      let guidedCompleted = 0;
      let individualCompleted = 0;

      const questionnaireCompletions: Record<string, number> = {};
      const questionnaireSeverity: Record<string, Record<string, number>> = {};
      const questionnaireScoreSum: Record<string, number> = {};
      const questionnaireScoreCount: Record<string, number> = {};
      const questionnaireItemSums: Record<string, number[]> = {};
      const questionnaireItemCounts: Record<string, number[]> = {};
      const questionnaireSubmissions: Record<string, UserSubmission[]> = {};

      const gamesPlayed: Record<string, number> = {};
      const gameSums: Record<string, Record<string, number>> = {};
      const gameCounts: Record<string, number> = {};
      const gameSubmissions: Record<string, GameSession[]> = {};

      let journalTotal = 0;
      let journalWrittenGuided = 0;
      const journalEntries: JournalEntry[] = [];
      let emaSessions = 0;
      const emaByTimeSlot: Record<string, number> = {};
      const emaEntries: EmaEntry[] = [];

      const supportEntries: SupportFollowupEntry[] = [];

      for (const { u, firstSeen } of included) {
        const { uid, data } = u;

        users.push({
          uid,
          cloudSyncEnabled: data.cloudSyncEnabled ?? false,
          cloudSyncConsentAt: data.cloudSyncConsentAt?.toDate?.(),
          firstSeenAt: firstSeen != null ? new Date(firstSeen) : null,
          fcmToken: !!data.fcmToken,
          fcmRegistered: data.fcmRegistered ?? false,
          notificationPrefs: data.notificationPrefs ?? {},
          updatedAt: data.updatedAt?.toDate?.(),
        });

        if (data.cloudSyncEnabled) cloudSyncEnabled++;
        else cloudSyncDisabled++;

        if (data.notificationPrefs?.reminders) notifRemindersOn++;
        if (data.fcmToken) fcmTokenRegistered++;

        const freq = data.notificationPrefs?.frequency;
        if (freq) notifFrequency[freq] = (notifFrequency[freq] ?? 0) + 1;

        const time = data.notificationPrefs?.timePreference;
        if (time) notifTimePreference[time] = (notifTimePreference[time] ?? 0) + 1;

        // Activity
        for (const { data: a } of u.activity) {
          const date = a.date ?? '';
          if (a.event === 'app_open') appOpensByDate[date] = (appOpensByDate[date] ?? 0) + 1;
          if (a.event === 'tab_visit' && a.metadata?.tab) {
            tabVisits[a.metadata.tab] = (tabVisits[a.metadata.tab] ?? 0) + 1;
          }
          if (a.event === 'first_consent_shown' && a.metadata?.source) {
            consentSources[a.metadata.source] = (consentSources[a.metadata.source] ?? 0) + 1;
          }
          if (a.event === 'guided_checkin_completed') guidedCompleted++;
          if (a.event === 'individual_checkin_completed') individualCompleted++;
        }

        // Questionnaires
        for (const d of u.questionnaires) {
          const q = d.data;
          const qt = q.questionnaire_type as string;
          if (!qt) continue;

          questionnaireCompletions[qt] = (questionnaireCompletions[qt] ?? 0) + 1;

          const sev = q.severity_label as string;
          if (sev) {
            if (!questionnaireSeverity[qt]) questionnaireSeverity[qt] = {};
            questionnaireSeverity[qt][sev] = (questionnaireSeverity[qt][sev] ?? 0) + 1;
          }

          if (typeof q.total_score === 'number') {
            questionnaireScoreSum[qt] = (questionnaireScoreSum[qt] ?? 0) + q.total_score;
            questionnaireScoreCount[qt] = (questionnaireScoreCount[qt] ?? 0) + 1;
          }

          if (Array.isArray(q.individual_question_scores)) {
            if (!questionnaireItemSums[qt]) questionnaireItemSums[qt] = [];
            if (!questionnaireItemCounts[qt]) questionnaireItemCounts[qt] = [];
            (q.individual_question_scores as number[]).forEach((score, i) => {
              questionnaireItemSums[qt][i] = (questionnaireItemSums[qt][i] ?? 0) + score;
              questionnaireItemCounts[qt][i] = (questionnaireItemCounts[qt][i] ?? 0) + 1;
            });
          }

          if (!questionnaireSubmissions[qt]) questionnaireSubmissions[qt] = [];
          questionnaireSubmissions[qt].push({
            uid,
            date: extractDate(d.id, q._ts),
            total_score: typeof q.total_score === 'number' ? q.total_score : 0,
            severity_label: q.severity_label ?? '',
            individual_question_scores: Array.isArray(q.individual_question_scores)
              ? q.individual_question_scores
              : [],
          });
        }

        // Games
        for (const d of u.games) {
          const g = d.data;
          const gt = g.game_type as string;
          if (!gt || !g.played) continue;

          gamesPlayed[gt] = (gamesPlayed[gt] ?? 0) + 1;
          gameCounts[gt] = (gameCounts[gt] ?? 0) + 1;

          const m = g.metrics ?? {};
          if (!gameSums[gt]) gameSums[gt] = {};
          const sessionMetrics: Record<string, number> = {};
          for (const [k, v] of Object.entries(m)) {
            if (typeof v === 'number') {
              gameSums[gt][k] = (gameSums[gt][k] ?? 0) + v;
              sessionMetrics[k] = v;
            }
          }
          if (!gameSubmissions[gt]) gameSubmissions[gt] = [];
          gameSubmissions[gt].push({ uid, date: extractDate(d.id, g._ts), gameType: gt, metrics: sessionMetrics });
        }

        // Journal
        journalTotal += u.journal.length;
        for (const d of u.journal) {
          const j = d.data;
          if (j.checkin_type === 'guided') journalWrittenGuided++;
          journalEntries.push({
            uid,
            date: extractDate(d.id, j._ts),
            checkinType: j.checkin_type ?? '',
            mood: typeof j.mood === 'string' ? j.mood : undefined,
          });
        }

        // Daylogs (EMA)
        emaSessions += u.daylogs.length;
        for (const d of u.daylogs) {
          const dl = d.data;
          const slot = (dl.time_of_day as string) ?? 'unknown';
          emaByTimeSlot[slot] = (emaByTimeSlot[slot] ?? 0) + 1;
          const responses: Record<string, string | number> = {};
          for (const [k, v] of Object.entries(dl)) {
            if (k !== 'time_of_day' && k !== '_ts' && (typeof v === 'string' || typeof v === 'number')) {
              responses[k] = v;
            }
          }
          emaEntries.push({ uid, date: extractDate(d.id, dl._ts), timeOfDay: slot, responses });
        }

        // Support follow-up
        const r = u.support?.response;
        if (r === 'yes' || r === 'no') {
          const ms = toMs(u.support.answeredAt) ?? toMs(u.support._ts);
          supportEntries.push({ uid, response: r, answeredAt: ms != null ? new Date(ms) : null, hasUserDoc: true });
        }
      }

      // Support responses from users with no users/{uid} doc — same three rules,
      // with answeredAt standing in for first-seen.
      for (const { uid, data } of orphanSupport) {
        if (MANUAL_EXCLUDE_UIDS.includes(uid)) { exclusions.manualUid.push(uid); continue; }
        if (data.isTestUser === true) { exclusions.testFlag.push(uid); continue; }
        const ms = toMs(data.answeredAt) ?? toMs(data._ts);
        if (ms != null && ms < LAUNCH_CUTOFF.getTime()) { exclusions.preLaunch.push(uid); continue; }
        if (fromCutoff != null && ms != null && ms < fromCutoff) continue;
        if (data.response === 'yes' || data.response === 'no') {
          supportEntries.push({ uid, response: data.response, answeredAt: ms != null ? new Date(ms) : null, hasUserDoc: false });
        }
      }

      // ── Means ─────────────────────────────────────────────────────────────
      const questionnaireMeanScore: Record<string, number> = {};
      for (const qt of Object.keys(questionnaireScoreSum)) {
        const count = questionnaireScoreCount[qt] ?? 0;
        if (count > 0) questionnaireMeanScore[qt] = questionnaireScoreSum[qt] / count;
      }

      const questionnaireItemMeans: Record<string, number[]> = {};
      for (const qt of Object.keys(questionnaireItemSums)) {
        questionnaireItemMeans[qt] = questionnaireItemSums[qt].map((sum, i) => {
          const c = questionnaireItemCounts[qt]?.[i] ?? 0;
          return c > 0 ? sum / c : 0;
        });
      }

      const gameMeans: Record<string, Record<string, number>> = {};
      for (const gt of Object.keys(gameSums)) {
        const count = gameCounts[gt] ?? 0;
        if (count > 0) {
          gameMeans[gt] = {};
          for (const [k, v] of Object.entries(gameSums[gt])) {
            gameMeans[gt][k] = v / count;
          }
        }
      }

      setMetrics({
        totalUsers: users.length,
        cloudSyncEnabled,
        cloudSyncDisabled,
        notifRemindersOn,
        notifFrequency,
        notifTimePreference,
        fcmTokenRegistered,
        appOpensByDate,
        tabVisits,
        consentSources,
        guidedCompleted,
        individualCompleted,
        questionnaireCompletions,
        questionnaireSeverity,
        questionnaireMeanScore,
        questionnaireItemMeans,
        questionnaireSubmissions,
        gamesPlayed,
        gameMeans,
        gameSubmissions,
        journalTotal,
        journalWrittenGuided,
        journalEntries,
        emaSessions,
        emaByTimeSlot,
        emaEntries,
        supportFollowup: {
          yes: supportEntries.filter(e => e.response === 'yes').length,
          no: supportEntries.filter(e => e.response === 'no').length,
          entries: supportEntries,
          coverage: supportCoverage,
          coverageError: supportCoverageError,
        },
        users,
        exclusions,
        hiddenByDateFilter,
        failedReads,
        loading: false,
        error: null,
        lastUpdated: new Date(),
      });
    } catch (err: any) {
      setMetrics(prev => ({ ...prev, loading: false, error: err.message ?? 'Failed to load data' }));
    }
  };

  useEffect(() => { load(); }, [fromDate]);

  return { metrics, reload: load };
}
