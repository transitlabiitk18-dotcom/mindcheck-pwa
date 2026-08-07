/**
 * MindCheck Analysis — direct Firestore export for games / questionnaires / activity
 *
 * READ-ONLY against Firestore: only .get() calls, no writes to any collection or doc.
 * It DOES write new files to local disk (the CSVs below) — that's the only side effect.
 *
 * Does NOT touch pwa/scripts/export-users-csv.js or any existing export script.
 * Does NOT overwrite game_sessions-2026-07-16.csv / questionnaire_sessions-2026-07-16.csv
 * or any other existing file in this folder.
 *
 * Why this script exists (see CLAUDE.md "Data provenance" section):
 * the existing *_sessions-2026-07-16.csv files were produced by an unknown script that
 * drops the real `_ts` field present on the raw Firestore docs and fabricates a
 * `session_number` column that doesn't exist on the docs at all. This script reads the
 * `games` / `questionnaires` / `activity` subcollections directly, one row per doc,
 * preserving the real `_ts`.
 *
 * Usage:
 *   node export-analysis-data.js
 *
 * Requires: ../firebase-service-account.json (same key used by scripts/export-users-csv.js)
 */

const admin = require('firebase-admin');
const fs    = require('fs');
const path  = require('path');

// ─── Cohort definition — mirrors MindCheck_Analysis/CLAUDE.md exactly ─────────────
const EXCLUDE_BEFORE_DATE = new Date('2026-05-30T00:00:00.000Z');

const MANUAL_EXCLUDE_UIDS = new Set([
  'pST2fcWOrvZrnLpMQcVp7yUjZk12',
  'GCD3btd3BXTj2NAkc1Od5zDiGsX2',
  'yZgwMIJlrrcdumneNdw9knP7lyH2',
  'potipRKBpRXVNrrQBQg2MzppiNH2',
  'Wo2flOnbGhPcTaYiAVYLLtE9Wvq1',
  'a8idGQmzl5hZ0k0WnJAVMFmZfMT2',
  'i9Qj3ivK8IcWi3Qjlp53rr2Qmov1',
  'JDlfpKI4TweW1T7kM3IaGeXGLZO2',
]);

const EXPECTED_COHORT_SIZE = 118;

// ─── Init Firebase Admin ──────────────────────────────────────────────────────
const serviceAccountPath = path.join(__dirname, '../firebase-service-account.json');

if (!fs.existsSync(serviceAccountPath)) {
  console.error(`❌ Service account key not found at: ${serviceAccountPath}`);
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert(require(serviceAccountPath)),
});

const db = admin.firestore();

// ─── CSV helpers ──────────────────────────────────────────────────────────────
function escapeCSV(val) {
  if (val == null) return '';
  const str = String(val);
  return str.includes(',') || str.includes('"') || str.includes('\n')
    ? `"${str.replace(/"/g, '""')}"`
    : str;
}

function row(...cols) {
  return cols.map(escapeCSV).join(',');
}

