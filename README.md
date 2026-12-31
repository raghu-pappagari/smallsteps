# Atoms PWA

A calm, mobile-first Progressive Web App (PWA) habit tracker inspired by James Clear's *Atoms*, built for iPhone Safari ("Add to Home Screen") with real Web Push notifications powered by a free-tier Cloudflare Worker.

## Features

- **Identity-first habits:** Define who you are becoming (`I am becoming...`), your full action, a 2-minute minimum version, and a cue or habit stack.
- **Press-and-hold "Atom" completion:** 700ms SVG ring fill with celebratory glow animation and a subtle Web Audio chime.
- **Two-tier logging & rest days:** Log **Full** reps (hold 700ms), **2-min wins** (1-tap, upgradeable by holding later), or **Rest** days (bridges streaks without counting as missed).
- **Schedule-aware tracking:** Set required weekdays per habit (with Daily, M-F, and M/W/F presets). Off-days stay quiet and never trigger false missed counts.
- **Monthly calendar & 16-week grid:** Full numbered monthly calendar with done/missed counts, tap-to-inspect date bar, **Never Miss Twice** indicator, and a toggleable 16-week bird's-eye grid.
- **Compact 7-day strip:** Quickly log or undo recent days from the top bar.
- **Real iOS Web Push notifications:** Per-habit toggle, time picker, repeat days (synced to schedule or custom), and custom reminder messages delivered when the app is closed.
- **Zero-cost, privacy-first storage:** Habit history stays in `localStorage` on your device with one-tap JSON Export/Import backups. Only your push subscription, timezone, and reminder schedules are sent to your own Cloudflare Worker.

## Architecture

| Layer | Tech | Hosted On | Responsibility |
| --- | --- | --- | --- |
| **Frontend** | React + Vite + Tailwind CSS + Lucide | Vercel (or Cloudflare Pages) | UI, `localStorage` history, calendar, streaks, Service Worker (`public/sw.js`), JSON backup |
| **Backend** | Cloudflare Worker (zero dependencies) | Cloudflare Workers | `/health`, `/api/sync`, `/api/test`, `*/5 * * * *` Cron Trigger, RFC 8291 Web Push encryption |
| **Storage** | Cloudflare KV (`ATOMS_KV`) | Cloudflare | Stores `devices:index` and `device:<id>` schedule records (zero `KV.list()` calls) |

## Prerequisites

- **Node.js 18+**
- A free **Cloudflare** account (for Web Push backend, Cron Trigger, and KV)
- A free **Vercel** account (or Cloudflare Pages / Netlify) to serve the frontend over HTTPS
- An **iPhone running Safari on iOS 16.4+** (Home Screen Web Push requires standalone mode)

## Project Structure

```text
atoms-pwa/
├── public/
│   ├── manifest.json          # PWA standalone manifest
│   ├── sw.js                  # Service worker (push & notificationclick)
│   ├── icon-192.png           # App icon (192x192)
│   └── icon-512.png           # App icon (512x512)
├── src/
│   ├── components/
│   │   ├── AtomButton.jsx     # 700ms press-and-hold SVG ring + audio chime
│   │   ├── HabitCard.jsx      # Card with identity, cue, 2-min/Rest pills & ring
│   │   ├── HabitModal.jsx     # Create/edit habit, schedule days & reminders
│   │   ├── HeatmapModal.jsx   # Monthly calendar + 16-week grid + Never Miss Twice
│   │   └── SettingsModal.jsx  # Web Push sync, test alert & JSON export/import
│   ├── utils/
│   │   ├── audio.js           # Subtle Web Audio API pop/chime
│   │   └── dates.js           # Schedule-aware date, streak & calendar helpers
│   ├── App.jsx                # State, 7-day strip & modal routing
│   ├── index.css              # Tailwind v4 + dark theme & animations
│   └── main.jsx               # Entry point
├── worker/
│   ├── index.js               # Cloudflare Worker (sync API + 5-min Web Push cron)
│   └── wrangler.toml.example  # Template config (copy to wrangler.toml)
├── .env.example               # Template frontend environment variables
├── index.html                 # iOS standalone meta tags
├── package.json
└── vite.config.js
```

## Setup Guide

### 1. Clone & Install

```bash
git clone [https://github.com/](https://github.com/)<your-username>/<your-repo-name>.git
cd <your-repo-name>
npm install
```

### 2. Generate VAPID Keys

Generate a public/private key pair for iOS Web Push:

```bash
npx --yes web-push generate-vapid-keys
```

Save both printed values:
- **Public Key:** goes into Cloudflare (Step 3) and the app's Settings screen (or `VITE_VAPID_PUBLIC_KEY`).
- **Private Key:** keep secret; only goes into Cloudflare (Step 3).

### 3. Deploy the Cloudflare Worker Backend

```bash
cd worker

# Copy the template config
cp wrangler.toml.example wrangler.toml

# Log into Cloudflare (opens browser once)
npx wrangler login

# Create a KV namespace and copy the printed "id"
npx wrangler kv namespace create ATOMS_KV
```

Edit `worker/wrangler.toml` (git-ignored) and update:
- `VAPID_SUBJECT` -> `"mailto:you@example.com"`
- `id` under `[[kv_namespaces]]` -> your new `ATOMS_KV` namespace ID

