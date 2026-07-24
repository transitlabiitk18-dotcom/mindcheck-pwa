// Pre-launch test user exclusion config.
// These rules are applied permanently, before any UI date filter.
// Based on: earliest activity timestamps verified via scripts/query-early-users.js (2026-06-19).

// Users whose cloudSyncConsentAt is before this date are always excluded.
// Covers all 20 pre-launch pilot users (consent dates: 2026-05-17 → 2026-05-26).
export const EXCLUDE_BEFORE_DATE = '2026-05-30';

// For future test sessions: add specific UIDs here to exclude individually,
// regardless of their consent date.
export const MANUAL_EXCLUDE_UIDS: string[] = [];
