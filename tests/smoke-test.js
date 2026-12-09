/* Smoke tests for the SpringHomestays CRM package.
   Run with: npm test
   Verifies the shipped files, that every JS file parses, and that the
   seed data in data.js still reconciles with the workbook figures.
   It does not modify any application file. */
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const ROOT = path.join(__dirname, "..");
let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? "PASS" : "FAIL") + "  " + name + (detail ? " — " + detail : ""));
  if (!ok) failures++;
}

const required = ["index.html", "app.js", "styles.css", "data.js",
  "workbook-parser.js", "workbook-parser-bundle.js", "logo-tree.jpg",
  "vercel.json", "netlify.toml", "_redirects", "ACCOUNTS_SPRINGHOMESTAYS.xlsx"];
for (const f of required) check("file exists: " + f, fs.existsSync(path.join(ROOT, f)));

for (const f of ["app.js", "data.js", "workbook-parser.js", "workbook-parser-bundle.js", "server.js"]) {
  try { new vm.Script(fs.readFileSync(path.join(ROOT, f), "utf8"), { filename: f }); check("JS parses: " + f, true); }
  catch (e) { check("JS parses: " + f, false, e.message); }
}

const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, "data.js"), "utf8"), sandbox);
const seed = sandbox.window.CRM_SEED;
check("seed loads", !!seed);
if (seed) {
  check("residents in books = 53", seed.residents.length === 53, String(seed.residents.length));
  check("rooms = 15", seed.rooms.length === 15, String(seed.rooms.length));
  check("rent records = 282", seed.rent.length === 282, String(seed.rent.length));
  const beds = seed.rooms.reduce((a, r) => a + (r.totalBeds || 0), 0);
  const occ = seed.rooms.reduce((a, r) => a + (r.occupiedBeds || 0), 0);
  check("beds = 46", beds === 46, String(beds));
  check("occupied beds = 40", occ === 40, String(occ));
  const dec = seed.rent.filter((r) => r.month === "2026-12");
  const exp = dec.reduce((a, r) => a + r.totalDue, 0);
  const col = dec.reduce((a, r) => a + r.amountPaid, 0);
  check("Dec 2026 expected = 428580", exp === 428580, String(exp));
  check("Dec 2026 collected = 428580", col === 428580, String(col));
  check("Dec 2026 pending = 0", exp - col === 0, String(exp - col));
  const months = [...new Set(seed.rent.map((r) => r.month))].sort();
  const sum = (ms) => seed.rent.filter((r) => ms.includes(r.month)).reduce((a, r) => a + r.amountPaid, 0);
  check("Last 6 months collected = 2432768", sum(months.slice(-6)) === 2432768, String(sum(months.slice(-6))));
  check("Last 1 year collected = 2910518", sum(months) === 2910518, String(sum(months)));
  const anandha = seed.residents.find((r) => r.fullName === "Anandha Sowmiya");
  const anandhaDec = seed.rent.find((r) => r.residentId === anandha.id && r.month === "2026-12");
  check("Anandha Sowmiya Dec 2026 = Paid (revised workbook)", anandhaDec.paymentStatus === "Paid" && anandhaDec.amountPaid === 11591 && anandha.paymentStatus === "Paid");
  const bhanu = seed.residents.find((r) => r.fullName === "Bhanu Reddy");
  const bhanuDec = bhanu && seed.rent.find((r) => r.residentId === bhanu.id && r.month === "2026-12");
  check("Bhanu Reddy present, phone 8179924594, Dec 2026 = Paid 0/0", !!bhanu && bhanu.phone === "8179924594" && bhanu.paymentStatus === "Paid" && !!bhanuDec && bhanuDec.paymentStatus === "Paid" && bhanuDec.totalDue === 0);
  const kaviyarsi = seed.residents.find((r) => r.fullName === "Kaviyarsi");
  check("Kaviyarsi phone 7550150644, joined 2026-05-01", kaviyarsi.phone === "7550150644" && kaviyarsi.joiningDate === "2026-05-01");
  const sivaDec = seed.rent.find((r) => r.month === "2026-12" && seed.residents.some((x) => x.id === r.residentId && x.fullName === "Siva Priya"));
  check("Siva Priya Dec maintenance due 2026-11-01", sivaDec.maintenanceDue === "2026-11-01");
  const decExp = seed.expenses.filter((e) => e.month === "2026-12").reduce((a, e) => a + e.amount, 0)
    + seed.groceries.filter((g) => g.month === "2026-12").reduce((a, g) => a + g.price, 0);
  check("Dec 2026 total expenses = 176333", decExp === 176333, String(decExp));
  check("Tamil Selvi absent (owner-directed removal)", !seed.residents.some((r) => /tamil/i.test(r.fullName)));
}

