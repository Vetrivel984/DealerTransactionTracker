# Dealer Transaction Tracker

A lightweight, responsive web app for tracking customer debit and credit transactions with local storage, reporting, and optional Git commit support.

## Features
- Dashboard summary cards
- Customer management
- Transaction management
- Reports
- Responsive UI
- Dark mode
- LocalStorage fallback
- JSON persistence in `data/dealer-data.json`
- Save & commit data via backend endpoint

## Run locally
1. Start the local server:
   ```bash
   node server.js
   ```
2. Visit http://localhost:3000

## Backend Git endpoint
The Save & Commit button calls `/api/git/commit` and commits changes to the local Git repository.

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
