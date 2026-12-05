# Clearpath

A React site that helps people in the U.S. find approachable, trusted information about debt.

## Getting started

```sh
npm install
npm run dev
```

`npm run dev` starts the API on `127.0.0.1:3001` and Vite (normally at `http://127.0.0.1:5173`). Open the Vite URL printed in the terminal. Account and balance data is stored in `data/clearpath.sqlite`; this directory is not committed to Git. Set `DATABASE_PATH` to use a different persistent SQLite file.

### Install and offline use

Clearpath is installable from supported browsers on desktop and mobile. On iPhone or iPad, open it in Safari and use Share → Add to Home Screen; on Android or desktop, use the browser's install or add-to-home-screen option. A secure HTTPS origin is required for deployment; localhost also works for testing.

The production build includes a service worker that caches only the public app shell and static assets. After an online visit completes, the app shell and single-debt calculator can work offline. Sign-in, saved debts, checklist changes, payoff comparisons based on saved debts, and external resources require a connection; changes are not queued offline. API responses and personal financial data are never added to the service-worker cache. When an update is available, the app asks before reloading so users can save unfinished work. The development server does not register the service worker; use `npm run build` followed by `npm run preview` to test the app shell offline.

Run `npm test` for the payoff and account tests. Run `npm run build` to create a production build. To serve the built app and API together, set `NODE_ENV=production` and `APP_ORIGIN` to the exact public HTTPS origin (for example `https://example.com`, without a trailing slash), then run `npm start`; the server listens on `127.0.0.1:3001` (or `PORT`). Put it behind an HTTPS reverse proxy. Production cookies require HTTPS. Persist and back up the database, including SQLite's WAL files, using a SQLite-aware backup procedure, and restrict file access; balances are not encrypted at rest.

### Password recovery

Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and `APP_ORIGIN` in the server environment to enable recovery emails. `APP_ORIGIN` must be the exact public HTTPS origin without a trailing slash; local HTTP is permitted for development only. SMTP uses TLS on port 465 or requires STARTTLS on other ports, with certificate verification. Keep credentials outside the repository. If SMTP is not configured, recovery requests report that they are unavailable. Links expire after 30 minutes, can be used once, and reset all existing sessions. Configure and test a real mail provider before relying on recovery.

This is an initial self-hosted implementation, not a production-ready financial service. Before handling real user data, arrange a security and privacy review, backups and recovery, monitoring, and a privacy policy specific to the deployment. Email verification and multi-factor authentication are not implemented. Login and recovery throttling is in memory and per server process, so production deployments need a shared rate limiter and correctly configured proxy-level abuse protection.

The debt payoff calculator estimates one debt at a time using a fixed APR, monthly interest, and a fixed monthly payment. It excludes new charges and fees; actual lender calculations can differ. The entered values remain in the browser. Run `npm test` to check the payoff calculations.

Accounts can track up to 100 debts and save checklist items and one dated next action. APR and minimum-payment details are optional for existing debts, but must be added to each active debt to compare payoff strategies. The comparison uses a fixed total monthly budget, fixed minimums and APRs, monthly interest rounded to cents, and no new charges or fees. It stops after 100 years rather than claiming an indefinite plan pays off. It is an illustration, not a creditor's payoff quote or financial advice.

Clearpath provides educational information, not financial or legal advice. Resource links point to the Consumer Financial Protection Bureau.
