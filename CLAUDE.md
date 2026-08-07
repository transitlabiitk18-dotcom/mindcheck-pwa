# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Vite dev server at http://localhost:3000
npm run build      # Vite build only → dist/
npm run build:pwa  # Vite build + writes dist/.vercel/project.json (Vercel project ID)
npm run deploy     # Full deploy pipeline: build:pwa → prep-vercel-output.js → vercel deploy --prebuilt --prod
npm run build:test  # Vite build with VITE_TEST_BUILD=true (no project.json write — targeting is env-var based)
npm run deploy:test # Full test-build deploy pipeline: build:test → prep-vercel-output.js → vercel deploy --prod, targeted via VERCEL_ORG_ID/VERCEL_PROJECT_ID env vars
```

No lint or test commands are configured. TypeScript strict mode is disabled (`strict: false` in tsconfig.json).

## Deployment

This repo has **THREE separate Vercel deploy targets** — do not confuse them.

### 1. Main PWA app

- **Branch:** `development`
- **Vercel project:** `mindcheck-pwa` (`prj_KWPh3eKQ9jnFiRxpKpTemnyd1wOx`)
- **Production URL:** https://mindcheck-pwa.vercel.app
- **Linked via:** root `.vercel/` folder (default — no flags needed)
- **Deploy command:** `npm run deploy`, which runs:
  1. `build:pwa` — Vite build + injects Vercel `project.json` into `dist/.vercel/`
  2. `scripts/prep-vercel-output.js` — copies `dist/` → `.vercel/output/static/`, writes `config.json` with SPA fallback route (`src: '/(.*)'` → `/index.html`)
  3. `vercel deploy --prebuilt --prod` — uploads the prebuilt output

**Always use `npm run deploy`** for this target — never deploy manually with `vercel dist --prod` or similar.

### 2. Analytics dashboard

- **Branch:** `dashboard`
- **Vercel project:** `mindcheck-dashboard` (`prj_LvXQg8TCZItEpZNoH4n5zEfdS43T`)
- **Production URL:** https://mindcheck-dashboard.vercel.app
- **Linked via:** `.vercel-dashboard/.vercel/project.json` — must pass `--local-config .vercel-dashboard/.vercel/project.json` (or equivalent) when deploying, since the default root `.vercel/` always resolves to `mindcheck-pwa`.
- **Deploy command:** **UNCONFIRMED** — no `deploy:dashboard` script exists in `package.json` and no dashboard-specific build config was found. Before deploying the dashboard for the first time under this documented setup, confirm the correct command (likely `vercel deploy --prebuilt --prod --local-config .vercel-dashboard/.vercel/project.json` or similar) and update this section once verified.

### 3. Test builds (testers/QA)

- **Branch:** `testing`
- **Vercel project:** `mindcheck-pwa-test` (`prj_rksSoRa5tXV0aTVvGAFtTVVpa9Kd`)
- **Production URL:** TBD — fill in once a first deploy has run.
- **Linked via:** environment variables passed directly on the deploy command — `VERCEL_ORG_ID=team_lDTCE7TrMS7hwzb502HVTe22 VERCEL_PROJECT_ID=prj_rksSoRa5tXV0aTVvGAFtTVVpa9Kd`, not a `.vercel/project.json` file. This deliberately avoids touching the root `.vercel/` folder (which always resolves to `mindcheck-pwa`), so there's no risk of overwriting or reading the wrong project link.
- **Deploy command:** `npm run deploy:test`, which runs:
  1. `build:test` — Vite build with `VITE_TEST_BUILD=true` baked in (no `project.json` write needed, since targeting happens via env vars on the deploy step, not the filesystem)
  2. `scripts/prep-vercel-output.js` — same generic prebuilt-output prep as the other two targets
  3. `cross-env VERCEL_ORG_ID=... VERCEL_PROJECT_ID=... vercel deploy --prebuilt --prod` — uploads the prebuilt output to `mindcheck-pwa-test`, project identity supplied entirely via env vars for this one invocation
- **Purpose:** tester/QA builds tag their Firestore user docs with `isTestUser: true` (see `src/firebase.ts` `IS_TEST_BUILD`), so their data can be filtered out of real participant analysis. Uses the **same Firebase backend** as `mindcheck-pwa` — not a separate Firebase project.
- **Note:** project targeting uses `cross-env VERCEL_ORG_ID=... VERCEL_PROJECT_ID=... vercel deploy ...` — `cross-env` supports multiple env var assignments ahead of a single command, so this works cross-platform the same way the rest of the repo's scripts do (`BUILD_TARGET`, `VITE_TEST_BUILD`).

**Known issue — dashboard target's `--local-config` flag is likely non-functional for project targeting.** `--local-config` points the Vercel CLI at an alternate `vercel.json`-style build-config file, not a project-linking file — it does not do what the "Analytics dashboard" section above currently assumes. The dashboard's deploy command is already marked `UNCONFIRMED` for this reason. Before the next real dashboard deploy, verify project targeting works as documented, or switch it to the same `VERCEL_ORG_ID`/`VERCEL_PROJECT_ID` env-var approach used by the test-build target above (recommended — it's the confirmed-working mechanism).

**All three projects are manual CLI deploys, NOT Vercel Git-integration auto-deploy.** Pushing to a branch does not deploy anything by itself — someone must explicitly run the deploy command. (Vercel Git integration IS connected for **preview** URLs on `mindcheck-pwa` — branch pushes may auto-generate `*-git-<branch>-*.vercel.app` preview links — but this is separate from production and does not affect either production URL.)

### Standing rule — before ANY production deploy

Always confirm and state explicitly, before running a `--prod` deploy (even if not asked):
1. Which branch is currently checked out
2. Which Vercel project/config this deploy will target (root `.vercel/` = `mindcheck-pwa`, `.vercel-dashboard/.vercel/` = `mindcheck-dashboard`)
3. Which production URL this will affect

**History note:** `master`, `development`, and `dashboard` branches have each ended up on the main app's production URL at different points in the past, from deploying while the wrong branch was checked out with root `.vercel/` active. This section exists to prevent that recurring.

**After deploying:** the device will still serve the old version from the service worker cache. Testers must **force-close and reopen the PWA** (not just refresh) — the new service worker activates only on full app restart.

## Architecture Overview

MindCheck is a React + TypeScript mental wellness app. It runs as a web app in the browser and is packaged as an Android APK via Capacitor. The `dist/` directory is the Capacitor `webDir`.

### Navigation Model

There is **no routing library**. Navigation is entirely state-driven in `App.tsx`, which holds a `currentTab` string and 10+ boolean modal states. Switching screens means calling `setCurrentTab('trends')` etc. Modals are layered on top via conditional rendering.

### Data Flow

```
CheckInFlow (questionnaires + games)
  → CompletionSummary (calls save helpers)
  → localStorage (primary store)
  → TrendsScreen (reads localStorage, renders Recharts)
  → ProfileScreen (export, error logs, settings)
