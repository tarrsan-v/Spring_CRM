# SpringHomestays Management CRM — standalone deployable version

This ZIP is a **self-contained static web app**. There is no server, no
database server and no Muse runtime in it: unzip it and the folder can be
hosted as-is on Vercel, Netlify or any static host. All modules work —
Dashboard, Residents, Rooms, Rent, EB Bills, Refunds, Vacating, Expenses,
Groceries, Finance, Reports, Excel import, CSV exports and backup/restore.

## Login

- **Username:** `springhomestays@1`
- **Initial password:** `spring@123` — you are asked to change it on first
  login (Access & Settings). Passwords are stored only as SHA-256 hashes.
- Roles: Owner (everything), Family Admin (manage records), Family Viewer
  (read-only). The Owner can add family accounts in Access & Settings.
- Sessions sign out automatically after 30 minutes of inactivity.
- **Sign-in opens the Dashboard directly** — see the latest-fix bullet
  below. The Dashboard heading greets you by your device's time of day
  (Good Morning / Good Afternoon / Good Evening / Good Night).

## How your data is stored — read this

Your records live in the **browser's localStorage on the device/browser you
use** (`shcrm-db-v2`), seeded on first run with the contents of
`ACCOUNTS_SPRINGHOMESTAYS.xlsx` (June–December 2026: 53 tenant records in
the books across those months — 39 of them present in December 2026 —
15 rooms, 282 rent/EB records, 30 expenses, 14 grocery lines,
13 refund records). One tenant, Tamil Selvi, was removed completely
(resident record and her Aug/Sep/Oct rent records) on the owner's
instruction, matching the live CRM. Because the storage key changed to
`shcrm-db-v2`, this version starts from the corrected seed: if you added
records by hand in an earlier ZIP version, download a JSON backup from
that copy first and restore it here (Reports & Data) if you need them.

That means:

- Data does **not** sync between devices or family members. Pick one main
  device/browser for daily use after deploying.
- Clearing the browser's site data erases the records. **Download a backup
  regularly:** Reports & Data → *Download full backup (JSON)*. Restore from
  the same screen.
- The live CRM inside Muse keeps its own separate database and is
  unchanged by this standalone copy.

## Paid rule (rent & EB)

In the workbook's PAID column, **YES means paid** and **NO means not paid**.
NO / Not Paid records contribute ₹0 to Rent Collected and EB Collected;
their full rent + EB amount is counted in **Pending Rent / Pending EB**.

December 2026 check figures: Expected ₹4,28,580 · Collected ₹4,28,580 ·
Pending ₹0 · EB billed ₹31,680 · EB collected ₹31,680 · EB pending ₹0.

## Present residents & overall income

- **Residents** shows only the **present tenants** — the tenants in the
  latest month in your Excel (December 2026 in the bundled workbook:
  39 tenants). When you import a newer month, the list switches to that
  month automatically. Tenants from earlier months are not listed as
  residents any more, but nothing is deleted: their rent records stay in
  Rent and Finance, so monthly turnover and overall income still cover
  every tenant who ever stayed.
- **Finance → Overall Income** shows the total collected income for the
  **last 6 months** and for the **last 1 year**. **Tap either card** to
  open that period month by month — December, November, October and so
  on, newest first, with income, expenses and profit for each month.
  Check figures from the bundled workbook: last 6 months
  (Jul–Dec 2026) **₹24,32,768** · last 1 year (Jun–Dec 2026, the
  7 months in the workbook) **₹29,10,518**.
- **Rooms & beds** come from the **latest sheet** in your Excel
  (December 2026 in the bundled workbook: 15 rooms, 46 beds, 40 occupied,
  6 vacant). A name in a room on that sheet shows inside that room as its
  resident. When you import a newer workbook, rooms & beds update to
  that newest sheet automatically.
- **Delete room (Rooms):** every room card now has a **Delete room**
  button. It asks for confirmation first and then deletes the room,
  removing its beds from the Dashboard and occupancy totals. If the room
  still has present residents, or occupied / reserved beds, it does
  **not** delete silently — it shows a message naming the residents in
  that room and what to do first: move them to another room
  (Residents → Profile → Edit) or mark them vacated, set Occupied and
  Reserved beds to 0 in *Edit beds / status*, then tap Delete room again.
  Resident, rent and payment history records are never deleted with a room.
