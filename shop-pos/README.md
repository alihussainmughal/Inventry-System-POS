# Motor & Co. — Shop Management & POS

A single-owner Next.js App Router + TypeScript shop system, with Firebase Authentication/Firestore or a standalone local SQLite edition. Money is integer paisa, dates use Asia/Karachi, and invoice edits reconcile stock and customer ledgers in transactions.

## Standalone Windows package

The Windows 10/11 x64 portable ZIP includes Node.js, the compiled app, SQLite, Windows native dependencies, and Start/Stop/Backup/Restore commands. Extract it and open `Start Shop.cmd`; no internet, npm, Java, or Firebase setup is required. A current browser is required. Create an owner account on first launch. Records are stored under `%LOCALAPPDATA%\MotorCoShopPOS`, outside the application folder. The package is blank; migrate existing records using Settings → JSON export/import. Full operating instructions are in [the Windows readme](scripts/windows/README.txt).

To reproduce on a Linux build machine with Node 24+, Python 3, and tar:

```sh
npm ci
npm run test:local
npm run package:windows
```

The builder verifies the pinned Windows Node archive and the Windows sharp package, creates `release/MotorCo-POS-Windows-x64.zip`, and writes per-file and ZIP SHA-256 checksums. Downloading build dependencies requires internet; running the finished package does not. The optional local APIs are enabled only by `SHOP_LOCAL_MODE=true`; the browser build uses `NEXT_PUBLIC_LOCAL_MODE=true`. The supplied launcher sets the server variables and binds both app and control ports to loopback.

Local accounting uses the same service logic as Firestore. Optimistic revision checks and a single SQLite transaction commit stock, customer balances, invoices and audit records together. SQLite uses WAL with synchronous FULL. Owner passwords are salted/scrypt-hashed; session cookies are HttpOnly and expire after 12 hours. Local listeners poll revisions every two seconds. This edition is for one PC; independent databases do not synchronize.

Package verification covers the shared accounting suite against SQLite, durable reopen/backup/auth tests, a built-server HTTP workflow (`scripts/smoke-local.ts`) and browser login/POS checks. The build host is Linux, so native Windows launch remains a target-PC acceptance check.

## Local setup

Requires Node.js 22+, npm, and Java 21+ for Firebase emulators.

```sh
npm install
cp .env.example .env.local
npm run dev:emulators
```

The launcher starts Firestore/Auth emulators, seeds the local shop, and serves Next.js at http://localhost:3000. Local owner: `admin@motorco.test` / `ShopDemo123!`. Emulator UI: http://localhost:4000. This is test data, never production authentication. Emulator startup seeds only an empty shop.

## Firebase production setup

