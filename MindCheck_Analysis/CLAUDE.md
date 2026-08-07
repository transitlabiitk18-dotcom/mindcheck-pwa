# MindCheck Analysis — Context for Claude Code

This file lives in `MindCheck_Analysis/` (separate from the `pwa/` repo) and covers the
**data analysis side** of the project: correlation study + new longitudinal/behavioral
analysis. Read this before touching the notebook or any exports.

---

## Cohort definition (apply everywhere, every re-export)

1. **Date cutoff:** only include users created **on or after 2026-05-30**.
   **Caveat:** no genuine `createdAt` field exists on user docs. `cloudSyncConsentAt` is used
   as the proxy for creation date — the same field `testUserExclusions.ts` / `useMetrics.ts`
   already rely on. Some users have neither field (no `cloudSyncConsentAt`, no other timestamp),
   so they can't be dated at all and are excluded on that basis.
   **Actual cohort result:** 179 total users → 8 excluded by UID (manual test-UID list below) →
   53 more excluded by date cutoff or missing timestamp → **118 users in cohort**.
   **118 vs 110 caveat (confirmed 2026-07-28):** 118 is the cohort *size* (consented + dated +
   not manually excluded), not the count of users with any recorded activity. The union of uids
   across `activity-2026-07-28.csv` / `games_raw-2026-07-28.csv` / `questionnaires_raw-2026-07-28.csv`
   is **110**. The other 8 cohort members consented to cloud sync but have zero
   activity/game/questionnaire rows in any export — they never engaged with the app after
   consenting. This is expected, not an export bug. Any notebook that asserts on cohort size
   should assert against the **union of uids actually present in the data (110)**, and separately
   report the 118−110 gap as a documented finding rather than hard-failing on it.
2. **Manual exclusions (test UIDs):** always exclude these 8, regardless of date:
   ```
   pST2fcWOrvZrnLpMQcVp7yUjZk12
   GCD3btd3BXTj2NAkc1Od5zDiGsX2
   yZgwMIJlrrcdumneNdw9knP7lyH2
   potipRKBpRXVNrrQBQg2MzppiNH2
   Wo2flOnbGhPcTaYiAVYLLtE9Wvq1
   a8idGQmzl5hZ0k0WnJAVMFmZfMT2
   i9Qj3ivK8IcWi3Qjlp53rr2Qmov1
   JDlfpKI4TweW1T7kM3IaGeXGLZO2
   ```
3. **Status as of 2026-07-28:** these 8 UIDs are present in the current CSVs
   (`game_sessions-2026-07-16.csv`: 13 rows, `questionnaire_sessions-2026-07-16.csv`: 5 rows,
   `activity-2026-05-30.csv`: 9 rows, `users-2026-05-30.csv`: 1 row) and are **not yet filtered
   out anywhere** — not in the repo's export scripts, not in the notebook. Filtering must happen
   in the notebook (right after `pd.read_csv`, before any pivot/join) until the export scripts
   are fixed.
4. Repo-side fix (separate from analysis, tracked in `pwa/` repo, not here):
   `src/admin/testUserExclusions.ts` has an empty `MANUAL_EXCLUDE_UIDS` array meant for exactly
   this list — only affects the live admin dashboard, does not affect CSV exports.
   `scripts/export-users-csv.js` has no UID filtering at all (only filters by
   `cloudSyncConsentAt` date range). Check current state of both before assuming this is fixed.

---

## Data provenance — what produces what (as of 2026-07-28)

| File | Producer | Has `uid` | Has real timestamp (`_ts`) | Notes |
|---|---|---|---|---|
| `game_sessions-2026-07-16.csv` | **Unknown** — no script in `pwa/` repo produces this filename or a `session_number` column | ✅ | ❌ in the CSV, but the underlying Firestore docs **do** have a real `_ts` (confirmed via sampled docs) — it's dropped by whichever unknown script wrote this CSV | The CSV's `session_number` is also synthesized by that unknown script — it does not exist in the raw Firestore docs at all (`session_number` was `undefined` when read directly) |
| `questionnaire_sessions-2026-07-16.csv` | **Unknown**, same as above | ✅ | Same as above — Firestore docs have real `_ts`, dropped in this CSV | Same `session_number`-is-synthetic caveat as above |
| `activity-2026-05-30.csv` | `scripts/export-users-csv.js` (repo) | ✅ | ✅ real, fine-grained, **per-interaction** `_ts` (not just session-level) | Older export (05-30, not 07-16) — check date range before use. See activity collection note below |
| `daylogs-2026-05-30.csv` | `scripts/export-users-csv.js` lines 161–174 | ✅ | ❌ — script reads `_ts` internally but only emits derived `date`, not raw `_ts` | Columns: `uid, date, time_of_day, question, response`. Stale (05-30). No newer export exists. |
| Journal entries | **No export path exists anywhere** — no script, no function references a journal collection | — | — | Must be built from scratch if journaling data is to be included |
| `mann_whitney_results.csv` | Notebook output (cell ~24-ish) | — | — | Output, not input. Currently generated from **unfiltered** data (includes test UIDs) — stale until notebook is re-run post-fix |
| `figures/all_scatterplots_grid.png` | Notebook output | — | — | Same staleness caveat |

**Open provenance gap:** the `_sessions-*.csv` files (games + questionnaires) were NOT produced
by anything in the `pwa/` repo's `scripts/`. Their generating script is unverified, but we now
know it drops the real `_ts` that exists on the source Firestore docs and fabricates
`session_number` (not present in the raw docs). Treat the exact generation process as unknown
until located, but treat the missing-timestamp problem as an export-time artifact, not a data
availability problem.

