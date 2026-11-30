# Plate: Nutrition, Calorie & Food Expense Tracker

A personal web app for logging food in grams, tracking calories and macros, recording grocery spending in euros, and following weight goals. It works on phones and computers, and your data syncs through your account.

**Stack:** React + TypeScript + Vite, Tailwind CSS, Supabase (Postgres + Auth), Recharts, Lucide icons, Netlify.

Made by **Shashi Awari**.

---

## Features

| Area | What it does |
|---|---|
| **Auth** | Email/password sign-up and sign-in, forgot/reset password, persistent sessions, sign-out |
| **Dashboard** | Today's calories eaten and remaining, protein/carbs/fat, food spending (today/week/month), current and target weight, goal progress, streak, last-7-days chart, and a message based on your actual numbers |
| **Food Tracker** | Searchable food picker, suggested servings, breakfast/lunch/dinner/snacks, any date, edit/delete, frequent foods (one tap prefills the food and your last quantity), copy meals from another day, daily totals |
| **Food Database** | 176 predefined foods across 14 categories with raw and cooked values listed separately. Add, edit and delete your own custom foods |
| **Expenses** | Grocery purchases (item, g/kg, price, date, store, notes), with €/kg, €/100 g, weekly/monthly totals, budget bars, and spending by category. **Estimated cost of food eaten** is shown separately so nothing is counted twice |
| **Goals** | Enter sex, age, height (cm or feet/inches), activity level, current and target weight, and pace: daily calories and protein/carbs/fat are **calculated automatically** and recalculated when you log a new weight (or set them manually). Also weekly/monthly budget, weight log with chart, progress %, estimated date to reach your target, weekly consistency, streaks, milestones, and gentle warnings for very low calories or a too-fast pace |
| **History** | Daily/weekly/monthly views of calories, protein, weight, grocery spend and food cost; most-eaten foods; averages; date filter; CSV export |
| **Settings** | Light/dark/system theme (saved to your account), display name, change password, sign out |

### How the numbers are calculated

