# Florkaris Aff — Setup, Deployment & Integration Guide

## 1. Local Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in values as needed:
   ```bash
   cp .env.example .env
   ```
   - The app runs immediately in local/preview mode with an embedded SQLite database (`data/florkaris.db`), password hashing (`scrypt`), and HTTP-only session cookies.
   - To enable **Web Push Notifications**, generate VAPID keys once:
     ```bash
     npx web-push generate-vapid-keys
     ```
     Add `VAPID_PRIVATE_KEY` and `VITE_VAPID_PUBLIC_KEY` to `.env`.
3. **Start the full-stack development server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## 2. Supabase PostgreSQL & RLS Setup

Complete SQL migration files are located in `supabase/migrations/`:
- `supabase/migrations/001_initial_schema.sql`: Creates `profiles`, `social_accounts`, `posting_records`, `products`, `favorite_products`, `tracked_products`, `notification_preferences`, and `push_subscriptions` with UUID primary keys, foreign keys, `created_at`/`updated_at` triggers, indexes, and strict Row Level Security (`auth.uid() = user_id`).
- `supabase/migrations/002_seed_sample_products.sql`: Seeds clearly labeled sample products (`is_sample = TRUE`).

To apply migrations to a Supabase project:
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```
Or run the contents of both SQL files inside the Supabase Dashboard **SQL Editor**.

Configure Supabase environment variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only — never expose in client code)

---

## 3. Vercel Deployment Instructions

1. Push your repository to GitHub/GitLab.
2. Import the project in **Vercel**.
3. Configure Build & Output Settings:
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Add Environment Variables in Vercel Project Settings:
   - `APP_URL` (your production HTTPS URL)
   - `SESSION_SECRET` (random 32+ char string)
   - `VITE_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`
   - `CRON_SECRET` (for scheduled reminder execution)
   - `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (when using Supabase in serverless deployments)
5. **Serverless Reminder Cron**:
   Configure a Vercel Cron Job (or external cron service like cron-job.org) to call:
   `POST https://<your-domain>/api/cron/reminders`
   with header `Authorization: Bearer <CRON_SECRET>` at `03:00 UTC` (10:00 WIB), `06:00 UTC` (13:00 WIB), and `12:00 UTC` (19:00 WIB).

---

## 4. PWA Installation Instructions

### Android (Chrome / Edge)
1. Open **Florkaris Aff** in Chrome.
2. Tap the **Install App** button in the top navigation bar or inside **Settings → App Installation**, or tap the browser menu (`⋮`) → **Install app** / **Add to Home screen**.
3. Launch from your home screen in standalone mode.

### iOS (Safari on iPhone / iPad)
1. Open **Florkaris Aff** in **Safari** (required by iOS for PWA installation and Web Push on iOS 16.4+).
2. Tap the **Share** icon at the bottom of Safari.
3. Scroll down and tap **Add to Home Screen**, then tap **Add**.
4. Open **Florkaris Aff** from your Home Screen to enable standalone mode and iOS Web Push notifications.

---

## 5. Features Requiring External API Keys or Paid Services

| Feature | Current Behavior (No Keys) | Required For Production Live Data / Delivery |
| :--- | :--- | :--- |
| **Web Push Notifications** | Uses built-in **In-App Reminder Fallback** banner & inbox | Free self-generated **VAPID Keys** (`VAPID_PRIVATE_KEY`, `VITE_VAPID_PUBLIC_KEY`) |
| **Scheduled Reminders (Serverless)** | Runs automatically via `setInterval` in persistent Node server (`server.ts`) | Free **Vercel Cron** or external cron calling `/api/cron/reminders` with `CRON_SECRET` |
| **Cloud Database & Multi-Region Auth** | Embedded SQLite (`better-sqlite3`) on persistent server disk | Free-tier **Supabase** project (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) |
| **Product Radar Live Catalog** | Displays clearly labeled **Sample Data** via `SampleCatalogProvider` | Official **Shopee Affiliate Open API** (`SHOPEE_AFFILIATE_APP_ID`, `SHOPEE_AFFILIATE_SECRET`) and/or **TikTok Shop Partner API** (`TIKTOK_SHOP_APP_KEY`, `TIKTOK_SHOP_APP_SECRET`) |