**Activity collection:** carries real per-interaction `_ts`, fine-grained — not session-level.
Event types include `app_open`, `tab_visit`, `checkin_started`/`checkin_completed`,
`questionnaire_completed`, `game_played`, `game_skipped`, `journal_skipped`,
`ema_started`/`ema_completed`, `support_resources_viewed`, and others. Confirmed it corroborates
games/questionnaires timestamps almost exactly (60ms apart on a matched event). Per-user row
counts are per-event, not per-session (e.g. one user had 22 activity docs across a handful of
sessions) — don't treat activity row count as a session count.

---

## Analysis export script (`export-analysis-data.js`)

Lives in `MindCheck_Analysis/` (this folder, not the `pwa/` repo). Separate from and does
**not** modify or replace `pwa/scripts/export-users-csv.js`.

**Purpose:** fixes the timestamp gap described above by reading `_ts` directly off the
`games` / `questionnaires` / `activity` Firestore subcollection docs, one row per doc —
bypassing whatever unknown script produced the old `*-2026-07-16.csv` files (which drop the
real `_ts` and fabricate a `session_number` that doesn't exist on the raw docs).

**Cohort logic:** mirrors this file's cohort rule exactly — excludes the 8 manual UIDs,
then requires `cloudSyncConsentAt >= 2026-05-30`. Hard-aborts before writing any CSVs if the
resulting cohort count isn't exactly 118.

**Outputs** (in this folder):
- `games_raw-2026-07-28.csv`
- `questionnaires_raw-2026-07-28.csv`
- `activity-2026-07-28.csv`

These are the **new canonical source for the notebook going forward**. The old
`game_sessions-2026-07-16.csv` / `questionnaire_sessions-2026-07-16.csv` /
`activity-2026-05-30.csv` files are kept on disk but should be treated as
**superseded/deprecated** — the `_raw` files have real `_ts` and no fabricated
`session_number`.

**Column notes:**
- Games/questionnaires CSVs match the old CSVs' column names, with real `_ts` replacing
  the old `session_number`/`date` columns, plus free extra fields pulled from the same
  doc read (`checkin_type` on both; `individual_question_scores` on questionnaires).
- Activity CSV: `uid, event_type, _ts, date, local_hour, day_of_week, tz_offset_minutes`,
  plus flattened `metadata` fields (`tab, game_type, questionnaire_type, time_of_day, source`).

**Dependency:** uses `../firebase-service-account.json` (same key `export-users-csv.js`
uses). Resolves `firebase-admin` from `pwa/node_modules` via Node's normal upward module
resolution — no separate install needed for this folder.

---

## Notebook state (`mindcheck_correlation_analysis.ipynb`, 831 KB, 32 cells, last modified 2026-07-16)

- Loads the two `_sessions` CSVs directly, no UID filtering anywhere.
- Pivots + inner-joins questionnaires/games on `(uid, date)`.
- Pearson + Spearman on 4 questionnaires × 5 game metrics (`counting_averageReactionTime`,
  `digitspan_longestSpan`, `gonogo_inhibitionScore`, `gonogo_misses`,
  `spatialspan_longestSequence`). Spearman is primary (3 of 5 metrics are skewed).
- Ad-hoc score-threshold outlier exclusion in cell 24 (not UID-based).
- Mann-Whitney U (high/low symptom groups) + BH-FDR correction.
- Heatmap viz.
- Optional mixed-effects model (statsmodels `mixedlm`), not run by default.
- `phq9.ipynb` is a dead empty stub — ignore.

**Needed fix:** add UID + date-cutoff filter right after the two `pd.read_csv` calls (before
cell 3's pivot/join). Show diff before applying. Full notebook re-run required afterward since
every downstream output currently includes the 8 test users.

---

## Longitudinal / behavioral analysis — supervisor-requested addition (2026-07-28)

Framing: not a lab neuropsych battery — a **continuous digital mental health observatory**.
Goal: reconstruct latent cognitive-affective state from weak signals over time
(life events → mood → decision to engage → cognitive performance), even at small N.

Planned angles (see day-by-day plan in chat, not duplicated here):
- Engagement/behavior patterns: session frequency, inter-session gaps, streaks,
  completion-type mix (games-only / questionnaires-only / both / journal-only)
- Within-subject cognitive trend slopes over repeated sessions (esp. `gonogo_inhibitionScore`,
  `gonogo_misses`, `spatialspan_longestSequence` — visuospatial WM + inhibitory control,
  per supervisor's specific callout)
- Mood/journal integration — **blocked**: no journal export exists yet (see provenance table)
- Severity trend vs. cognitive trend, per-subject
- 3–5 illustrative case-study timelines

**Timestamp gap blocks true session-time analysis:** none of the current CSVs have a real `_ts`,
only day-level `date`. To get actual time-of-day / inter-session-gap-in-hours (not just days),
need to pull `_ts` from Firestore directly — check the `activity` collection/export in Firestore
(not just the stale `activity-2026-05-30.csv`) for finer-grained session timing, since that's the
collection most likely to carry real timestamps per open/interaction event.

**Next investigation step (not yet done):** check Firestore's `activity` collection directly
(via a fresh export or direct query) for:
1. Whether it has real `_ts` per event (app-open, session-start, session-end)
2. Whether it can be joined back to `game_sessions`/`questionnaire_sessions` via `uid` + `date`
   + `session_number` to recover approximate real timestamps for the existing session data
3. Row-level granularity — is it one row per app-open, or per some other event type?

---

## Working agreement (carries over from `pwa/` repo norms)

- Investigate and report findings with file:line refs before editing.
- Show diffs before committing/applying changes to the notebook.
- No drive-by fixes — keep changes targeted to what was asked.
- This analysis folder is separate from the `pwa/` git repo — don't assume repo norms
  (branch, deploy targets) apply here; this folder isn't tracked in git.
