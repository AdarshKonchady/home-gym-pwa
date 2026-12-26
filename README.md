# Home Gym

An offline-first PWA that plans muscle-growth workouts around the equipment in my home gym, tells me what to lift and how heavy, times every set and rest, and shows an animated demo of each move.

## Equipment it plans for

- PowerBlock Elite EXP (Stage 1: 5–50 lb per hand; Stage 2/3 selectable)
- Adjustable bench with leg attachment, squat stands
- Standard straight bar and EZ curl bar, plates (4 × 2.5 kg, 2 × 5 kg by default)
- Power tower (pull-up bar, dip bars, knee-raise station, push-up handles)

All of it is editable on the **Gear** tab.

### Gyms away from home

Add an apartment, hotel or work gym on the **Gear** tab (dumbbell rack, bench, pull-up station, treadmill), then switch with **Training at** on the Today screen. Moves and weights change to what that gym has; the home setup and all progress stay as they are. An "Apartment gym" (5–50 lb dumbbells, flat bench, treadmill) is included.

## What it does

- **Learn the moves**: every exercise has a moving demo, a one-line plain explanation, steps, the usual mistake and an easier version. Tap any exercise on Today, or open it from the Program tab.
- **Arms + legs days**: three ~30-minute sessions (A, B, C) with biceps, triceps and legs every time. They sit beside the four-day split and don't move its rotation on.

- **Legs levels**: Easy (body weight, nothing to hold), Medium (light dumbbells) and Hard (the full program). The app suggests moving up after two strong legs workouts in a row, or down after one that was too much. The weaker leg can go first.
- **4-day upper/lower split** for hypertrophy (Upper A, Lower A, Upper B, Lower B), rotating automatically.
- **Session length from 20 to 120 min.** The planner refits the day: main lifts keep ≥ 3 sets and ≥ 2:00 rest; isolation sets are trimmed first, then opposing lifts become supersets, then work moves to the next day of the same type. Long sessions add a useful extra, then longer rest, and report spare time instead of adding junk volume.
- **Progressive overload engine** (double progression): reps climb inside the range; when every set hits the top with ≥ 1 rep in reserve, load goes up one real step (PowerBlock +2.5 lb, bars +5 kg after two top sessions in a row). Two stalled sessions drop the load ~10%. At the equipment cap the rep ceiling stretches instead.
- **Guided session player**: animated demo, tempo-paced set timer (3-1-1), rest countdown with beeps and vibration, screen kept awake, reps + reps-in-reserve logging, in-session swaps.
- **Training cycle**: 6-week blocks. Weeks 3–5 add sets to lifts that are still progressing; week 6 is a deload (half the sets, weights held). A manual "deload this week" switch is on the Program tab.
- **Weight finder**: for a lift's first two sessions, the weight adjusts between sets from your reps and reps in reserve.
- **Guided warm-ups**: ramp sets (50% × 8, 75% × 4) before the first main lift, one set before the second.
- **Voice cues**: set intros, spoken rep counts, "last rep", and a rest countdown (Gear tab to turn off).
- **Editable program**: reorder, swap, add or remove exercises, change sets, reps and rest per day, or create custom exercises. Reset any day to the default.
- **Triceps care** (Gear tab): a ~20-minute routine 3× a week (isometric holds, slow kickbacks, close-grip push-ups, overhead extensions, forearm rotation) and a 4-minute pre-foosball warm-up. A pain check after each care session decides the weights (0–3 progress, 4–5 hold, 6+ one step lighter). While it is on, dips are swapped for close-grip push-ups and triceps sets stop 2+ reps short of failure.
- **Progress**: estimated-max trend per lift, hard sets per muscle this week vs. target, best sets, history.
- **Offline and private**: everything is stored on the device (IndexedDB), with persistent storage requested so the browser does not clear it. Back up to Google Drive, Files or iCloud from the share sheet; the Today screen reminds you weekly once you have a few workouts.

## Private health dashboard

The same app can also track food, vitamins, labs and reports, with the workout app as one section (Today, Food, Workout, Medical, Reports). It turns on when three settings exist in Vercel; until then only the workout app shows, and `/hub` opens the dashboard with sample data.

