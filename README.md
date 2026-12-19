# Dealer Transaction Tracker

A lightweight, responsive web app for tracking customer debit and credit transactions with JSON file persistence and reporting.

## Features
- Dashboard summary cards
- Customer management
- Transaction management
- Reports
- Responsive UI
- Dark mode
- Automatic JSON persistence in `data/dealer-data.json` (with localStorage backup)

## Run locally
1. Start the local server:
   ```bash
   node server.js
   ```
2. Visit http://localhost:3000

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