```

`dataSync.ts` contains Supabase sync logic but cloud sync is **hardcoded to `false`** — all data stays in localStorage only.

### Data Save Timing

Data is **not saved continuously** — it is written at specific completion points:

| Event | What gets saved | When |
|-------|----------------|------|
| Game score screen appears | Game metrics → `mindcheck_game_metrics` | `GameScoreScreen` `useEffect` on mount, via `saveGameMetrics()` |
| Full check-in completed | PHQ-9/GAD-7/PSS/RSES scores → `mindcheck_history` | `CompletionSummary` save helpers |
| Mid-game exit (back button) | **Nothing** | `onBack` is called; `onComplete` is never reached |
| Mid-check-in exit | **Nothing** | Questionnaire answers are in-memory only until `CompletionSummary` |

If the user quits mid-game, that game's data is lost. If they quit after a game's score screen appears, that game is saved but any incomplete questionnaires are not.

### Key localStorage Keys

All keys use the `mindcheck_` prefix:

| Key | Contents |
|-----|----------|
| `mindcheck_history` | Check-in responses (PHQ-9, GAD-7, PSS, RSES scores) |
| `mindcheck_game_metrics` | Game performance data |
| `mindcheck_journal_entries_all` | Journal entries |
| `mindcheck_ema_data` | Daily EMA check-in logs |
| `mindcheck_error_logs` | Last 50 on-device error logs |
| `mindcheck_user_id` | Device-scoped ID (`user-{timestamp}-{random}`) |
| `mindcheck_preferences` | User settings |
| `mindcheck_onboarded` | Boolean first-launch flag |
| `mindcheck_dark_mode` | Dark mode toggle state |
| `mindcheck_cloud_backup_enabled` | `'true'`/`'false'` — user consent for Firebase cloud sync |
| `mindcheck_sync_preference_asked` | `'true'` once the user has been shown the sync prompt |

### Component Hierarchy

- **`App.tsx`** — root orchestrator: tab state, modal states, onboarding flow, dark mode, journal deduplication on startup
- **`CheckInHub.tsx`** — home tab; daily quotes, week calendar, navigation to other flows
- **`CheckInFlow.tsx`** — full check-in: randomizes questionnaire order (PHQ-9, GAD-7, PSS, RSES), interleaves 3 games, optional journal prompt
- **`EMAFlow.tsx`** — lightweight daily check-in (separate from full check-in)
- **`TrendsScreen.tsx`** — Recharts visualizations of score history
- **`ProfileScreen.tsx`** — export (JSON/CSV/TXT), error log viewer, settings modals
- **`src/components/games/`** — Go/No-Go, Attention, Memory, Counting mini-games (GoNoGoGame, AttentionGame, MemoryGame, CountingGame, CognitiveGame)
- **`src/components/ui/`** — 49 Radix UI wrapper components
- **`src/utils/errorLogger.ts`** — on-device error logger (stores to `mindcheck_error_logs`)

### Error Logging

The app has a built-in on-device crash reporter accessible at Profile → Error Logs. It hooks `window.onerror`, `unhandledrejection`, and a React error boundary to capture and store the last 50 errors in localStorage. Use `errorLogger.log(type, message, error)` to log manually. Error types: `react`, `js`, `promise`, `storage`, `manual`.

### App Version

Single source of truth: `src/utils/appConfig.ts` — `APP_VERSION = '1.9.2'`. Used in error logs and data exports.

### Styling Conventions

- Max-width container: 390px (iPhone standard), set in `vite.config.ts`
- Bottom nav clearance: `pb-20` (80px)
- Dark mode: toggled via `className` conditionals + Tailwind `dark:` prefix; state lives in `App.tsx` and persists to `mindcheck_dark_mode`
- Color palette: dark brown `#1a1410`, light cream `#ece5de`