| Vercel environment variable | What it is |
|---|---|
| `APP_PASSWORD` | The sign-in password, 12 characters or more |
| `DATA_REPO` | The private repo for the data, as `owner/name` |
| `GITHUB_DATA_TOKEN` | A fine-grained GitHub token for **that repo only**, with Contents: read and write |

Redeploy after changing any of them. Changing the password signs every device out.

- **Sign-in** is checked on the server (`server/auth.ts`): a signed, http-only cookie for 30 days, and at most 5 guesses per address (20 in all) every 15 minutes. Every data request needs the cookie. Signing out, removing a passkey or "Sign out all other devices" cancels sessions on the server.
- **Passkeys** (`server/passkeys.ts`, under Targets) work only at health.adarshkonchady.com. Any number up to 20, several per phone. Adding or removing one needs a sign-in from the last 10 minutes. Only public keys are stored, in `security/passkeys.json` of the data repo. The password stays as a backup.
- **Data** is JSON in the private repo (`server/store.ts`): `profile.json`, `foods.json`, `medical.json`, `reports.json`, `days/YYYY-MM.json`, `gym.json`. **Never commit personal data to this public repo.**
- **Offline:** changes show at once, wait on the device and are saved when the connection is back. Workouts sync between devices; finished workouts from both are kept.
- **Run it all on a computer:** `npm run build && APP_PASSWORD='a long password' npm run dev:full`

## Stack

Vite + React + TypeScript · vite-plugin-pwa (Workbox) · Dexie (IndexedDB) · Vitest. Exercise demos are an animated SVG figure driven by per-exercise keyframes (`src/demo`).

```
src/domain   pure logic: exercises, program, equipment loads, overload engine, session-length fitting (+ tests)
src/demo     animated exercise figure
src/ui       screens
src/health   the health dashboard: data model (shared with the server), saving, sync, screens
server, api  sign-in and data functions (Vercel)
src/session.ts  session steps, saving, next targets
```

## Develop

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # domain tests
npm run build      # production build in dist/
```

## Deploy to Vercel

1. In Vercel, **Add New → Project → Import Git Repository** and pick `home-gym-pwa` (give the Vercel GitHub app access to the repo if it isn't listed).
2. Vercel detects Vite from `vercel.json`; keep the defaults and click **Deploy**.
3. Every push to `main` redeploys; pull requests get preview URLs.

## Install on a phone

Open the deployed URL, then **Share → Add to Home Screen** (iPhone, Safari) or **Install app** (Android, Chrome). Open it from the home screen once while online; after that it works offline.

## Navigation

Every screen has its own URL, so the phone's back/forward buttons and swipe-back work everywhere:

| Screen | Route |
|---|---|
| Today / Program / Progress / Gear tabs | `/`, `/program`, `/progress`, `/gear` |
| Session length picker | `/today/time` |
| All moves (and a focused move) | `/today/moves`, `?focus=N` |
| Day editor, add, change, new custom exercise | `/program/:day/edit`, `/add`, `/pick/:i`, `/new-exercise?for=` |
| Learn the moves, one move | `/moves`, `/moves/:id` |
| Edit or add a gym | `/gear/place/:id`, `/gear/place/new` |
| Workout, its moves overview, end sheet, summary | `/workout`, `/workout/moves`, `?sheet=end`, `/workout/done` |

Back from a workout leaves it running (a "Workout in progress" bar sits above the tabs). Finishing or discarding pops all workout screens off history, so back never reopens a finished workout. Scroll position, expanded program days and unsaved editor drafts survive back/forward. `vercel.json` rewrites unknown paths to `index.html` so deep links load.

## Colours

Every colour is a variable at the top of `src/styles.css`, light value first, dark second. Blue is the main colour, orange is calories and warnings, plum is protein, supersets and care. Don't write colours in components. The app follows the phone's light or dark setting unless one is picked under Targets or Gear (`src/lib/theme.ts`).

## Layout

Phones get tabs at the bottom. From 960px wide there is a sidebar (`src/ui/SideNav.tsx`) and pages use columns: wrap parts in `.cols` / `.col`, which do nothing on phones. A new main page needs a row in both.