1. Create a Firebase project and register a Web app. Enable Authentication → Email/Password and create the owner's account.
2. Create a Firestore database; copy Web configuration into `.env.local` (see `.env.example`). Set `NEXT_PUBLIC_USE_EMULATORS=false`.
3. Use Application Default Credentials or set `GOOGLE_APPLICATION_CREDENTIALS` to a service account file stored outside the repository. Never put Admin SDK credentials in `NEXT_PUBLIC_*` variables.
4. Run `npm run set-admin -- owner@example.com`, then sign out/in to refresh the custom claim.
5. Deploy rules/indexes with `npx firebase deploy --only firestore --project YOUR_PROJECT_ID`.
6. Run `npm run dev`. No unauthenticated or non-admin account can read or write shop data.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run test:emulators
npm run build
```

Unit tests cover pure accounting math. Emulator tests cover real client transactions and rules, including reversals. Stop the development emulators before `test:emulators`, which starts its own isolated emulator session.

Verified on 5 November 2026: strict TypeScript and ESLint passed; 15 calculation tests and 21 emulator service/security tests passed; the optimized Next.js production build completed for all routes. Browser checks covered admin login, SKU checkout and receipt, report-to-invoice editing, command-palette expense editing, maintenance preview, and desktop/phone layouts. Additional browser checks covered backdated POS checkout, editable pricing and combined discounts, independent catalog/cart scrolling, saved item returns, unpaid customer bills, payment discount preview, purchase rows and day-wise invoice filtering. The seed reconciliation below passed independently during initial setup. `npm audit --omit=dev` reported zero production dependency vulnerabilities at verification time.

## Deployment

Import `shop-pos/` into Vercel as the project root, select Next.js, and configure the production `NEXT_PUBLIC_FIREBASE_*` variables with `NEXT_PUBLIC_USE_EMULATORS=false`. Deploy Firestore rules/indexes separately, and add the deployed domain to Firebase Auth's authorized domains. Do not upload `.env.local`, credentials, emulator data or debug logs.

Firebase App Hosting is an alternative for this full Next.js application. Plain static Firebase Hosting cannot serve the dynamic customer route without a compatible Next.js framework adapter. No production cloud resources or credentials are provisioned by this repository.

See DECISIONS.md for accounting and operational choices.

## Opening this workspace directly

If your desktop shell does not have Node on PATH, this checkout also includes `./scripts/dev-local.sh`. It uses the bundled Codex Node runtime when available and starts the same local emulator workflow. Dependencies are already installed in this workspace; on another machine use `npm ci` first. Test data in the emulators resets when the emulator process restarts; use JSON export/import if you want to retain a local test session. Production data stays in your configured Firestore project.

## Daily workflows

- **POS:** choose the sale date, click anywhere on a product card or scan/type a SKU and press Enter; F2 focuses search, F9 completes checkout. The product list and sale panel scroll separately on desktop. Change the sale price and line discount directly in the cart; use Bill discount for an additional rupee or percentage discount. Car number, mileage (km) and sale note are optional and print on the receipt. Find a customer by typing a name or phone number and clicking a result or pressing Enter. Choose a registered customer for unpaid amounts. Hold/resume carts are browser-local and scoped to the signed-in owner. The top-corner New sale action starts a fresh cart and holds any unfinished sale; New sale above a completed receipt clears its fields for the next customer. Cash tender above the total is change, not revenue or customer credit. Choose 58mm, 80mm or A4 before printing; match the printer paper setting in the browser dialog.
- **Edit anywhere:** pencil buttons open the same entity editor. Past/paid invoices can change customer, date, quantities, price, cost snapshot, discounts or payment mode. Linked ledger rows open the invoice editor. The History tab shows audit snapshots. An editor opened before a conflicting change refuses to overwrite that newer record; reopen it to continue.
- **Customers:** positive balance means the customer owes the shop. Statements include a correct brought-forward balance when filtered. Print can be saved as PDF. The Bills & balances tab shows remaining debt per bill. Later payments settle opening/adjustment debt first, then the oldest unpaid bills. In Receive payment, enter actual cash received; enable “Settle difference as discount” and enter the amount settled to write off the difference. Leave this off for an ordinary partial payment.
- **Returns:** open an invoice → Item returns → Add return. Choose the date and returned quantities, then enter a refund or leave the value against the customer balance. Walk-in returns require a full refund. Save changes restores stock and updates balances and reports; editing/removing the return reverses those effects.
- **Purchases:** search by product name or SKU, then click a result or press Enter to add it. Repeating a product increases its quantity. Product description, quantity, cost and total share one row; Add free-text item handles unlisted items.
- **Date filters:** invoice, purchase and expense lists support Day, Month, Date range and All dates. Dashboard uses a selected day, reports offer daily/monthly views, and customer bill history supports a date range. Returns and payment discounts appear on their own transaction dates.
- **Inventory:** click price or stock cells for inline corrections. Exported CSV headers form the import template. Prices in CSV are rupees. Imports add new products; they do not overwrite existing ones. Product deletion hides it while preserving sale history; Include hidden → Active restores it.
- **Reports:** every financial card opens source records. Cash/Raast collection drill-downs show actual receipts less refunds (excluding returned change and settlement discounts), and profit drill-downs show invoice gross profit and operating expenses separately. Purchases are reported separately from operating expenses.
- **Command palette:** Ctrl/Cmd+K searches products, customers and loaded financial records. Invoice-number prefix search covers every date. Use Load older records to extend expense, purchase and payment history.
- **Maintenance:** preview a stock/balance/total repair, inspect the diff, then apply. If any activity occurred after the preview, create a fresh preview. Repairs are idempotent.
- **Backup:** JSON export contains all records. Restore validates references, invoice and purchase totals, canonical ledger entries, stock sums and customer balances. It replaces business data exactly while retaining current audit evidence and importing historical audit evidence with original attribution inside its snapshot. A restore is one transaction; requests beyond the conservative 6 MiB payload guard need a managed migration, and fail without partial changes.

## Accounting reference for the sample shop

The original 36 seeded invoices have **Rs. 161,670 revenue**, **Rs. 117,115 COGS**, and **Rs. 44,555 gross profit**. Operating expenses are rent Rs. 28,000 + utilities Rs. 6,400 + transport Rs. 1,800 + supplies Rs. 950 = **Rs. 37,150**. Net profit is therefore **Rs. 7,405**. Run `npm run verify:seed` with the development emulators running to independently verify these stored values. Added demo sales are excluded from this check; editing the original seed records intentionally changes the result.

## Implementation notes

All accounting writes go through `lib/services/` and share one Firestore transaction with their audit evidence. Reads use realtime snapshots; date-range queries bound financial screens, tables incrementally reveal rows, and historical command search has an explicit load-more control. Pure calculations live in `lib/calc/`. UI copy is centralized in `lib/i18n.ts` (including 400+ labels and descriptions); data entered by the shop owner is left unchanged. `DECISIONS.md` records tradeoffs and operating limits.

Deploy and test against your own Firebase project before using this for live trading. Emulator tests cannot verify your cloud project's IAM, deployed indexes, hosting environment or authorized domains. No live project credentials or production deployment are included.
