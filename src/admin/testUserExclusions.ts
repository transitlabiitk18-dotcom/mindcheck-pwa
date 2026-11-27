// Participant inclusion rules — applied permanently in useMetrics, before any UI filter.
// Every tab, chart and CSV export only sees users that pass ALL of these rules.
//
// Rule 1 — Launch date: a user is excluded if their FIRST-SEEN time is before launch.
//   First-seen = the earliest timestamp found anywhere for that user:
//     cloudSyncConsentAt, fcmRegisteredAt, any activity event (_ts / date),
//     the timestamp in any questionnaire / game / journal / daylog doc ID,
//     and the support follow-up answeredAt.
//   This catches pre-launch pilot users even if they never enabled cloud sync
//   (the old rule only looked at cloudSyncConsentAt, which sync-off users don't have).
//   Users with no timestamp at all are kept (they contribute no dated data).
//
// Rule 2 — Test build flag: user doc (or support follow-up doc) has isTestUser === true.
//   Written by tester builds deployed to mindcheck-pwa-test (VITE_TEST_BUILD=true).
//
// Rule 3 — Known tester accounts: UID is in MANUAL_EXCLUDE_UIDS.

// App launched 30 May 2026. Cutoff is midnight IST.
export const LAUNCH_DATE = '2026-05-30';
export const LAUNCH_CUTOFF = new Date(`${LAUNCH_DATE}T00:00:00+05:30`);

// Known tester/QA accounts — always excluded.
export const MANUAL_EXCLUDE_UIDS: string[] = [
  'pST2fcWOrvZrnLpMQcVp7yUjZk12',
  'GCD3btd3BXTj2NAkc1Od5zDiGsX2',
  'yZgwMIJlrrcdumneNdw9knP7lyH2',
  'potipRKBpRXVNrrQBQg2MzppiNH2',
  'Wo2flOnbGhPcTaYiAVYLLtE9Wvq1',
  'a8idGQmzl5hZ0k0WnJAVMFmZfMT2',
  'i9Qj3ivK8IcWi3Qjlp53rr2Qmov1',
  'JDlfpKI4TweW1T7kM3IaGeXGLZO2',
  'bjQyydP3tZRFNWlE6Dr0yfVS8s42',
  '7e1bPgiMFLhpG3vFQv8DgtiQ25a2',
  'T4MfiKvGnAds9M8RZXliIoa22CE3',
];

// Exact question text shown in the app's SupportFollowupModal (testing/development branches).
export const SUPPORT_FOLLOWUP_QUESTION =
  'Have you reached out to a psychologist or counselor after using the app?';