### Firebase (Active)

Firebase is live and used for two things:

**1. Push notifications (FCM)** — always active if the user grants notification permission. `src/firebase.ts` exports `requestFCMToken()` and `revokeFCMToken()`. The Workbox service worker (`sw.js`) includes `sw-push.js` via `importScripts` to handle incoming push events. Anonymous auth (`signInAnonymously`) is eagerly started on module load.

**2. Cloud backup (user-consented)** — `src/utils/cloudSync.ts`. Gated by `localStorage.getItem('mindcheck_cloud_backup_enabled') === 'true'`. When enabled, `uploadAllLocalData()` bulk-uploads questionnaire history, game metrics, journal entries, and EMA data to Firestore under `users/{uid}/` with deterministic doc IDs (idempotent upserts). The user can enable/disable this in settings; it is off by default.

**Exception — support follow-up response is ALWAYS synced:** `saveSupportFollowupResponse()` in `src/utils/dataSync.ts` writes the user's yes/no response (from `SupportFollowupModal`) to Firestore at `users/{uid}/supportFollowup/response` **unconditionally** — it does NOT check `isCloudSyncEnabled()`/`isSyncEnabled()`. This is deliberate and differs from every other data type (questionnaires, games, journal, daylogs), which sync ONLY when Cloud Backup is enabled. A dedicated offline queue (`mindcheck_supportFollowupQueue`, flushed via `flushSupportFollowupQueue()` on app launch in `App.tsx`) retries failed writes — kept separate from `mindcheck_firestoreQueue` because that queue's flush is itself gated behind the Cloud Backup flag. The Firestore path (`supportFollowup` collection) is intentionally distinct from the gated collections so this exception is visible in the data structure itself. Do not fold this into the Cloud Backup gating without updating `PRIVACY_POLICY.md` Section 2.4 accordingly.

Firebase config is read from `VITE_FIREBASE_*` env vars (set in `.env`; values are safe to expose — security enforced by Firestore Rules).

**Privacy policy note:** `PRIVACY_POLICY.md` (root) states "no data ever leaves your device by default" and "no data is shared with Google for users who do not enable Cloud Backup." This is not fully accurate: `signInAnonymously(auth)` fires eagerly on every PWA session for all users (`firebase.ts` line 22), meaning Firebase Auth receives a network request and creates/maintains an anonymous user record regardless of Cloud Backup consent. The policy needs amendment to reflect this.

### Supabase (Disabled)

`src/supabase/` and `src/utils/dataSync.ts` exist but cloud sync is hardcoded to `false` — none of this code runs. Project ID `tcnoazrgklhtxxhxszwu`, table `kv_store_d0949dc0` in `src/supabase/info.ts`. Do not re-enable without reviewing privacy implications.

### Vite Config Notes

`vite.config.ts` defines path aliases for Radix UI components and Figma asset URLs. The chunk size warning threshold is set to 2000 KB due to the large Radix UI dependency footprint.
