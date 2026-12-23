# Dealer Transaction Tracker

A lightweight, responsive web app for tracking customer debit and credit transactions with Supabase persistence and reporting.

## Features
- Dashboard summary cards
- Customer management
- Transaction management
- Reports
- Responsive UI
- Dark mode
- Stores customers and transactions in Supabase
- Saves customer and transaction changes to Supabase and refreshes from the database before generating or exporting reports
- Customer and transaction records are stored only in Supabase, not in local JSON files or browser storage
- PDF reports use the browser print dialog, so exporting does not require third-party scripts

## Supabase setup
1. Apply `supabase/migrations/001_create_tracker_tables.sql`, `supabase/migrations/002_auth_and_user_data.sql`, and `supabase/migrations/003_use_uuid_record_ids.sql` in order in the Supabase SQL editor. Migration 003 preserves existing customer and transaction rows while converting record IDs and their relationship to UUIDs.
2. In Supabase Auth settings, enable Email provider sign-up and set the Site URL and redirect allow-list to `https://vetrivel984.github.io/DealerTransactionTracker/`. Email confirmation may remain enabled.
3. Set your Supabase project URL and **publishable/anon key** in `js/supabase-config.js`. These values are public in a static site; never use a service-role key there. Row-level security in migration 002 protects each account's data.
4. Enable GitHub Pages for the `main` branch and `/` directory. The app connects directly to Supabase; GitHub Pages cannot run `server.js`.
5. Open the published app, create an account, confirm the email if prompted, and sign in.

Only the Supabase authentication session and UI theme preference are kept in browser storage; customer and transaction records are read from and saved to Supabase.

If sign-in works but saving reports `PGRST202`, migrations 002 and 003 (which add the atomic save function and UUID record IDs) may not have been applied, or the Supabase schema cache has not reloaded yet.

Migration 002 replaces existing policies on `customers` and `transactions` with per-user policies. Existing rows have no owner and remain inaccessible until assigned. To retain existing Supabase rows, use the SQL editor after creating an account and replace the UUID below with that account's ID from **Authentication → Users**:
```sql
update public.customers set user_id = 'YOUR_AUTH_USER_UUID' where user_id is null;
update public.transactions set user_id = 'YOUR_AUTH_USER_UUID' where user_id is null;
```

## Run locally
1. Start the local server:
   ```bash
   node server.js
   ```
2. Visit http://localhost:3000

The local server serves static files only. Set the same public Supabase configuration before using the app.

## Project structure
- index.html
- css/style.css
- js/app.js
- js/customer.js
- js/transaction.js
- js/report.js
- js/storage.js
- js/export.js
- server.js
