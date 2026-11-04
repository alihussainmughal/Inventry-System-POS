# Implementation decisions

- The fixed Next.js / Firebase stack and Vercel deployment target take precedence over Sites hosting. This repository does not provision or publish a different backend.
- Currency values are integer paisa. Percent discounts are 0–100 and rounded once per line to the nearest paisa. Fixed discounts apply to the entire line, not each unit. Quantities support up to three decimal places.
- Dates are Firestore Timestamps; the UI groups and prints them in Asia/Karachi. Date-only inputs use Karachi noon to avoid UTC day rollover.
- Firebase's persistent local cache allows offline reading. Transactions require connectivity: the app does not queue multi-record accounting edits offline or claim an offline write succeeded.
- The authenticated owner needs an `admin: true` custom claim. There is no production demo bypass. Emulator credentials are exclusively for the `demo-shop-pos` project.
- A settings revision serializes accounting mutations and supports conflict-safe maintenance/import and purchase cost reconciliation. No accounting period is locked.
- Audit logs are append-only evidence. The Admin can edit/delete all business records; changing audit evidence itself would defeat the requested safety trail.
