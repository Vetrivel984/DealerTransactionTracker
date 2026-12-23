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

## Supabase setup
1. Create a database migration from `supabase/migrations/001_create_tracker_tables.sql`.
2. Set `SUPABASE_URL` and a server-side key:
   ```bash
   export SUPABASE_URL=https://annmkzwryslnbzeybcqs.supabase.co
   export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   ```
   Do not expose the service-role key in browser code.

## Run locally
1. Start the local server:
   ```bash
   node server.js
   ```
2. Visit http://localhost:3000

Keep the server running while using the app so saves update Supabase.
If the app reports a Supabase request failure, check that `.env` contains the correct project URL and a valid server-side key, and that the database migration has been applied. The server returns Supabase and configuration errors in its response.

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
