# Database — SpringHomestays CRM

## How the existing CRM stores data

The existing application (preserved exactly in this package) keeps its
database in the browser's **localStorage**, seeded from `data.js`.
There is no external database server in the delivered project, and no
server credentials exist or are needed.

| Item | Value |
|---|---|
| Records key | `shcrm-db-v2` (localStorage) |
| Accounts/settings key | `shcrm-settings-v1` (localStorage) |
| Session key | `shcrm-session-v1` (sessionStorage) |
| Seed source | `data.js` → `window.CRM_SEED`, parsed cell-for-cell from `ACCOUNTS_SPRINGHOMESTAYS.xlsx` |
| Password storage | SHA-256 hashes only — never plain text |

## Schema (collections inside the database object)

| Collection | Contents | Seeded count |
|---|---|---|
| `residents` | Resident records (name, phone, room, rent, deposit, status) | 53 in the books (39 present in Dec 2026) |
| `rooms` | Rooms with total / occupied / reserved / maintenance beds | 15 rooms, 46 beds, 40 occupied |
| `rent` | Monthly rent + EB records per resident | 282 |
| `expenses` | Business expenses by category | 29 |
| `groceries` | Grocery purchase lines | 14 |
| `refunds` | Refund records, tracked separately from income/expenses | 13 |
| `ebBills` | Standalone EB bill records (EB is also carried on rent records) | 0 at seed |
| `vacating` | Upcoming vacating notices | 0 at seed |
| `activity` | Activity log entries | created at runtime |
| `monthsMeta` | Per-month workbook reconciliation totals | 7 months (Jun–Dec 2026) |

Reconciliation (verified by `npm test`): December 2026 Expected
₹4,28,580 · Collected ₹4,28,580 · Pending ₹0; Last 6 Months
collected ₹24,32,768; Last 1 Year collected ₹29,10,518. Paid rule:
YES = paid, NO / NOT PAID = ₹0 collected, full amount pending.

## Initialisation

No migration step is needed. On first run in a browser, the CRM seeds
itself automatically from `data.js`. Importing a newer workbook
(*Reports & Data → Excel workbook import*) replaces the rows for the
months in that file and keeps manually added records.

## Backup

In the CRM: *Reports & Data → Download full backup (JSON)*. Keep the
file somewhere safe (it contains resident details — treat it as
confidential). Download a backup regularly and before changing
browser or device.

## Restore

In the CRM: *Reports & Data → Restore from backup* and choose the JSON
backup file. The restored data replaces the current browser database.

## Redeployment safety

Redeploying the site (Vercel/Netlify) never touches a browser's stored
database: the storage key `shcrm-db-v2` is unchanged in this package,
so an already-used browser keeps its records across redeploys. Data is
only lost if the browser's site data is cleared — which is why the
JSON backup above matters.

## Note on a server database

A multi-device, server-side database is not part of the existing
application. It would require rebuilding the storage layer and is out
of scope for this packaging task, which preserves the delivered CRM
exactly.