- **Pie charts (Finance):** under Overall Income there is a
  **Pie Charts — Last 6 Months & Last 1 Year** section. Each period gets
  two pies: *Income vs Expenses* (the income split into expenses and
  profit kept) and *Expense Breakdown* (expenses split by category).
  Check figures: Last 6 Months — Income ₹24,32,768 · Expenses ₹10,82,804 ·
  Profit ₹13,49,964 (Building Rent ₹8,88,000 · Staff Salary ₹1,02,500 ·
  Grocery ₹86,304 · Drainage ₹6,000). Last 1 Year — Income ₹29,10,518 ·
  Expenses ₹12,66,012 · Profit ₹16,44,506 (Building Rent ₹10,36,000 ·
  Staff Salary ₹1,24,500 · Grocery ₹97,512 · Drainage ₹8,000).

- **Editing — instant & fast (latest fix):** every edit now shows
  immediately. Saving a resident, room, payment, expense or any other
  record updates only the part of the screen you are looking at — the
  sidebar, search bar and the rest of the page are no longer rebuilt —
  and the updated section appears at once instead of fading in slowly
  or seeming not to save. Adding a resident places them in their room
  at the same moment: pick the sharing type (for example 4 Sharing)
  and the form offers the matching rooms first, labelled with their
  free beds; pick the room and the resident's name appears under that
  room in **Rooms** straight away, with the occupied-bed count updated.
  Choosing a room also fills in its sharing and AC type. Room editing
  now accepts every sharing size (1–6 Sharing) and keeps a room's own
  sharing instead of resetting it, refuses a second room with the same
  label instead of failing silently, and keeps occupied + reserved +
  maintenance beds within the total beds, so the numbers you save are
  the numbers you see. The Excel reader now loads only when you start
  an import, so the CRM itself opens faster. Your existing data is
  untouched — the storage key is unchanged, so a deployed copy keeps
  everything you have already entered; no reset or re-import is needed
  for this fix.

- **Rooms — beds & resident names editable right there (new):** you no
  longer need to open a separate screen. On every room card in **Rooms**,
  each resident's name is an editable field — type the corrected name and
  tap **Save name** (or press Enter) and it updates in Residents, Rent,
  Refunds and search at the same moment. Under each room's residents are
  four bed fields — **Total beds, Occupied, Reserved, Maintenance** —
  change the numbers and tap **Save beds**; the bed dots, the vacant-bed
  count, the Dashboard occupancy and the room's sharing (which follows
  the total beds) all update at once. Numbers are kept within the total
  beds, exactly as in *Edit room details*, which is still there for the
  room label, block, floor and status.
- **Monthly Report — from the monthly chart (new):** the monthly chart
  is now clickable everywhere. On the **Dashboard** Financial Overview
  chart and in **Finance**, tap any month — for example **December** —
  and the **Finance → Monthly Report** opens on exactly that month
  automatically: that month's **Overall Collection** (collected rent +
  EB), Expected, Pending (with EB pending), Expenses and Profit, shown
  together with the **Overall Collection — Last 6 Months** and
  **Overall Collection — Last 1 Year** on the same screen. The month can
  also be picked from the dropdown on the report, and rows in the
  Overall Income breakdown and the Monthly Profit & Loss table are
  clickable too. The report opens on the latest month (December 2026)
  until you tap another month.
- **Next month's Excel — yes, everything updates (verified):** when you
  upload next month's workbook (Reports & Data → Excel workbook import),
  the CRM rebuilds itself from the newest sheet in the file: the new
  month's tenants become the **present residents**, **rooms & beds**
  are rebuilt from that sheet, and the new month's **rent, EB,
  expenses — including Staff Salary — groceries and refunds** are
  imported, so the Dashboard, Finance, and the Last 6 Months / Last
  1 Year totals all change accordingly. A resident's payment status and
  sharing/AC in Residents also refresh from the newest month. Two
  details worth knowing: (1) fill the new month's sheet in the **same
  layout** — your workbook already contains an empty `JANUARY2027`
  sheet, and an empty sheet is skipped until it has rows; (2) room
  labels are matched ignoring spaces and case, so if the new sheet
  writes `ROOM 1` where an older sheet wrote `ROOM1`, it updates the
  same room instead of creating a duplicate. Months already in the
  books are untouched unless the uploaded file carries a newer copy of
  them, and anything you added manually in the CRM is kept.