Upload your VAPID keys as encrypted secrets and deploy:

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler deploy
```

Note the printed URL (e.g., `https://atoms-push-worker.<your-subdomain>.workers.dev`) and test it:

```bash
curl https://atoms-push-worker.<your-subdomain>.workers.dev/health
```

It should return `{"ok":true}`. *(If you just created a brand-new `workers.dev` subdomain, Cloudflare may take a few minutes to finish provisioning the HTTPS certificate.)*

### 4. Run Locally (Optional)

From the project root:

```bash
cd ..
cp .env.example .env.local
# Edit .env.local with your Worker URL (and optional VAPID Public Key)
npm run dev
```

*(Note: iOS Web Push requires an HTTPS deployment and Home Screen installation.)*

### 5. Deploy the Frontend over HTTPS

#### Option A: Vercel (recommended)

```bash
npx vercel login
npx vercel --prod
```

In your **Vercel Dashboard -> Project -> Settings -> Environment Variables**, optionally add:
- `VITE_WORKER_URL` = `https://atoms-push-worker.<your-subdomain>.workers.dev`
- `VITE_VAPID_PUBLIC_KEY` = your VAPID Public Key (optional — you can also paste it once in-app)

Redeploy (`npx vercel --prod`) after adding environment variables so Vite bakes them into the bundle. Note your live `.vercel.app` URL (Vercel default domains end in `.vercel.app`, not `.vercel.dev`).

#### Option B: Cloudflare Pages (single account)

```bash
npm run build
npx wrangler pages deploy dist --project-name atoms-pwa
```

### 6. Install on iPhone & Enable Push Notifications

1. Open your deployed HTTPS URL (`https://...vercel.app` or `https://...pages.dev`) in **Safari** on your iPhone.
2. Tap **Share** -> **Add to Home Screen** -> **Add**.
3. Close Safari and open **Atoms** from your Home Screen icon.
4. Tap the **Settings** gear icon (top right):
   - Confirm **Cloudflare Worker URL** matches your Worker URL.
   - Paste your **VAPID Public Key** (if not set via `VITE_VAPID_PUBLIC_KEY`).
   - Tap **Enable Push Notifications** -> **Allow**.
   - Tap **Test** to confirm an immediate push alert arrives.
5. Edit or delete the two starter habits. Every future schedule change automatically syncs to Cloudflare KV.

## Everyday Usage

- **Full rep:** Press and hold the circular Atom button for 700ms until the ring completes.
- **2-minute win:** Tap `2-min win` on a card (protects streaks and Never Miss Twice). Hold the Atom button for 700ms later to upgrade it to a Full rep.
- **Rest day:** Tap `Rest` on scheduled days when traveling or recovering so your streak bridges cleanly without showing as missed.
- **Undo:** Tap a completed Atom button once, or toggle the day inside the calendar.
- **History:** Tap any habit card to open the monthly calendar, view done/missed totals, or toggle to the 16-week grid.
- **Backup:** Open **Settings -> Backup & Restore -> Export JSON** regularly. Because completion history lives only in your Home Screen app's `localStorage`, deleting the icon clears local data unless you have a backup.

## Updating After Code Changes

- **Frontend changes (`src/`, `public/`, `index.html`):** Run `npm run build && npx vercel --prod` (or push to `main` if connected to Vercel). Reopen the app from the iPhone App Switcher to load the new build.
- **Backend changes (`worker/`):** Run `cd worker && npx wrangler deploy`.

## Free-Tier Notes

- **Zero `KV.list()` operations:** Cloudflare's free Workers KV tier limits `list` calls to 1,000/day. This worker tracks registered devices in a single `devices:index` key using only `get()` calls so polling stays well under free-tier quotas.
- **5-minute cron window matching:** `worker/wrangler.toml` runs `*/5 * * * *` (288 runs/day) and checks the 5-minute window ending at each tick, so arbitrary reminder times (e.g., `07:17`) still fire without silently skipping.

## Security Note for Multi-User / Public Deployments

This project is designed for personal use. Before sharing a single deployed Worker instance widely, consider adding bearer-token authentication to `/api/sync` and `/api/test` so unauthorized requests cannot overwrite device schedules in KV.

## Troubleshooting

- **SSL handshake failure on a new `workers.dev` URL:** Wait a few minutes (occasionally longer on brand-new subdomains) for Cloudflare to issue the edge TLS certificate, and make sure your Cloudflare email is verified.
- **`Not found` when opening the Worker URL in Safari:** That is expected — the Worker is API-only. Check `/health` to verify it is live, and open your `.vercel.app` or `.pages.dev` URL in Safari instead.
- **`404 DEPLOYMENT_NOT_FOUND` on Vercel:** Confirm you are opening `.vercel.app` (not `.vercel.dev`) and check your exact production URL with `npx vercel list --environment production`.
- **No push option on iPhone:** iOS requires opening the app from the Home Screen icon (standalone mode), not a regular Safari tab.
- **Scheduled reminders stopped after deploying a Worker update:** Open **Settings** in the app and tap **Sync Schedules** once so the `devices:index` key is populated in `ATOMS_KV`.
