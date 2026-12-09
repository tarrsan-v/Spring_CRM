# SpringHomestays Management — Private Owner CRM

Private, owner-operated CRM for **SpringHomestays, Chennai** (est. 2016) —
*Better Place to Call Home.* It manages residents, rooms & vacancy, rent,
EB bills, refunds, upcoming vacating residents, expenses, groceries and
finance, seeded with the exact contents of `ACCOUNTS_SPRINGHOMESTAYS.xlsx`
(June–December 2026).

This is **not** an ERP, SaaS product or public application. There is no
public registration; access is limited to the owner and authorised family
accounts created by the owner inside the CRM.

For day-to-day behaviour of this standalone version (login, paid rule,
present residents, pie charts, Excel import), also read
**`README-DEPLOY.md`** — it is part of the original delivery and is
unchanged.

---

## 1. Run it locally in VS Code

**Required software**

| Software | Version |
|---|---|
| Node.js | 18 or newer (https://nodejs.org) |
| npm | comes with Node.js |
| VS Code | any recent version |

**Steps**

1. Download and extract the ZIP.
2. Open the extracted `Spring-Homestays-CRM` folder in VS Code
   (*File → Open Folder*).
3. Open the terminal (*Terminal → New Terminal*).
4. Install (there are no third-party dependencies — this simply creates
   the lockfile-verified local setup):

   ```bash
   npm install
   ```

5. Start the CRM:

   ```bash
   npm start
   ```

6. Open **http://localhost:8080** in your browser.

To use a different port: `PORT=3000 npm start` (see `.env.example`).

**Run the tests:**

```bash
npm test
```

This checks that all shipped files are present, every JavaScript file
parses, and the seed data reconciles with the workbook figures
(December 2026: Expected ₹4,28,580 · Collected ₹4,28,580 ·
Pending ₹0; Last 6 Months ₹24,32,768; Last 1 Year ₹29,10,518).

## 2. Login

- **Username:** `springhomestays@1`
- **Initial password:** `spring@123` — the CRM asks you to change it on
  first login (Access & Settings). Passwords are never stored in plain
  text; only SHA-256 hashes are kept.
- **Roles:** Owner (complete access), Family Admin (manage records),
  Family Viewer (read-only). The Owner adds family accounts in
  *Access & Settings*.
- Sessions sign out automatically after 30 minutes of inactivity.
- **Sign-in opens the Dashboard directly.** If the initial password is
  still in use, a gold strip at the top of the Dashboard reminds you to
  change it — it no longer sends you to Settings instead of the
  Dashboard. The Dashboard heading also greets you by the time of day
  on your device: *Good Morning* (5am–12pm), *Good Afternoon*
  (12–5pm), *Good Evening* (5–9pm), *Good Night* (9pm–5am).
- **Payment status always follows the latest payment.** A resident's
  status in Residents is taken from their most recent rent record —
  it is re-checked every time the CRM opens, whenever a rent record
  is saved, and after every workbook import, so a resident who has
  paid never stays showing Pending.

## 3. How data is stored (important — read before deploying)

This CRM, exactly as built and delivered, is a **self-contained static
web application**. There is no separate backend server or external
database in the existing project, and none has been added, because the
existing application was to be preserved exactly.

- Records are stored in the browser's **localStorage** on the
  device/browser used, under the key `shcrm-db-v2`, seeded on first run
  from `data.js` (the workbook contents).
- Data does **not** sync between devices or browsers. After deploying,
  use the deployed copy on **one main device/browser** for daily work.
- Redeploying the site never deletes data stored in a browser that has
  already used it — the storage key is unchanged in this package.
- **Backups:** *Reports & Data → Download full backup (JSON)*. Download
  a backup regularly. Restore from the same screen
  (*Restore from backup*). Clearing the browser's site data erases the
  records, so the backup file is your safety copy.
- Full details, schema and restore procedure: **`database/DATABASE.md`**.

If a shared multi-device server database is ever wanted, that is a
separate rebuild of the storage layer — it is not part of this package
and no figures or screens would change, but it must be commissioned
explicitly.

## 4. Excel workbook import (self-service)

*Reports & Data → Excel workbook import* (Owner only):

1. Choose your updated `.xlsx` — same layout as
   `ACCOUNTS_SPRINGHOMESTAYS.xlsx`: one sheet per month, named like
   `June 2026`.
2. Click *Read workbook & show summary* and check the per-month rent/EB
   totals against your sheets.
3. Click *Confirm import*. Rows for the months in the file are replaced;
   anything you added manually in the CRM is kept.
4. After import, present residents, rooms & beds, rent, EB, expenses,
   salaries, groceries, refunds and the Last 6 Months / Last 1 Year
   totals all update from the newest sheet automatically.

**Paid rule:** in the workbook's PAID column, **YES = paid** and
**NO / NOT PAID = not paid**. Not Paid records contribute ₹0 to Rent
Collected and EB Collected; their full amount counts as pending.

## 5. Deploy

Full step-by-step instructions: **`deployment/DEPLOYMENT-GUIDE.md`**.
In short:

- **Netlify (easiest):** extract the ZIP → Netlify → *Add new site →
  Deploy manually* → drag the folder in. `netlify.toml` and `_redirects`
  are already configured (publish `.`, SPA fallback to `index.html`).
- **Vercel:** import the folder/repo → Framework preset **Other** →
  Build command **none** → Output directory **`.`**. `vercel.json` is
  already configured with the SPA fallback rewrite.
- **GitHub:** see the upload steps in `deployment/DEPLOYMENT-GUIDE.md`.
- **Environment variables:** none are required for deployment.
  `.env.example` lists the single optional local variable (`PORT`).
  No secrets, API keys or database credentials exist in this project,
  and none are included in this ZIP.

## 6. Project structure

```
Spring-Homestays-CRM/
├── index.html                  App shell
├── styles.css                  Emerald #065F46 & gold #D97706 theme,
│                               smooth scrolling + scroll animations
├── app.js                      All CRM screens and logic
├── data.js                     Seed data — exact workbook contents,
│                               Jun–Dec 2026
├── workbook-parser.js          Excel import wrapper (PAID rule)
├── workbook-parser-bundle.js   Excel parser + SheetJS, as delivered
├── logo-tree.jpg               SpringHomestays gold tree logo
├── ACCOUNTS_SPRINGHOMESTAYS.xlsx  Original workbook, for reference
├── server.js                   Zero-dependency local server (npm start)
├── package.json / package-lock.json
├── vercel.json                 Vercel config (output ".", SPA rewrite)
├── netlify.toml / _redirects   Netlify config (publish ".", SPA fallback)
├── .env.example                Placeholder variables only — no secrets
├── .gitignore
├── README.md                   This file
├── README-DEPLOY.md            Original delivery notes (unchanged)
├── database/
│   └── DATABASE.md             Storage, schema, backup & restore
├── deployment/
│   └── DEPLOYMENT-GUIDE.md     GitHub, Vercel & Netlify steps
└── tests/
    └── smoke-test.js           npm test
```

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| `npm start` says port in use | Run `PORT=3000 npm start` and open http://localhost:3000 |
| Page opens but shows the login of an older copy | Hard-refresh (Ctrl/Cmd+Shift+R). Your records are kept — the storage key is unchanged. |
| Data missing after switching browser/device | Data lives in the browser that entered it. Restore your JSON backup on the new browser (*Reports & Data → Restore*). |
| Excel import does nothing | The sheet must follow the workbook layout (one sheet per month). An empty sheet (e.g. an unfilled `JANUARY2027`) is skipped. |
| Vercel shows a 404 on refresh | Confirm `vercel.json` from this package is at the project root and Output Directory is `.`. |
| Netlify shows a 404 on refresh | Confirm `_redirects` and `netlify.toml` are at the project root and Publish Directory is `.`. |

## 8. Check figures (from the bundled workbook)

- December 2026: Expected ₹4,28,580 · Collected ₹4,28,580 ·
  Pending ₹0 · EB billed ₹31,680 ·
  EB collected ₹31,680
- Present residents (December 2026): 39 · Residents in the books: 53
- Rooms: 15 · Beds: 46 · Occupied: 40 · Vacant: 6
- Overall collected income — Last 6 Months: ₹24,32,768 ·
  Last 1 Year: ₹29,10,518
- One tenant, Tamil Selvi, was removed completely on the owner's
  instruction in an earlier delivery (matching the live CRM); that
  removal is preserved in this package.
