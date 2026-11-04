# Implementation decisions

- The fixed Next.js / Firebase stack and Vercel deployment target take precedence over Sites hosting. This repository does not provision or publish a different backend.
- Currency values are integer paisa. Percent discounts are 0–100 and rounded once per line to the nearest paisa. Fixed discounts apply to the entire line, not each unit. Quantities support up to three decimal places.
- Dates are Firestore Timestamps; the UI groups and prints them in Asia/Karachi. Date-only inputs use Karachi noon to avoid UTC day rollover.
- Firebase's persistent local cache allows offline reading. Transactions require connectivity: the app does not queue multi-record accounting edits offline or claim an offline write succeeded.
- The authenticated owner needs an `admin: true` custom claim. There is no production demo bypass. Emulator credentials are exclusively for the `demo-shop-pos` project.
- A settings revision serializes accounting mutations and supports conflict-safe maintenance/import and purchase cost reconciliation. No accounting period is locked.
- Audit logs are append-only evidence. The Admin can edit/delete all business records; changing audit evidence itself would defeat the requested safety trail.
- Invoice-linked ledger rows route to the InvoiceEditor. Individual manual payments/adjustments/opening entries remain editable and deletable. Cash tender above total is returned as change; only the applied payment (min(tender,total)) is credited to the customer or counted as cash collected.
- Payments received later reduce the customer ledger rather than allocate to a particular old invoice. Invoice `balanceDue` records the original checkout debt; current debt is the customer's live ledger balance.
- Deleting a customer is a confirmed cascade: their invoices are reversed (stock restored), ledger rows removed, and customer deleted in one transaction, with audit snapshots. Hiding products preserves history and is reversible through the Active checkbox.
- Firestore transactions have finite write/document size limits. Carts are capped at 60 lines, CSV imports at 100 rows, and a transaction guard rejects oversized operations before any changes commit. Large customer cascades/backups may need a migration rather than silently splitting an accounting operation.
- The latest inventory purchase cost is determined by purchase date, then creation time and document ID. Editing/deleting a purchase restores the latest remaining cost (or the product's manual baseline). Only the two most recent candidates per affected product are queried; a revision check prevents query/transaction races.
- Reversing a purchase may take stock negative even when negative sales are disabled. This reflects the correction honestly and preserves the Admin’s ability to edit history.
