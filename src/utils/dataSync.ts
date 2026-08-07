import {
  appendSensitiveArrayValue,
  getSensitiveValueSync,
  setSensitiveValue,
} from './secureVault';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

// Returns the Firebase Anonymous Auth UID — consistent across sessions via Firebase persistence.
export async function getUserId(): Promise<string> {
  const { getAuthUID } = await import('../firebase');
  return getAuthUID();
}

// ===== QUESTIONNAIRE RESPONSES =====

export async function saveQuestionnaireResponse(response: any): Promise<void> {
  const userId = await getUserId();
  const tagged = { ...response, userId };
  await appendSensitiveArrayValue('mindcheck_history', tagged);
}

export async function getQuestionnaireResponses(): Promise<any[]> {
  return getSensitiveValueSync<any[]>('mindcheck_history', []);
}

// ===== GAME METRICS =====

export async function saveGameMetrics(metrics: any): Promise<void> {
  const userId = await getUserId();
  const tagged = { ...metrics, userId };
  await appendSensitiveArrayValue('mindcheck_game_metrics', tagged);
}

export async function getGameMetrics(): Promise<any[]> {
  return getSensitiveValueSync<any[]>('mindcheck_game_metrics', []);
}

// ===== DAY LOGS (EMA CHECK-INS) =====

export async function saveDayLog(_dayLog: any): Promise<void> {
  // EMA data is saved directly by EMA flow components; this is a no-op retained for API compatibility.
}

export async function getDayLogs(): Promise<any> {
  return getSensitiveValueSync<any>('mindcheck_ema_data', {});
}

// ===== JOURNAL ENTRIES =====

export async function getJournalEntries(): Promise<any[]> {
  return getSensitiveValueSync<any[]>('mindcheck_journal_entries_all', []);
}

// ===== SUPPORT FOLLOW-UP =====

export interface SupportFollowupResponse {
  response: 'yes' | 'no';
  answeredAt: string;
  source: 'home_banner';
}

export async function saveSupportFollowupResponse(response: SupportFollowupResponse): Promise<void> {
  await setSensitiveValue('mindcheck_support_followup', response);
  // Unconditional Firestore sync — NOT gated by isCloudSyncEnabled(). This is a
  // deliberate exception: unlike questionnaires/games/journal/daylogs, the support
  // follow-up response always syncs regardless of the Cloud Backup toggle. See
  // CLAUDE.md "Firebase (Active)" for why.
  await syncSupportFollowupToFirestore(response);
}

export async function getSupportFollowupResponse(): Promise<SupportFollowupResponse | null> {
  return getSensitiveValueSync<SupportFollowupResponse | null>('mindcheck_support_followup', null);
}

// Resolves whether the user has already answered the support follow-up prompt,
// checking local storage first (fast, offline-safe) and falling back to
// Firestore (covers the case where local data was cleared — e.g. "Clear health
// data only" — but the Firestore doc and its underlying anonymous auth session
// still exist). If Firestore has an answer the local copy didn't, it's backfilled
// so subsequent checks stay local-only.
//
// KNOWN GAP: auth is anonymous, so a reinstall or new device gets a brand-new
// UID — this check cannot detect a prior answer across reinstalls/devices.
// That is an accepted limitation, not something this function tries to solve.
export async function resolveSupportFollowupResponse(): Promise<SupportFollowupResponse | null> {
  const local = getSensitiveValueSync<SupportFollowupResponse | null>('mindcheck_support_followup', null);
  if (local) return local;

  try {
    const { db } = await import('../firebase');
    const userId = await getUserId();
    const snap = await getDoc(doc(db, 'users', userId, 'supportFollowup', 'response'));
    if (snap.exists()) {
      const remote = snap.data() as SupportFollowupResponse;
      await setSensitiveValue('mindcheck_support_followup', remote);
      return remote;
    }
  } catch {
    // offline or auth not ready — fall through and treat as "not answered"
  }
  return null;
}

// ── Unconditional Firestore sync (support follow-up only) ─────────────────────
// Kept in its own queue (mindcheck_supportFollowupQueue), separate from
// firebaseSync.ts's mindcheck_firestoreQueue, because that queue's flush is
// gated behind isSyncEnabled() — this one must retry regardless of Cloud Backup.

const SUPPORT_FOLLOWUP_QUEUE_KEY = 'mindcheck_supportFollowupQueue';

function enqueueSupportFollowup(response: SupportFollowupResponse): void {
  try {
    const queue: SupportFollowupResponse[] = JSON.parse(
      localStorage.getItem(SUPPORT_FOLLOWUP_QUEUE_KEY) || '[]'
    );
    queue.push(response);
    localStorage.setItem(SUPPORT_FOLLOWUP_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // storage full — drop silently
  }
}

async function writeSupportFollowupToFirestore(response: SupportFollowupResponse): Promise<void> {
  const { db, IS_TEST_BUILD } = await import('../firebase');
  const userId = await getUserId();
  // Distinct collection (users/{uid}/supportFollowup) — structurally separate from
  // the questionnaires/games/journal/daylogs collections gated behind Cloud Backup.
  await setDoc(doc(db, 'users', userId, 'supportFollowup', 'response'), {
    ...response,
    isTestUser: IS_TEST_BUILD,
    _ts: serverTimestamp(),
  }, { merge: true });
}

async function syncSupportFollowupToFirestore(response: SupportFollowupResponse): Promise<void> {
  try {
    await writeSupportFollowupToFirestore(response);
  } catch {
    enqueueSupportFollowup(response);
  }
}

// Retries any support follow-up writes that failed (e.g. offline). Safe to call
// on every app launch — unconditional, same as the write itself.
export async function flushSupportFollowupQueue(): Promise<void> {
  const queue: SupportFollowupResponse[] = JSON.parse(
    localStorage.getItem(SUPPORT_FOLLOWUP_QUEUE_KEY) || '[]'
  );
  if (queue.length === 0) return;

  const remaining: SupportFollowupResponse[] = [];
  for (const item of queue) {
    try {
      await writeSupportFollowupToFirestore(item);
    } catch {
      remaining.push(item);
    }
  }
  localStorage.setItem(SUPPORT_FOLLOWUP_QUEUE_KEY, JSON.stringify(remaining));
}
