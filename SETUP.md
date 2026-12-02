# Coffee Shop Orders — Beginner Workshop Setup Guide

Welcome to the **Coffee Shop Orders** workshop! In this guide you will connect your frontend app to a real **Supabase** backend (PostgreSQL database, Authentication, and Storage), create your admin account, and deploy the finished app to **Cloudflare Workers**.

---

## Prerequisites

- **Node.js 18+** and **npm** installed
- A free **[Supabase](https://supabase.com)** account
- *(Optional, for deployment)* A free **[Cloudflare](https://dash.cloudflare.com)** account

---

## Step 1: Install Dependencies

In your terminal inside the project folder, run:

```bash
npm install
```

---

## Step 2: Create a Supabase Project

1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**.
2. Choose your organization, give the project a name (for example, `coffee-shop-orders`), set a strong database password, and pick a region close to you.
3. Wait 1–2 minutes for the database to finish provisioning.

---

## Step 3: Configure Environment Variables (`.env`)

1. In your Supabase Dashboard, open **Project Settings** (gear icon) → **API** (or **Data API** / **API Keys**).
2. Copy:
   - **Project URL** (`https://xxxxxxxxxxxx.supabase.co`)
   - **anon / public key** (starts with `eyJ...` or `sb_publishable_...`)
3. Open the `.env` file in the root of this project (or copy `.env.example` to `.env`) and paste your values:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

> **Security Note:** Never put your Supabase `service_role` key in `.env` or any frontend file. Variables prefixed with `VITE_` are bundled into browser code.

---

## Step 4: Run the Database Migration & Seed Data

1. In your Supabase Dashboard, open **SQL Editor** from the left sidebar and click **New query**.
2. Open the file `supabase/migrations/001_init.sql` from this repository, copy its entire contents, and paste it into the SQL Editor.
3. Click **Run**.

This single script creates:
- Tables: `admins`, `customers`, `menu_items`, `orders`, `order_items`
- Helper function: `public.is_admin()`
- Performance indexes and Row Level Security (RLS) policies on every table
- The `menu-photos` Storage bucket with public read access and admin-only upload/delete policies
- Sample menu items, customers, and sample orders

---

## Step 5: Create Your First Admin User

This app intentionally has **no public sign-up form** so only authorized shop staff can manage orders and sales.

1. In your Supabase Dashboard, go to **Authentication** → **Users**.
2. Click **Add user** → **Create new user**.
3. Enter your email and a password, keep **Auto Confirm User** checked, and click **Create user**.
4. Copy the **User UID** shown in the users table (a UUID like `a1b2c3d4-...`).
5. Go back to **SQL Editor** → **New query**, replace the placeholders below with your UID and email, and click **Run**:

```sql
INSERT INTO public.admins (user_id, email)
VALUES ('PASTE-YOUR-USER-UID-HERE', 'your-email@example.com')
ON CONFLICT (user_id) DO NOTHING;
```

---

## Step 6: Start the App Locally

Run the Vite development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser:
1. Sign in on `/login` with the email and password you created in Step 5.
2. Explore the **Dashboard** (`/`) to see today's revenue, average order value, top item, and pending orders.
3. Open **Orders** (`/orders`) to create a new order and toggle orders between `pending` and `done`.
4. Open **Menu** (`/menu`) to add/edit menu items and upload drink photos directly to the `menu-photos` Storage bucket.
5. Open **Customers** (`/customers`) to manage regulars and click any customer to see their past orders.
6. Open **Sales Report** (`/reports`) to filter by date range and print or export CSV.

---

## Step 7: Deploy to Cloudflare Workers (Static Assets)

This project includes `wrangler.jsonc` configured for static SPA hosting (`./dist` with `single-page-application` routing).

1. Build the production bundle (ensure `.env` is populated before building so Vite embeds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`):

```bash
npm run build
```

2. Deploy with Wrangler:

```bash
npx wrangler login
npx wrangler deploy
```

Wrangler will upload `./dist` and print your live `*.workers.dev` URL!

---

## Troubleshooting

- **"Supabase is not configured" screen appears:** Check that `.env` exists at the project root with non-empty `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then restart `npm run dev`.
- **"Access Denied — Admin account required" after login:** Your user exists in Supabase Auth, but their `user_id` is missing from `public.admins`. Run the `INSERT INTO public.admins` SQL snippet in Step 5.
- **Photo upload fails on `/menu`:** Confirm `001_init.sql` ran without errors and check **Storage → Buckets** in the Supabase Dashboard to confirm `menu-photos` exists and is marked **Public**.
