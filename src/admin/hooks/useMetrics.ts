import { useState, useEffect } from 'react';
import { db, collection, getDocs, query, where } from '../firebase-admin';
import { EXCLUDE_BEFORE_DATE, MANUAL_EXCLUDE_UIDS } from '../testUserExclusions';

const TEST_EXCLUDE_CUTOFF = new Date(EXCLUDE_BEFORE_DATE + 'T00:00:00Z');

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

function extractDate(docId: string, tsField?: any): string {
  const lastDash = docId.lastIndexOf('-');
  const tsStr = lastDash > 0 ? docId.slice(0, lastDash) : '';
  if (tsStr && /^\d+$/.test(tsStr)) {
    return new Date(parseInt(tsStr)).toISOString().slice(0, 10);
  }
  return tsField?.toDate?.()?.toISOString?.()?.slice(0, 10) ?? '';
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
  // Users list
  users: UserRecord[];
  testUsersExcluded: number;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

export interface UserRecord {
  uid: string;
  cloudSyncEnabled: boolean;
  cloudSyncConsentAt: any;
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
  users: [],
  testUsersExcluded: 0,
  loading: true,
  error: null,
  lastUpdated: null,
};

export function useMetrics(fromDate?: string) {
  const [metrics, setMetrics] = useState<DashboardMetrics>(EMPTY);

  const load = async () => {
    setMetrics(prev => ({ ...prev, loading: true, error: null }));
    try {
      const { auth } = await import('../firebase-admin');
      console.log('[Admin] current user:', auth.currentUser?.email, auth.currentUser?.uid, 'isAnon:', auth.currentUser?.isAnonymous);
      const usersSnap = await getDocs(collection(db, 'users'));
      console.log('[Admin] users fetched:', usersSnap.size);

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

      // Questionnaire accumulators
      const questionnaireCompletions: Record<string, number> = {};
      const questionnaireSeverity: Record<string, Record<string, number>> = {};
      const questionnaireScoreSum: Record<string, number> = {};
      const questionnaireScoreCount: Record<string, number> = {};
      const questionnaireItemSums: Record<string, number[]> = {};
      const questionnaireItemCounts: Record<string, number[]> = {};
      const questionnaireSubmissions: Record<string, UserSubmission[]> = {};

      // Game accumulators
      const gamesPlayed: Record<string, number> = {};
      const gameSums: Record<string, Record<string, number>> = {};
      const gameCounts: Record<string, number> = {};
      const gameSubmissions: Record<string, GameSession[]> = {};

      // Journal & EMA accumulators
      let journalTotal = 0;
      let journalWrittenGuided = 0;
      const journalEntries: JournalEntry[] = [];
      let emaSessions = 0;
      const emaByTimeSlot: Record<string, number> = {};
      const emaEntries: EmaEntry[] = [];

      const activityFetches: Promise<void>[] = [];
      let testUsersExcluded = 0;

      for (const userDoc of usersSnap.docs) {
        const data = userDoc.data();
        const uid = userDoc.id;
        const consentAt = data.cloudSyncConsentAt?.toDate?.();

        // Permanent pre-launch test user exclusion — not overridable by the UI date picker
        if (MANUAL_EXCLUDE_UIDS.includes(uid)) { testUsersExcluded++; continue; }
        if (consentAt && consentAt < TEST_EXCLUDE_CUTOFF) { testUsersExcluded++; continue; }

        // UI date picker filter (applied on top of the permanent exclusion)
        if (fromDate && consentAt) {
          if (consentAt < new Date(fromDate + 'T00:00:00Z')) continue;
        }

        users.push({
          uid: userDoc.id,
          cloudSyncEnabled: data.cloudSyncEnabled ?? false,
          cloudSyncConsentAt: consentAt,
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

        // Activity subcollection
        activityFetches.push(
          getDocs(collection(db, 'users', uid, 'activity')).then(actSnap => {
            for (const actDoc of actSnap.docs) {
              const a = actDoc.data();
              const date = a.date ?? '';
              if (a.event === 'app_open') {
                appOpensByDate[date] = (appOpensByDate[date] ?? 0) + 1;
              }
              if (a.event === 'tab_visit' && a.metadata?.tab) {
                const tab = a.metadata.tab;
                tabVisits[tab] = (tabVisits[tab] ?? 0) + 1;
              }
              if (a.event === 'first_consent_shown' && a.metadata?.source) {
                const src = a.metadata.source;
                consentSources[src] = (consentSources[src] ?? 0) + 1;
              }
              if (a.event === 'guided_checkin_completed') guidedCompleted++;
              if (a.event === 'individual_checkin_completed') individualCompleted++;
            }
          }).catch(() => undefined)
        );

        // Questionnaires subcollection
        activityFetches.push(
          getDocs(collection(db, 'users', uid, 'questionnaires')).then(snap => {
            for (const d of snap.docs) {
              const q = d.data();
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

              // Raw submission for user table — date from doc ID (original check-in timestamp)
              const lastDash = d.id.lastIndexOf('-');
              const tsStr = lastDash > 0 ? d.id.slice(0, lastDash) : '';
              const dateStr = tsStr && /^\d+$/.test(tsStr)
                ? new Date(parseInt(tsStr)).toISOString().slice(0, 10)
                : (q._ts?.toDate?.()?.toISOString?.()?.slice(0, 10) ?? '');
              if (!questionnaireSubmissions[qt]) questionnaireSubmissions[qt] = [];
              questionnaireSubmissions[qt].push({
                uid,
                date: dateStr,
                total_score: typeof q.total_score === 'number' ? q.total_score : 0,
                severity_label: q.severity_label ?? '',
                individual_question_scores: Array.isArray(q.individual_question_scores)
                  ? q.individual_question_scores
                  : [],
              });
            }
          }).catch(() => undefined)
        );

        // Games subcollection
        activityFetches.push(
          getDocs(collection(db, 'users', uid, 'games')).then(snap => {
            for (const d of snap.docs) {
              const g = d.data();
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
          }).catch(() => undefined)
        );

        // Journal subcollection
        activityFetches.push(
          getDocs(collection(db, 'users', uid, 'journal')).then(snap => {
            journalTotal += snap.size;
            for (const d of snap.docs) {
              const j = d.data();
              if (j.checkin_type === 'guided') journalWrittenGuided++;
              journalEntries.push({
                uid,
                date: extractDate(d.id, j._ts),
                checkinType: j.checkin_type ?? '',
                mood: typeof j.mood === 'string' ? j.mood : undefined,
              });
            }
          }).catch(() => undefined)
        );

        // Daylogs (EMA) subcollection
        activityFetches.push(
          getDocs(collection(db, 'users', uid, 'daylogs')).then(snap => {
            emaSessions += snap.size;
            for (const d of snap.docs) {
              const dl = d.data();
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
          }).catch(() => undefined)
        );
      }

      await Promise.allSettled(activityFetches);

      // Compute questionnaire means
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

      // Compute game means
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
        users,
        testUsersExcluded,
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