function fmtISO(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toISOString();
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  console.log('📦 Fetching users from Firestore (read-only)...');

  const usersSnap = await db.collection('users').get();
  const allUsers = usersSnap.docs.map(d => ({ uid: d.id, ...d.data() }));
  const totalUsers = allUsers.length;

  const excludedByUid = allUsers.filter(u => MANUAL_EXCLUDE_UIDS.has(u.uid));
  const afterUidExclusion = allUsers.filter(u => !MANUAL_EXCLUDE_UIDS.has(u.uid));

  const excludedByDateOrMissing = afterUidExclusion.filter(u => {
    const consentAt = u.cloudSyncConsentAt?.toDate?.() ?? null;
    return !consentAt || consentAt < EXCLUDE_BEFORE_DATE;
  });

  const cohort = afterUidExclusion.filter(u => {
    const consentAt = u.cloudSyncConsentAt?.toDate?.() ?? null;
    return consentAt && consentAt >= EXCLUDE_BEFORE_DATE;
  });

  console.log(`   Total users:                         ${totalUsers}`);
  console.log(`   Excluded by manual UID:              ${excludedByUid.length}`);
  console.log(`   Excluded by date cutoff / no ts:     ${excludedByDateOrMissing.length}`);
  console.log(`   Cohort:                              ${cohort.length}`);

  if (cohort.length !== EXPECTED_COHORT_SIZE) {
    console.error(
      `\n❌ Cohort size mismatch: got ${cohort.length}, expected ${EXPECTED_COHORT_SIZE} ` +
      `(per MindCheck_Analysis/CLAUDE.md). Aborting before writing any CSVs — ` +
      `investigate the discrepancy first.`
    );
    process.exit(1);
  }

  console.log(`✅ Cohort size matches expected ${EXPECTED_COHORT_SIZE}. Proceeding with export.\n`);

  const outDir = __dirname;
  const dateTag = '2026-07-28';

  // ── games ─────────────────────────────────────────────────────────────────
  // Columns match game_sessions-2026-07-16.csv, with the fabricated session_number
  // and date-only field replaced by the real _ts.
  const gameMetricCols = [
    'accuracy', 'averageDigitSpan', 'averageReactionTime', 'averageSpan',
    'correctRecalls', 'correctRejections', 'correctSequences', 'correctSteps',
    'falseAlarms', 'hits', 'incorrectSteps', 'inhibitionScore', 'longestSequence',
    'longestSpan', 'misses', 'totalSteps', 'totalTime', 'totalTrials',
  ];
  const gameLines = [
    row('uid', 'game_type', 'checkin_type', 'played', '_ts', ...gameMetricCols),
  ];

  // ── questionnaires ───────────────────────────────────────────────────────
  // Columns match questionnaire_sessions-2026-07-16.csv, with session_number/date
  // replaced by real _ts. checkin_type and individual_question_scores are extra
  // fields present on the raw docs that weren't in the old CSV — included since
  // they're free (no extra reads) and useful for the longitudinal analysis.
  const qLines = [
    row('uid', 'questionnaire_type', 'checkin_type', '_ts', 'total_score', 'severity_label', 'individual_question_scores'),
  ];

  // ── activity ─────────────────────────────────────────────────────────────
  const activityLines = [
    row('uid', 'event_type', '_ts', 'date', 'local_hour', 'day_of_week', 'tz_offset_minutes',
        'tab', 'game_type', 'questionnaire_type', 'time_of_day', 'source'),
  ];

  let gameDocCount = 0, qDocCount = 0, activityDocCount = 0;

  for (const u of cohort) {
    const userRef = db.collection('users').doc(u.uid);
    const [gamesSnap, qSnap, activitySnap] = await Promise.all([
      userRef.collection('games').get(),
      userRef.collection('questionnaires').get(),
      userRef.collection('activity').get(),
    ]);

    for (const doc of gamesSnap.docs) {
      const d = doc.data();
      const m = d.metrics ?? {};
      gameLines.push(row(
        u.uid, d.game_type ?? '', d.checkin_type ?? '', d.played ?? '', fmtISO(d._ts),
        ...gameMetricCols.map(k => m[k] ?? ''),
      ));
      gameDocCount++;
    }

    for (const doc of qSnap.docs) {
      const d = doc.data();
      qLines.push(row(
        u.uid, d.questionnaire_type ?? '', d.checkin_type ?? '', fmtISO(d._ts),
        d.total_score ?? '', d.severity_label ?? '',
        Array.isArray(d.individual_question_scores) ? JSON.stringify(d.individual_question_scores) : '',
      ));
      qDocCount++;
    }

    for (const doc of activitySnap.docs) {
      const d = doc.data();
      const meta = d.metadata ?? {};
      activityLines.push(row(
        u.uid, d.event ?? '', fmtISO(d._ts), d.date ?? '', d.local_hour ?? '',
        d.day_of_week ?? '', d.tz_offset_minutes ?? '',
        meta.tab ?? '', meta.game_type ?? '', meta.questionnaire_type ?? '',
        meta.time_of_day ?? '', meta.source ?? '',
      ));
      activityDocCount++;
    }
  }

  const gameFile = path.join(outDir, `games_raw-${dateTag}.csv`);
  const qFile = path.join(outDir, `questionnaires_raw-${dateTag}.csv`);
  const activityFile = path.join(outDir, `activity-${dateTag}.csv`);

  fs.writeFileSync(gameFile, gameLines.join('\n'));
  fs.writeFileSync(qFile, qLines.join('\n'));
  fs.writeFileSync(activityFile, activityLines.join('\n'));

  console.log(`📄 Games CSV:          ${gameFile} (${gameDocCount} rows)`);
  console.log(`📄 Questionnaires CSV: ${qFile} (${qDocCount} rows)`);
  console.log(`📄 Activity CSV:       ${activityFile} (${activityDocCount} rows)`);
  console.log('\n✅ Done.');
  process.exit(0);
}

main().catch(err => {
  console.error('❌ Export failed:', err);
  process.exit(1);
});
