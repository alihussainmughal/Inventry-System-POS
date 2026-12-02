# Auto Zone — Inventory System POS

An admin-only shop management and point-of-sale application for sales, stock, purchases, customer credit, payments, returns, expenses, and reports. The application source is in **[`shop-pos/`](shop-pos/)**.

**[Published Windows releases](https://github.com/alihussainmughal/Inventry-System-POS/releases)** · **[Releases and checksums](https://github.com/alihussainmughal/Inventry-System-POS/releases)** · **[Windows operating guide](shop-pos/scripts/windows/README.txt)**

The Windows package includes its runtime and local SQLite database engine. Extract it and start the shop; no Node.js installation, npm, Java, Firebase project, or internet connection is required to operate it. Use an installed browser such as Edge, Chrome, or Firefox.

## Contents

- [Features](#features)
- [Choose how to run it](#choose-how-to-run-it)
- [Windows setup: ready-to-run package](#windows-setup-ready-to-run-package)
- [Backups, restore, and moving data](#backups-restore-and-moving-data)
- [Everyday shop workflows](#everyday-shop-workflows)
- [Developer setup](#developer-setup)
- [Build the Windows package](#build-the-windows-package)
- [Firebase production setup](#firebase-production-setup)
- [Tests and verification](#tests-and-verification)
- [Troubleshooting](#troubleshooting)
- [Project structure and technical notes](#project-structure-and-technical-notes)

## Features

- Compact POS: search by product name/SKU or scan a barcode to add items. The product catalog stays hidden until you search; total and Complete sale remain visible while the cart scrolls.
- Held carts beside Hold, sale date/customer on one row, and compact page headers.
- Sale date, customer search, optional car number, mileage, and sale notes.
- Editable sale prices, line discounts, and bill discounts in rupees or percent.
- Cash, Raast/online, and customer credit payments; receipts for 58 mm, 80 mm, and A4 paper.
- Inventory quantities, purchase/sale prices, low-stock indicators, category-wise stock cost/sale values, and CSV import/export.
- Duplicate SKU or same product name/category is blocked on creation and CSV import. Delete removes an item from active inventory/POS while keeping invoices and stock history; use Show deleted items and enable Active to restore it.
- Purchases with product search, compact item rows, supplier details, and stock/cost updates.
- Customer statements, outstanding balances, unpaid bills, received payments, and settlement discounts.
- Item returns that reconcile stock, refunds, customer balances, and dated reports.
- Expenses, profit reports, daily/monthly/date-range filters, and source-record drill-downs.
- Past-record editing with transaction-based corrections, activity history, maintenance previews, and JSON backup/restore.
- PKR display, integer-paisa accounting, and Asia/Karachi business dates.

## Choose how to run it

| Edition                  | Best for                                             | Storage                               | Requirements                                        |
| ------------------------ | ---------------------------------------------------- | ------------------------------------- | --------------------------------------------------- |
| Windows standalone       | One shop on one Windows PC, including offline use    | SQLite on that PC                     | Windows 10/11 x64 and a browser; runtime is bundled |
| Local SQLite from source | Development of the standalone edition                | SQLite in your selected data folder   | Node.js 24+ and npm                                 |
| Firebase emulators       | Seeded demonstrations and development/testing        | Temporary local emulator data         | Node.js 24+, npm, Java 21+                          |
| Firebase production      | A hosted application backed by your Firebase project | Firestore and Firebase Authentication | Firebase project, configured hosting, and internet  |

The standalone edition binds to `127.0.0.1`. Separate PCs have separate databases and do not synchronize. The emulator edition is for testing; its startup script does not persist records across emulator restarts.

## Windows setup: ready-to-run package

### 1. Download and extract

1. Open the repository's [Releases page](https://github.com/alihussainmughal/Inventry-System-POS/releases).
2. Use **`AutoZone-POS-Windows-x64.zip`** from a supplied build or release assets (older releases use `MotorCo-POS-Windows-x64.zip`). GitHub's automatically generated **Source code** ZIP does not contain the ready-to-run app or bundled runtime.
3. Right-click the downloaded ZIP and select **Extract All**.
4. Keep the extracted folder in a permanent location, for example `C:\ShopPOS`. Do not run the commands from inside the ZIP.

Supported target: **Windows 10 or Windows 11, Intel/AMD 64-bit**. Windows 7, 32-bit Windows, and ARM64 are not supported targets for this package. The package is unsigned.

Optional checksum verification in PowerShell:

```powershell
Get-FileHash "$env:USERPROFILE\Downloads\AutoZone-POS-Windows-x64.zip" -Algorithm SHA256
```

Compare the result with the accompanying `AutoZone-POS-Windows-x64.zip.sha256` release asset.

### 2. Start and create the owner account

1. Open the extracted folder and double-click **`Start Shop.cmd`**.
2. The launcher starts the local server and opens your default browser.
3. If the browser does not open, visit **http://127.0.0.1:3178**.
4. On first launch, enter your owner email and a password of at least 10 characters, confirm the password, and create the account.
5. Open **Settings** and enter your shop name, address, phone, invoice prefix, receipt footer, and stock preferences.
6. Add products/customers or import an existing JSON backup as described below.

The release starts with a clean shop. It contains no existing customer records, sales, demo login, or owner password. Keep your owner credentials safe: this offline edition has no email password-reset service.

### 3. Daily start and stop

| File                   | What it does                                                              |
| ---------------------- | ------------------------------------------------------------------------- |
| `Start Shop.cmd`       | Starts the server and opens the shop; reopens an already running instance |
| `Stop Shop.cmd`        | Stops the app and keeps committed records                                 |
| `Backup Shop.cmd`      | Makes a complete `.sqlite` backup, including the owner account            |
| `Restore Backup.cmd`   | Validates a backup and restores it after you type `RESTORE`               |
| `Open Data Folder.cmd` | Opens the normal Windows data location                                    |
| `READ ME FIRST.txt`    | Instructions available without internet                                   |

Closing the browser leaves the local server running. Use **Stop Shop** when finished. After restarting Windows, open **Start Shop** again. You may create a Desktop shortcut to `Start Shop.cmd`. Run the app under your usual Windows account; it does not require administrator rights.

### 4. Where records are saved

The database is stored **outside the application folder**, under the current Windows user's profile:

```text
%LOCALAPPDATA%\MotorCoShopPOS\
├── data\shop.sqlite
├── backups\
└── logs\shop.log
```

Auto Zone retains this legacy data-folder name so upgrades from Motor & Co. keep existing records and owner accounts.

Paste `%LOCALAPPDATA%\MotorCoShopPOS` into File Explorer's address bar to open it. Continue using the same Windows user account; another account has a separate data folder.

Every completed transaction is saved immediately. SQLite may also create `shop.sqlite-wal` and `shop.sqlite-shm`; do not delete these while the application is running. Keep the live database on a local disk, rather than in a network share or sync folder.

### 5. Install an update

1. Open **Backup Shop** and copy the backup to another disk or USB drive.
2. Run **Stop Shop**.
3. Extract the new release into a new application folder.
4. Run its **Start Shop.cmd** under the same Windows account.
5. Check inventory, invoices, and customer balances before continuing work.

The new application uses the existing `%LOCALAPPDATA%\MotorCoShopPOS` data. Keep the old app and backup until the update is verified. Follow any version-specific migration instructions in future release notes.

## Backups, restore, and moving data

### Complete standalone-PC backup

1. Run **Backup Shop.cmd**. The app may remain running while the backup is created.
2. Find the printed `.sqlite` file in the `backups` folder.
3. Copy it to a USB drive or another disk. A backup on the same disk does not protect against disk failure.

The launcher also keeps the latest **31 automatic backups**, made at startup when a database exists, daily while running, and at normal shutdown. Manual backups remain until you delete them. Database backups contain the owner account and shop records; keep them private.

### Restore a `.sqlite` backup

1. Open **Restore Backup.cmd**.
2. Paste the full path to the backup file and press Enter.
3. Review the prompt and type **`RESTORE`** to replace the current shop.
4. The launcher stops the app and backs up the current database before replacing it.
5. Run **Start Shop.cmd** and sign in with the owner credentials from that backup. Existing sessions are cleared.
6. Check stock, recent invoices, and customer balances.

Restoring an older backup replaces records made after that backup. Keep the backup of the current shop in case you need to recover those records.

### Move from Firebase/emulators to Windows

1. In the existing shop, open **Settings → Backup & restore → Export backup**.
2. Copy the exported JSON file to the Windows PC.
3. Start the Windows app and create its local owner account.
4. Open **Settings → Backup & restore**, choose the JSON file, and inspect the restore preview.
5. Apply the import and verify stock, customer balances, and invoice numbering.

JSON import transfers business records, not authentication accounts. It replaces business data according to the preview and retains audit evidence. The current import transaction has a conservative **6 MiB payload limit**; larger migrations require a managed migration. A rejected oversized import makes no partial changes.

For standalone-PC to standalone-PC migration, install the package on the new PC and restore a complete `.sqlite` backup. Copy a backup produced by the app, rather than copying an active database file.

## Everyday shop workflows

| Task                    | Steps                                                                                                                                                                                                                               |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Make a sale             | Open POS, choose the date/customer, search a product name/SKU or scan a barcode, select a result or press Enter, set quantities/prices/discounts, choose payment, then complete the sale. F2 focuses product search; F9 checks out. |
| Add vehicle details     | Enter the optional car number, mileage, and note in Current sale; they appear on the receipt.                                                                                                                                       |
| Start another sale      | Use New sale above the receipt. The top-bar New sale action also starts a fresh cart and holds an unfinished sale. Held carts are stored in the browser.                                                                            |
| Give credit             | Select a registered customer, choose Credit (Udhar), and enter any amount received. Unpaid amounts update the customer's balance.                                                                                                   |
| Receive payment         | Open the customer/payment action, enter actual money received, and save. For a settlement discount, enable Settle difference as discount and enter the amount being settled.                                                        |
| See unpaid bills        | Open the customer and use Bills & balances. Payments settle opening/adjustment debt first, then the oldest outstanding bills.                                                                                                       |
| Record a purchase       | Open Expenses & purchases → New purchase. Search by product name/SKU and click a result or press Enter. Repeating a product increases its quantity. Enter costs, supplier, payment, and the stock-update choice.                    |
| Return an item          | Edit its invoice → Item returns → Add return. Choose the return date/quantities and any refund, then save. Walk-in returns require a full refund. Stock and ledger entries update together.                                         |
| Correct an older record | Open its editor, review changes, and save. If another edit changed the record, reopen it instead of overwriting the newer version.                                                                                                  |
| Filter records          | Use Day, Month, Date range, or All dates where available. The dashboard uses a selected day; reports support daily/monthly views.                                                                                                   |
| Adjust inventory        | Edit price/stock cells or the product editor. Product deletion hides the item while preserving history. CSV price fields use rupees.                                                                                                |
| Print a receipt         | Choose 58 mm, 80 mm, or A4, then use the browser print dialog with matching paper settings. Install your printer's Windows driver separately.                                                                                       |
| Review/repair totals    | Open Settings, preview a maintenance repair, review differences, and apply it. Refresh the preview if shop data changes before applying.                                                                                            |
| Search records          | Ctrl/Cmd+K opens the command palette. Load older records when searching historical expenses, purchases, or payments.                                                                                                                |

## Developer setup

### 1. Clone and install

Use **Node.js 24+**, npm, and Git. The lockfile pins the dependency versions; use `npm ci`.

```bash
git clone git@github.com:alihussainmughal/Inventry-System-POS.git
cd Inventry-System-POS/shop-pos
npm ci
```

Without a GitHub SSH key, use the HTTPS clone URL instead:

```bash
git clone https://github.com/alihussainmughal/Inventry-System-POS.git
```

All commands below run inside `Inventry-System-POS/shop-pos`, unless stated otherwise.

### 2A. Run the SQLite edition from source

This development path does not require Firebase or Java. Use a separate development database, not the live shop's data directory.

Linux/macOS shell:

```bash
export NEXT_PUBLIC_LOCAL_MODE=true
export SHOP_LOCAL_MODE=true
export SHOP_DATA_DIR="$PWD/.local-data"
npx next dev --hostname 127.0.0.1 --port 3100
```

Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_LOCAL_MODE = "true"
$env:SHOP_LOCAL_MODE = "true"
$env:SHOP_DATA_DIR = Join-Path $PWD ".local-data"
npx next dev --hostname 127.0.0.1 --port 3100
```

Open **http://127.0.0.1:3100**, create a development owner account, and enter test records. The `.local-data` directory is ignored by Git. Stop the development server with Ctrl+C. Open a new terminal before switching editions so exported mode variables do not carry over.

### 2B. Run the Firebase emulator demo

Install **Java 21+** and make `java` available on PATH. The first emulator run downloads its required components, so it needs internet access.

```bash
node --version
java -version
npm run dev:emulators
```

The launcher creates `.env.local` from `.env.example` if needed, starts the Auth/Firestore emulators, seeds an empty shop, and starts Next.js.

- Application: **http://127.0.0.1:3000**
- Emulator UI: **http://127.0.0.1:4000**
- **Demo-only** email: `admin@motorco.test`
- **Demo-only** password: `ShopDemo123!`
- Auth port: `9099`; Firestore port: `8080`; hub/logging/UI websocket ports: `4400`, `4500`, `9150`.

Stop the launcher with Ctrl+C. Its emulator data is temporary; export JSON before stopping if you want to migrate any records. Existing data is preserved when seeding an already running initialized emulator, but this launcher does not export/reload emulator data across process restarts. Demo credentials do not apply to the standalone or Firebase production editions.

## Build the Windows package

Build on **Linux with Node.js 24+, npm, Python 3, and tar**. Windows users can use a suitable Linux/WSL build environment. Internet is required to install dependencies and fetch the pinned Windows runtime/native package; the finished ZIP runs offline.

From a clean source checkout, inside `shop-pos/`:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run test:local
npm run package:windows
```

The builder produces:

```text
shop-pos/release/
├── AutoZone-POS-Windows-x64/
├── AutoZone-POS-Windows-x64.zip
└── AutoZone-POS-Windows-x64.zip.sha256
```

It builds Next.js standalone output, adds static assets, replaces Linux native dependencies with the Windows x64 image runtime, and bundles **Node.js 24.22.1**. It verifies downloaded runtime checksums and includes start/stop/backup/restore scripts, third-party notices, `BUILD-INFO.json`, and per-file `SHA256SUMS.txt`. It excludes environment files and database contents.

The final ZIP can be copied directly to a Windows PC. The `release/`, `.windows-cache/`, `.next/`, and `node_modules/` folders are generated/ignored and should not be committed. Publish the ZIP and checksum as GitHub Release assets.

## Firebase production setup

This is optional. Skip it when using the standalone Windows edition.

1. Create a Firebase project and register a Web app.
2. Enable Authentication → Email/Password and create the owner's user account.
3. Create a Firestore database.
4. Copy `.env.example` to `.env.local` and replace its demo configuration with your Web app values. Explicitly select cloud mode:

   ```dotenv
   NEXT_PUBLIC_LOCAL_MODE=false
   SHOP_LOCAL_MODE=false
   NEXT_PUBLIC_USE_EMULATORS=false
   NEXT_PUBLIC_FIREBASE_API_KEY=your-web-api-key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
   NEXT_PUBLIC_FIREBASE_APP_ID=your-web-app-id
   ```

5. For the admin-claim script, configure Application Default Credentials or a service-account JSON file **outside the repository**. In a Bash terminal:

   ```bash
   export GOOGLE_APPLICATION_CREDENTIALS="/absolute/path/outside-the-repo/service-account.json"
   export GCLOUD_PROJECT="your-project-id"
   unset FIREBASE_AUTH_EMULATOR_HOST FIRESTORE_EMULATOR_HOST
   npm run set-admin -- owner@example.com
   ```

   PowerShell equivalent:

   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = "C:\private\service-account.json"
   $env:GCLOUD_PROJECT = "your-project-id"
   Remove-Item Env:FIREBASE_AUTH_EMULATOR_HOST, Env:FIRESTORE_EMULATOR_HOST -ErrorAction SilentlyContinue
   npm run set-admin -- owner@example.com
   ```

6. Authenticate the Firebase CLI and deploy the access rules and indexes:

   ```bash
   npx firebase login
   npx firebase deploy --only firestore --project your-project-id
   ```

7. Run locally with `npm run dev`, or build and serve production output with:

   ```bash
   npm run build
   npm start
   ```

8. Sign out and back in after assigning the admin claim. An account without `admin: true` cannot access the shop.
9. For hosted deployment, configure a compatible Next.js host, set **`shop-pos/` as the project root**, supply the same production environment variables, and add the hosted domain to Firebase Authentication's authorized domains. Deploy Firestore rules/indexes separately. Plain static hosting alone is insufficient for the dynamic routes and API.

Keep local-build variables unset/false in cloud builds. `NEXT_PUBLIC_*` values are compiled into browser code; rebuild after changing them. Never put service-account keys or access tokens in `NEXT_PUBLIC_*`, source files, or Git.

## Tests and verification

```bash
npm run typecheck       # TypeScript checks
npm run lint            # ESLint
npm test                # 15 calculation tests
npm run test:local      # 20 shared service / SQLite storage tests
npm run test:emulators  # 21 Firestore service / access-rule tests
```

`test:emulators` starts its own Auth/Firestore emulator session. Stop any existing emulator processes first to avoid port collisions. It uses isolated test projects. The SQLite suite uses temporary databases.

For a built-server smoke test on Linux, use a **new, disposable data directory**. This script creates a test owner and test shop records and refuses an already configured shop:

```bash
export SHOP_HOME="$(mktemp -d)"
export SHOP_PORT=3188
export SHOP_NO_BROWSER=true
node release/AutoZone-POS-Windows-x64/launcher.mjs start
SHOP_SMOKE_URL=http://127.0.0.1:3188 npx tsx scripts/smoke-local.ts
node release/AutoZone-POS-Windows-x64/launcher.mjs stop
node release/AutoZone-POS-Windows-x64/launcher.mjs start
SHOP_SMOKE_URL=http://127.0.0.1:3188 npx tsx scripts/smoke-local.ts --verify
node release/AutoZone-POS-Windows-x64/launcher.mjs stop
```

**Auto Zone update verified on 2 December 2026 (Asia/Karachi):** 65 automated tests passed (16 unit, 24 local SQLite, 25 Firebase integration). TypeScript, ESLint, both edition builds and Windows ZIP integrity/checksums passed. Browser checks covered search-only POS, repeated items, customer search, editable prices/discounts, receipt/New sale, Hold/Resume, fixed totals at desktop and 390px mobile widths, category values, duplicate rejection and delete/restore. The packaged server was smoke-tested on Linux; native Windows execution remains unverified.

**Verification recorded on 6 November 2026 (Asia/Karachi):** 56 automated tests passed across the three suites; TypeScript, ESLint, and the standalone production build passed. Built-server checks covered setup/login/access controls, purchases, sales, price overrides, discounts, returns, settlements, date filters, JSON restore, and SQLite backup. Browser checks covered login, customer search, product selection, bill discounts, and New Sale. Normal restart, forced-process-stop recovery, and launcher restore were verified on Linux. The Windows runtime checksum and bundled DLL dependencies were inspected, and the ZIP passed integrity checks.

**Native Windows execution has not been verified on the build host.** Check first launch, a test sale, printing, and backup/restore on the target Windows PC before using it for live records. No Windows test result is claimed by the Linux checks.

For the unmodified emulator seed, `npm run verify:seed` checks 36 sample invoices: Rs. 161,670 revenue − Rs. 117,115 product costs − Rs. 37,150 operating expenses = Rs. 7,405 net profit.

## Troubleshooting

| Problem                             | What to check                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Windows shop does not open          | Fully extract the ZIP, run Start Shop, visit `http://127.0.0.1:3178`, and inspect `%LOCALAPPDATA%\MotorCoShopPOS\logs\shop.log`.                  |
| Port already in use                 | The standalone app uses `3178` and its controller uses `3179`. Stop the other app or choose a free port pair using `SHOP_PORT`.                   |
| Data appears missing                | Check that you are using the same Windows account and data folder. Restore the correct backup rather than initializing over a different shop.     |
| Emulator page remains loading       | Confirm Java 21+, that both emulators are running, and that `.env.local` selects the expected edition. Check the terminal/browser errors.         |
| Next.js cross-origin dev warning    | `127.0.0.1` is included in `allowedDevOrigins`. Restart the development server after changing configuration, and use the documented loopback URL. |
| Missing admin access in Firebase    | Run the admin-claim script against the correct Firebase project, then sign out/in.                                                                |
| Offline cloud edition will not save | Cloud accounting requires a connection; use the standalone SQLite edition for offline operation.                                                  |
| Import rejected                     | Review validation errors and references; confirm the backup is compatible and below the transaction payload limit.                                |
| Receipt size is wrong               | Match 58 mm/80 mm/A4 in both the app and browser print dialog; select the correct installed printer driver.                                       |
| Owner password forgotten            | There is no offline email-reset endpoint. Use your retained owner credentials; restoring a database restores that backup's owner account too.     |

To use another standalone port, stop the running shop, open Command Prompt in the extracted folder, and run:

```bat
set SHOP_PORT=3278
"runtime\node.exe" launcher.mjs start
```

This uses `3278` for the app and `3279` for its controller. The launcher state records the active controller location for stop/reopen operations. For subsequent fresh starts with the same port, set `SHOP_PORT` again or configure it in your Windows user environment.

Advanced launcher overrides: `SHOP_HOME` changes the entire data/backups/logs root; `SHOP_NO_BROWSER=true` suppresses automatic browser opening. `Open Data Folder.cmd` opens the **default** `%LOCALAPPDATA%` location, so navigate to your override manually when using `SHOP_HOME`.

## Project structure and technical notes

```text
Inventry-System-POS/
├── README.md
└── shop-pos/
    ├── app/                    Next.js pages and local API routes
    ├── components/             POS, editors, reports, and shared UI
    ├── lib/calc/               Pure accounting calculations
    ├── lib/services/           Shared transaction/business rules
    ├── lib/local/              SQLite store, authentication, query/transport layer
    ├── lib/firebase/           Firebase client and converters
    ├── scripts/windows/        Portable launcher and offline operating guide
    ├── scripts/package-windows.mjs
    ├── scripts/smoke-local.ts
    ├── tests/                  Calculation, service, security, and storage tests
    ├── firestore.rules
    ├── firestore.indexes.json
    ├── .env.example
    └── package-lock.json
```

- Shared business services commit invoices, stock, customer balances, settings revision, and audit records together. Firestore uses its transactions; SQLite uses optimistic generation checks and one atomic commit.
- SQLite uses WAL and synchronous FULL. Local UI subscriptions poll the revision every two seconds.
- Local passwords are salted/scrypt-hashed; session cookies are HttpOnly, SameSite=Strict, and expire after 12 hours. The local API enforces loopback hosts/origins. Windows file permissions still govern access to the database itself.
- Browser money values are displayed in rupees; persisted accounting values use integer paisa. Business dates use Asia/Karachi.
- Held carts are browser-local and are not part of the database backup. Complete or record unfinished work before moving PCs.
- Further accounting choices and operating limits are documented in [`shop-pos/DECISIONS.md`](shop-pos/DECISIONS.md).
- Bundled dependency notices are in the Windows package's `licenses/` directory and `runtime/LICENSE`.
