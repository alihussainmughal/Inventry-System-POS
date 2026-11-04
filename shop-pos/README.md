# Motor & Co. — Shop Management & POS

A single-owner Next.js App Router + TypeScript shop system, with Firebase Authentication and Firestore. Money is integer paisa, dates use Asia/Karachi, and invoice edits reconcile stock and customer ledgers in transactions.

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

## Deployment

Import `shop-pos/` into Vercel as the project root, select Next.js, and configure the production `NEXT_PUBLIC_FIREBASE_*` variables with `NEXT_PUBLIC_USE_EMULATORS=false`. Deploy Firestore rules/indexes separately, and add the deployed domain to Firebase Auth's authorized domains. Do not upload `.env.local`, credentials, emulator data or debug logs.

Firebase App Hosting is an alternative for this full Next.js application. Plain static Firebase Hosting cannot serve the dynamic customer route without a compatible Next.js framework adapter. No production cloud resources or credentials are provisioned by this repository.

See DECISIONS.md for accounting and operational choices.