- **Scrolling:** the slow, smooth scroll-down animation is kept — page
  scrolling is smooth and sections rise in gently (about a second) as
  you scroll down. Saves still appear instantly: after any edit, the
  updated section is shown immediately without waiting for the
  animation. Your existing data is untouched by this update — the
  storage key is unchanged.
- **Paid status, login & greeting (latest fix):** three things were
  wrong and are now fixed. (1) **Residents who had paid still showed
  Pending** — a resident's payment status now always follows their
  most recent rent record: it is re-synced every time the CRM opens
  (so data saved by an older copy corrects itself on the next open —
  no re-import needed), whenever a rent record is added, edited or
  deleted, and after every workbook import. December's residents all
  show **Paid**, matching their December records. (2) **Sign-in did
  not open the Dashboard** — while the initial password was unchanged,
  signing in sent the owner to Access & Settings instead. Sign-in now
  always opens the **Dashboard**; the change-password reminder stays
  as the gold strip at the top of the Dashboard. Sign-in also no
  longer stalls silently in browsers where `crypto.subtle` is
  unavailable (for example plain-http local addresses): password
  hashing falls back to a built-in SHA-256 that produces identical
  hashes, and any sign-in error is shown on the login screen.
  (3) **The heading said "Namaste, Owner" at all hours** — the
  Dashboard now greets by your device's clock: **Good Morning**
  (5am–12pm), **Good Afternoon** (12–5pm), **Good Evening** (5–9pm),
  **Good Night** (9pm–5am). Loading is faster too: sections already
  on screen appear instantly (the slow rise-in now applies only to
  sections you scroll down to), switching screens jumps straight to
  the top, and the webfont loads in parallel instead of blocking
  inside the stylesheet. The next-month workbook import was re-tested
  end to end with a January 2027 month: present residents, rooms &
  beds, rent, EB, expenses including salary, groceries and the Last
  6 Months window all switched to January automatically, with
  December's history untouched. Your existing data is untouched —
  the storage key is unchanged.

## Deploy on Netlify (easiest)

1. Unzip this file.
2. Go to Netlify → *Add new site → Deploy manually* (Netlify Drop).
3. Drag the unzipped **folder** onto the page. Done — no build settings.
   (`netlify.toml` and `_redirects` are already configured: publish `.`,
   SPA fallback to `index.html`.)

Or with a Git repo: build command **empty**, publish directory `.`.

## Deploy on Vercel

1. Unzip, and either drag the folder into Vercel's *Add New → Project*
   import flow (via a Git repo) or run `vercel` in the folder.
2. Framework preset: **Other**. Build command: **none**. Output directory:
   **`.`** (root). `vercel.json` in this folder already sets this up with an
   SPA fallback rewrite to `index.html`.
3. Deploy. No environment variables are needed.

## Excel import (no dependency on anyone)

Reports & Data → **Excel workbook import** (Owner only): choose your updated
`.xlsx` (same layout — one sheet per month, named like `June 2026`), click
*Read workbook & show summary*, check the per-month rent/EB totals against
your sheets, then *Confirm import*. Workbook rows for the months in the file
are replaced; anything you added manually in the CRM is kept.

## Files

| File | What it is |
|---|---|
| `index.html` | The app shell |
| `app.js` | All CRM screens and logic |
| `styles.css` | Emerald (#065F46) & gold (#D97706) theme, smooth scrolling + scroll-reveal animations |
| `data.js` | Seed data — exact workbook contents, Jun–Dec 2026 |
| `workbook-parser-bundle.js` + `workbook-parser.js` | The same Excel parser used by the live CRM, bundled with SheetJS |
| `logo-tree.jpg` | SpringHomestays gold tree logo |
| `vercel.json`, `netlify.toml`, `_redirects` | Deploy configuration |
| `ACCOUNTS_SPRINGHOMESTAYS.xlsx` | Your original workbook, for reference |

Note: workbook security deposits were not in the Excel file, so deposits
start at ₹0 — fill each resident's deposit in Residents/Refunds and refund
calculations (Deposit − Outstanding Dues − Damage − Other Deductions) will
be exact.