const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
check("index.html loads data.js, app.js, styles.css",
  html.includes("data.js") && html.includes("app.js") && html.includes("styles.css"));

/* --- Paid-status sync, login -> Dashboard, time greeting, speed --- */
const appJs = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
check("resident payment status syncs from the latest rent record",
  appJs.includes("function syncResidentPaymentStatuses()") &&
  appJs.includes("if (syncResidentPaymentStatuses()) saveDB();"));
if (seed) {
  const mismatches = seed.residents.filter((r) => {
    const recs = seed.rent.filter((x) => x.residentId === r.id).sort((a, b) => (a.month < b.month ? -1 : 1));
    return recs.length && recs[recs.length - 1].paymentStatus !== r.paymentStatus;
  });
  check("seed: every resident profile status matches their latest rent record", mismatches.length === 0,
    mismatches.map((r) => r.fullName).join(", "));
  const decPaid = seed.residents.filter((r) => {
    const rec = seed.rent.find((x) => x.residentId === r.id && x.month === "2026-12");
    return rec && rec.paymentStatus === "Paid" && r.paymentStatus !== "Paid";
  });
  check("seed: no December-paid resident shows Pending", decPaid.length === 0,
    decPaid.map((r) => r.fullName).join(", "));
}
check("sign-in opens the Dashboard (no forced Settings redirect)",
  appJs.includes('view = "dashboard";') &&
  !appJs.includes('view = "settings"; toast("Please change the initial password now.")'));
check("dashboard greeting is by time of day, not a fixed greeting",
  appJs.includes("greetingNow()") && !appJs.includes("Namaste, Owner"));
function extractFn(src, startMarker, endMarker) {
  const a = src.indexOf(startMarker), b = src.indexOf(endMarker);
  if (a < 0 || b < 0 || b <= a) return null;
  return src.slice(a + startMarker.length, b);
}
const greetSrc = extractFn(appJs, "/* greeting-start */", "/* greeting-end */");
if (greetSrc) {
  const greetingForHour = new Function(greetSrc + "; return greetingForHour;")();
  check("greeting: morning / afternoon / evening / night hours",
    greetingForHour(9) === "Good Morning" && greetingForHour(13) === "Good Afternoon" &&
    greetingForHour(18) === "Good Evening" && greetingForHour(23) === "Good Night" && greetingForHour(2) === "Good Night");
} else check("greeting: morning / afternoon / evening / night hours", false, "markers not found");
const shaSrc = extractFn(appJs, "/* sha256-fallback-start */", "/* sha256-fallback-end */");
if (shaSrc) {
  const sha256Sync = new Function("TextEncoder", shaSrc + "; return sha256Sync;")(TextEncoder);
  const crypto = require("crypto");
  const vectors = ["", "abc", "spring@123", "x".repeat(200), "₹1,00,000 · SpringHomestays"];
  const bad = vectors.filter((v) => sha256Sync(v) !== crypto.createHash("sha256").update(v, "utf8").digest("hex"));
  check("SHA-256 fallback (sign-in without crypto.subtle) matches real SHA-256", bad.length === 0,
    bad.length ? "mismatch on " + bad.length + " vector(s)" : vectors.length + " vectors");
} else check("SHA-256 fallback (sign-in without crypto.subtle) matches real SHA-256", false, "markers not found");
check("speed: on-screen sections reveal instantly, webfont loads in parallel (no CSS @import)",
  css.includes(".scroll-reveal.instant") && !css.includes("@import") && html.includes("fonts.googleapis.com/css2"));

console.log(failures === 0 ? "\nALL TESTS PASSED" : "\n" + failures + " TEST(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