- **Nutrition:** `value = per-100 g value × grams / 100`. Example: 200 g of cooked chicken breast (165 kcal, 31 g protein per 100 g) gives 330 kcal and 62 g protein.
- **Price per kg:** `price ÷ (grams / 1000)`. **Cost per 100 g:** `price ÷ grams × 100`.
- **Portion cost:** when you log a food, the app looks up your latest grocery purchase linked to that food (or the custom food's own price) and stores `€/kg × grams / 1000` with the entry.
- **No double-counting:** grocery purchases are money actually spent. Portion costs are estimates of what you ate. They're shown in separate cards and never added together.
- **History stays fixed:** every log entry stores a snapshot of the food's per-100 g values and €/kg. Editing or deleting a food later never changes past days.
- **Automatic daily targets:** resting burn (BMR) uses the Mifflin-St Jeor equation (`10 × kg + 6.25 × cm − 5 × age + 5` for men, `− 161` for women), multiplied by an activity factor (1.2–1.9) for maintenance calories. Losing or gaining subtracts or adds `pace × 7700 / 7` kcal a day. Safety limits: weight loss is capped at about 1% of body weight per week, calories never go below resting burn (and at least 1,500 kcal for men / 1,200 for women), and gain is capped at 0.5 kg per week. Protein is 2 g per kg of goal weight when losing (1.8 g/kg gaining, 1.6 maintaining), fat is 25% of calories, and carbs are the rest.
- **Server-side checks:** a database trigger recalculates entry totals from quantity × per-100 g values, so stored totals are always consistent.

### About the food values

Most values come from **USDA FoodData Central (SR Legacy)**. A few come from UK CoFID (chapati). German staples such as Magerquark, Skyr and Leberkäse use **typical EU label values**. A small set of Indian cooked dishes (dal, chicken curry, rajma, chana masala, aloo gobi) are **typical home-recipe estimates**, because these vary a lot with oil and recipe. Each food shows its source in the Food Database. For packaged foods, check the label and add a custom food if your brand differs.

The data lives in `scripts/foods-data.mjs`. `npm run seed` checks every item (macros ≤ 100 g, calories consistent with 4/4/9 kcal per gram of protein/carbs/fat, no duplicates) and regenerates `supabase/seed.sql`.

---

## Folder structure

```
food-tracker/
├─ index.html
├─ netlify.toml               # build + SPA redirect + security headers
├─ .env.example               # copy to .env.local
├─ supabase/
│  ├─ schema.sql              # tables, triggers, view, RLS policies
│  └─ seed.sql                # 176 predefined foods (generated)
├─ scripts/
│  ├─ foods-data.mjs          # source of truth for predefined foods
│  └─ generate-seed.mjs       # validates data, writes seed.sql
└─ src/
   ├─ main.tsx, App.tsx       # routing, auth guards
   ├─ context/                # AuthContext, ThemeContext
   ├─ lib/
   │  ├─ supabase.ts          # client (public anon key only)
   │  ├─ api.ts               # all database calls
   │  ├─ calc.ts              # nutrition + money math
   │  ├─ stats.ts             # streaks, progress, milestones, messages
   │  ├─ series.ts            # history bucketing
   │  ├─ dates.ts, validation.ts, csv.ts, types.ts, useLoad.ts
   │  └─ calc.test.ts         # unit tests (vitest)
   ├─ components/             # Layout, ui, FoodPicker, FoodForm, Charts
   └─ pages/                  # Dashboard, Tracker, Expenses, FoodDatabase, Goals, History, Settings, auth/*
```

---

## 1. Set up Supabase (free tier)

1. Create a project at [supabase.com](https://supabase.com) (the free plan is enough).
2. Open **SQL Editor → New query**, paste the whole of `supabase/schema.sql`, and click **Run**.
3. Open another query, paste `supabase/seed.sql`, and click **Run**. You should now have 176 rows in `public.foods`.
   - **Updating an existing project?** Also run the files in `supabase/migrations/` (for example `002_auto_targets.sql`). They're safe to run more than once.
4. Open **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:5173` for now. Change it to your Netlify URL after deploying.
   - **Redirect URLs:** add `http://localhost:5173/**` and, later, `https://YOUR-SITE.netlify.app/**`.
5. In **Authentication → Providers → Email**, keep Email enabled. "Confirm email" is on by default, which means new users must click the link in their inbox before signing in.
6. Open **Project Settings → API** and copy the **Project URL** and the **anon public** key.

> **Never** use the `service_role` key in this app or in Netlify. The browser only needs the anon key. Row Level Security makes sure each user can only read and write their own rows.

> The free plan's built-in email sender is rate-limited (only a few emails per hour). For regular use, add your own SMTP under **Authentication → Emails → SMTP Settings**.

## 2. Run locally

Requires Node.js 18+ (20 LTS recommended).

```powershell
cd food-tracker
npm install
copy .env.example .env.local
```

Edit `.env.local`:

```
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

```powershell
npm run dev
```

Open http://localhost:5173, create an account, confirm the email, and sign in.

Other scripts:

```powershell
npm test          # unit tests for calculations, dates, streaks, CSV
npm run build     # type-check + production build into dist/
npm run seed      # validate food data and regenerate supabase/seed.sql
```

## 3. Deploy to Netlify

1. Push the `food-tracker` folder to a GitHub repository. `.env.local` is git-ignored, so keep it that way.
2. In Netlify: **Add new site → Import an existing project**, then pick the repo.
   - If `food-tracker` is a subfolder of the repo, set **Base directory** to `food-tracker`.
   - Build command `npm run build` and publish directory `dist` are already set in `netlify.toml`.
3. **Site configuration → Environment variables:** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then trigger a redeploy.
4. Back in Supabase **Authentication → URL Configuration**, set **Site URL** to `https://YOUR-SITE.netlify.app` and add `https://YOUR-SITE.netlify.app/**` to Redirect URLs. Confirmation and password-reset links will then open your live site.
5. Open the site on your phone and use "Add to Home Screen" for an app-like icon.

`netlify.toml` includes the SPA redirect (`/* → /index.html`), so links like `/tracker` work when you refresh the page.

---

## Database overview

| Table | Purpose |
|---|---|
| `profiles` | display name |
| `user_preferences` | theme |
| `user_goals` | weight, calorie, macro and budget goals (one row per user) |
| `foods` | predefined foods (`user_id` null) and custom foods (`user_id` = owner) |
| `food_entries` | consumption log with nutrition and €/kg snapshots |
| `grocery_purchases` | actual money spent |
| `weight_logs` | one reading per user per day |
| `daily_totals` (view) | per-day sums, runs with the caller's permissions |

**Security (RLS):** every table has RLS enabled. Signed-in users can read predefined foods plus their own custom foods, and only read/write their own entries, purchases, weights, goals and preferences. Users cannot edit predefined foods or log entries against someone else's custom food. Signed-out visitors have no access. A trigger creates the profile, goals and preferences rows on sign-up.

**Validation:** the database rejects negative prices, zero or oversized quantities, macros above 100 g per 100 g, impossible weights, and invalid dates. The UI validates the same rules first and accepts German decimal commas (`1,5`).

---

## Testing that was done

- `npm run build` (TypeScript strict + Vite) passes.
- `npm test`: 21 unit tests covering the spec example (200 g × 165 kcal/31 g → 330 kcal/62 g), rounding, €/kg, €/100 g, portion cost, Monday-start weeks, DST/month edges, streaks, goal progress, milestones, the safety message for very low intake, CSV escaping, and weekly averaging.
- `schema.sql` and `seed.sql` were executed twice (to confirm they're idempotent) against a local PostgreSQL engine with Supabase-style `auth.uid()` and roles, followed by 20 checks: the trigger's math, cross-user read/update/delete/insert blocked, custom-food privacy, predefined foods read-only, snapshots surviving food deletion, constraint rejections, view isolation, and no anonymous access.

Not yet tested end-to-end: real email delivery and confirmation links, which need your Supabase project.
