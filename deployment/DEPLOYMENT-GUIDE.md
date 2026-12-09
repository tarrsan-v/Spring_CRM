# Deployment Guide — SpringHomestays CRM

The CRM is a static web application (HTML/CSS/JS, no build step, no
server-side code, no environment variables required). The same folder
that runs locally with `npm start` deploys as-is to Vercel or Netlify.

## A. Local (VS Code)

```bash
npm install
npm start        # http://localhost:8080
npm test         # smoke tests
```

Requires Node.js 18+. See `../README.md` for the full walkthrough.

## B. GitHub upload

1. Create a new, empty repository on GitHub (no README, no .gitignore —
   this package already contains both).
2. In the extracted project folder:

   ```bash
   git init
   git add .
   git commit -m "SpringHomestays CRM"
   git branch -M main
   git remote add origin <your-repository-url>
   git push -u origin main
   ```

3. `node_modules/` and `.env` are excluded by `.gitignore`. No secrets
   exist in this project; `.env.example` contains placeholders only.

## C. Vercel

Option 1 — from GitHub: Vercel → *Add New → Project* → import the
repository → set:

| Setting | Value |
|---|---|
| Framework Preset | Other |
| Build Command | *(none / empty)* |
| Install Command | *(none / empty)* |
| Output Directory | `.` |

Option 2 — CLI: run `vercel` inside the project folder and accept the
same settings.

`vercel.json` in the project root already declares output directory `.`
and an SPA fallback rewrite of every route to `/index.html`, so page
refreshes never 404. No environment variables are needed.

## D. Netlify

Option 1 — drag & drop: Netlify → *Add new site → Deploy manually* →
drag the extracted project folder onto the page.

Option 2 — from GitHub: build command **empty**, publish directory `.`.

`netlify.toml` (publish `.`) and `_redirects` (`/* /index.html 200`)
are already in the project root and provide the SPA fallback.

## E. Data persistence after deployment

- The app stores its records in the browser's localStorage
  (`shcrm-db-v2`) on the device used — this is the existing CRM's
  storage design, preserved unchanged. Redeploying the site does not
  erase data in a browser that has already used it, because the
  storage key is unchanged.
- Data does not sync between devices. Use one main device/browser.
- Back up regularly: in the CRM, *Reports & Data → Download full
  backup (JSON)*. Restore from the same screen. Full procedure:
  `../database/DATABASE.md`.
- A shared server database is not part of the existing application;
  adding one would be a separate storage-layer rebuild.

## F. Environment variables

None are required on Vercel or Netlify. Locally, `server.js` accepts
`PORT` (default 8080) — see `.env.example`. There are no API keys,
database passwords or other secrets in this project.
