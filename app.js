/* SpringHomestays Management — standalone private CRM.
   No server and no Muse runtime needed: all data lives in this browser's
   localStorage, seeded on first run from data.js (the exact contents of
   ACCOUNTS_SPRINGHOMESTAYS.xlsx, Jun-Dec 2026). Deploy the folder as static
   files on Vercel / Netlify / any static host.
   Paid rule: PAID = YES -> Paid (full amount collected). PAID = NO ->
   Not Paid, amountPaid = 0, so the full rent + EB amount counts in
   Pending Rent / Pending EB and never in Rent Collected / EB Collected.
   Present-resident rule: the Residents screen lists only the tenants of
   the latest month in the workbook (plus residents added manually in the
   CRM who have not vacated). Tenants from earlier months stay in the
   rent / finance history, so turnover and overall income keep every
   month ever recorded.
   Instant-update rule: every save re-renders ONLY the content area
   (sidebar / topbar / search stay untouched) and reveals the updated
   section immediately — no waiting for a scroll animation. Adding or
   editing a resident updates that room's occupied-bed count and the
   Rooms list at once, so the name shows in Rooms straight away.
   Rooms inline rule: inside Rooms itself, each resident's name is an
   editable field and each room's bed numbers are editable fields —
   saving either updates the database and every other screen at once.
   Monthly report rule: the monthly chart is clickable everywhere it
   appears (Dashboard and Finance). Tapping a month (e.g. December)
   opens the Finance Monthly Report for exactly that month, showing
   that month's overall collection next to the Last 6 Months and
   Last 1 Year overall collections.
   Next-month import rule: importing a workbook whose newest sheet
   is a new month rebuilds present residents, rooms and beds from
   that sheet and replaces that month's rent, EB, expenses (incl.
   salary) and groceries, so every total — including Last 6 Months /
   Last 1 Year — recalculates from the new sheet. Room labels are
   matched ignoring spaces/case ("ROOM1" = "ROOM 1"), so a room
   re-spelled in the new sheet updates the same room in place
   instead of duplicating it.
   Payment-status rule: a resident's payment status always follows
   their most recent rent record. It is re-synced when the CRM loads
   (so data saved by an older copy heals itself), whenever a rent
   record is added, edited or deleted, in the resident form, and
   after every workbook import — a resident who has paid never
   stays showing Pending.
   Login rule: a successful sign-in always opens the Dashboard. The
   change-password reminder stays as a strip on the Dashboard
   instead of redirecting to Settings, and password hashing falls
   back to an identical built-in SHA-256 when crypto.subtle is
   unavailable, so sign-in never stalls silently.
   Greeting rule: the Dashboard heading greets by the clock —
   Good Morning (5am–12pm), Good Afternoon (12–5pm), Good Evening
   (5–9pm), Good Night (9pm–5am) — using the device's local time.
   Speed rule: sections already on screen appear instantly (no fade
   wait); only below-fold sections use the slow scroll-down reveal,
   and the webfont loads in parallel from index.html instead of
   blocking inside the stylesheet. */
"use strict";
var DB_KEY = "shcrm-db-v2", SET_KEY = "shcrm-settings-v1", SES_KEY = "shcrm-session-v1";
var OWNER_USERNAME = "springhomestays@1";
var DEFAULT_PASSWORD = "spring@123";

/* ---------- helpers ---------- */
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function inr(n) { return "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN"); }
function monthLabel(m) { if (!m) return ""; var p = m.split("-"); var names = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]; return names[(+p[1] || 1) - 1] + " " + p[0]; }
function fmtDate(d) { if (!d) return "—"; var p = String(d).slice(0, 10).split("-"); return p.length === 3 ? p[2] + "-" + p[1] + "-" + p[0] : d; }
function todayISO() { return new Date().toISOString().slice(0, 10); }
/* greeting-start */
function greetingForHour(h) {
  if (h >= 5 && h < 12) return "Good Morning";
  if (h >= 12 && h < 17) return "Good Afternoon";
  if (h >= 17 && h < 21) return "Good Evening";
  return "Good Night";
}
function greetingNow() { return greetingForHour(new Date().getHours()); }
/* greeting-end */
function daysUntil(d) { if (!d) return 9999; return Math.ceil((new Date(d + "T00:00:00") - new Date(todayISO() + "T00:00:00")) / 86400000); }
function titleCase(s) { return String(s || "").trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }); }
function normName(s) { return String(s || "").trim().replace(/\s+/g, " ").toLowerCase(); }
function badge(status) {
  var map = { "Paid": "b-paid", "Partially Paid": "b-partial", "Pending": "b-pending", "Not Paid": "b-notpaid", "Overdue": "b-notpaid", "Refunded": "b-paid", "Active": "b-paid", "Vacated": "b-grey", "Full": "b-grey", "Available": "b-paid" };
  return '<span class="badge ' + (map[status] || "b-info") + '">' + esc(status) + "</span>";
}
function toast(msg, isErr) {
  var t = document.createElement("div"); t.className = "toast" + (isErr ? " err" : ""); t.textContent = msg;
  document.getElementById("toast-root").appendChild(t);
  setTimeout(function () { t.remove(); }, 4200);
}
async function sha256(text) {
  if (window.crypto && crypto.subtle && crypto.subtle.digest) {
    var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  return sha256Sync(text);
}
/* sha256-fallback-start */
function sha256Sync(text) {
  /* Pure-JavaScript SHA-256, used only when crypto.subtle is unavailable
     (for example the CRM opened over plain http on a local network, where
     some browsers hide crypto.subtle). It produces exactly the same
     digests as crypto.subtle, so a password hash created in one browser
     still matches at sign-in in another. */
  var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  var bytes = new TextEncoder().encode(String(text));
  var bitLen = bytes.length * 8;
  var total = Math.ceil((bytes.length + 9) / 64) * 64;
  var msg = new Uint8Array(total);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  var dv = new DataView(msg.buffer);
  dv.setUint32(total - 4, bitLen >>> 0);
  dv.setUint32(total - 8, Math.floor(bitLen / 4294967296));
  var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  var w = new Array(64);
  for (var off = 0; off < total; off += 64) {
    var i, t;
    for (i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (i = 16; i < 64; i++) {
      var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (t = 0; t < 64; t++) {
      var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      var ch = (e & f) ^ (~e & g);
      var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
      var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(function (x) { return (x >>> 0).toString(16).padStart(8, "0"); }).join("");
}
/* sha256-fallback-end */
function download(name, content, type) {
  var a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: type || "text/plain" }));
  a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}
function toCSV(headers, rows) {
  function cell(v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  return [headers].concat(rows).map(function (r) { return r.map(cell).join(","); }).join("\n");
}

/* ---------- state ---------- */
var db = null, settings = null, session = null, view = "dashboard";
var instantReveal = false, parserCallbacks = null;
var filters = { dashMonth: "", rentMonth: "", rentStatus: "", rentSearch: "", resSearch: "", resStatus: "", ebMonth: "", expMonth: "", groMonth: "", finMonth: "", refundTab: "all", vacFilter: "" };

function nextId(coll) { return db[coll].reduce(function (m, r) { return Math.max(m, r.id || 0); }, 0) + 1; }
function saveDB() { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
function saveSettings() { localStorage.setItem(SET_KEY, JSON.stringify(settings)); }
function logActivity(action, type, label, detail) {
  db.activity.unshift({ id: nextId("activity"), action: action, entityType: type, entityLabel: label, detail: detail, actorRole: session ? session.role : "System", createdAt: new Date().toISOString() });
  db.activity = db.activity.slice(0, 300);
}
function seedDB() {
  var s = JSON.parse(JSON.stringify(window.CRM_SEED));
  s.ebBills = s.ebBills || []; s.vacating = s.vacating || []; s.activity = s.activity || [];
  return s;
}
async function initSettings() {
  var raw = localStorage.getItem(SET_KEY);
  if (raw) { settings = JSON.parse(raw); if (settings.ownerUsername === "springhomestay@gmail.com") { settings.ownerUsername = OWNER_USERNAME; saveSettings(); } return; }
  settings = { ownerUsername: OWNER_USERNAME, ownerPasswordHash: await sha256(DEFAULT_PASSWORD), mustChangePassword: true, family: [], loginHistory: [] };
  saveSettings();
}
function loadDB() {
  var raw = localStorage.getItem(DB_KEY);
  if (raw) { try { db = JSON.parse(raw); if (syncResidentPaymentStatuses()) saveDB(); return; } catch (e) { /* fall through to seed */ } }
  db = seedDB(); syncResidentPaymentStatuses(); saveDB();
}
function residentById(id) { return db.residents.find(function (r) { return r.id === id; }); }
function roomById(id) { return db.rooms.find(function (r) { return r.id === id; }); }
function roomLabelOf(res) { var rm = res && res.roomId != null ? roomById(res.roomId) : null; return rm ? rm.roomNumber : "Unassigned"; }
function adjustRoomBeds(roomId, delta) {
  /* Keep a room's occupied-bed count in step with a resident being added,
     moved, vacated or deleted. Capped at the room's total beds and never
     below zero; a Maintenance room keeps its status. */
  if (roomId == null || !delta) return;
  var rm = roomById(roomId); if (!rm) return;
  var next = (rm.occupiedBeds || 0) + delta;
  rm.occupiedBeds = Math.max(0, Math.min(next, Math.max(rm.totalBeds || 0, 0)));
  if (rm.status !== "Maintenance") rm.status = rm.occupiedBeds >= (rm.totalBeds || 0) && (rm.totalBeds || 0) > 0 ? "Full" : "Available";
}
function holdsBed(res) {
  /* A resident holds a bed right now if they have not vacated and they are
     a present resident (latest month) or were added manually in the CRM. */
  if (!res || res.occupancyStatus === "Vacated") return false;
  if (res.source === "manual") return true;
  return presentResidents().some(function (p) { return p.id === res.id; });
}
function availableMonths() { return Array.from(new Set(db.rent.map(function (r) { return r.month; }).concat(db.expenses.map(function (e) { return e.month; })))).sort(); }
function latestMonth() { var m = availableMonths(); return m.length ? m[m.length - 1] : ""; }
function presentResidents() {
  // Present = has a rent record in the latest month in the books, or was
  // added manually in the CRM and has not vacated. Everyone else is a past
  // tenant: kept for rent history / turnover, not listed as a resident.
  var m = latestMonth();
  if (!m) return db.residents.slice();
  var ids = new Set(db.rent.filter(function (r) { return r.month === m; }).map(function (r) { return r.residentId; }));
  return db.residents.filter(function (r) { return ids.has(r.id) || (r.source === "manual" && r.occupancyStatus !== "Vacated"); });
}
function syncResidentPaymentStatuses() {
  /* A resident's payment status follows their most recent rent record:
     if the newest record in the books says Paid, the profile says Paid.
     Residents with no rent record at all keep the status on their
     profile. Returns true when anything changed. This runs when the
     CRM loads, so data saved while an older copy had a stale profile
     status corrects itself on the next open — nobody who has paid
     stays showing Pending. */
  if (!db || !db.residents || !db.rent) return false;
  var changed = false;
  db.residents.forEach(function (res) {
    var latest = null;
    db.rent.forEach(function (r) { if (r.residentId === res.id && (!latest || r.month > latest.month)) latest = r; });
    if (latest && res.paymentStatus !== latest.paymentStatus) { res.paymentStatus = latest.paymentStatus; changed = true; }
  });
  return changed;
}

/* ---------- totals (single source of truth for Paid semantics) ---------- */
function ebPaidOf(r) {
  if (r.paymentStatus === "Paid") return r.ebAmount;
  var rentPart = r.totalDue - r.ebAmount;
  return Math.min(r.ebAmount, Math.max(0, r.amountPaid - rentPart));
}
function monthStats(month) {
  var rows = month ? db.rent.filter(function (r) { return r.month === month; }) : db.rent;
  var expected = rows.reduce(function (s, r) { return s + r.totalDue; }, 0);
  var collected = rows.reduce(function (s, r) { return s + r.amountPaid; }, 0);
  var ebBilled = rows.reduce(function (s, r) { return s + r.ebAmount; }, 0);
  var ebCollected = rows.reduce(function (s, r) { return s + ebPaidOf(r); }, 0);
  var exp = (month ? db.expenses.filter(function (e) { return e.month === month; }) : db.expenses).reduce(function (s, e) { return s + e.amount; }, 0)
    + (month ? db.groceries.filter(function (g) { return g.month === month; }) : db.groceries).reduce(function (s, g) { return s + g.price; }, 0);
  return { rows: rows, expected: expected, collected: collected, pending: Math.max(0, expected - collected),
    ebBilled: ebBilled, ebCollected: ebCollected, pendingEb: Math.max(0, ebBilled - ebCollected), expenses: exp, profit: collected - exp };
}
function refundFinal(r) { return Math.max(0, (r.securityDeposit || 0) - (r.outstandingDues || 0) - (r.damageCharges || 0) - (r.otherDeductions || 0)); }
function refundPending(r) { return Math.max(0, refundFinal(r) - (r.amountRefunded || 0)); }
function canEdit() { return session && session.role !== "Family Viewer"; }
function isOwner() { return session && session.role === "Owner"; }

/* ---------- modal & forms ---------- */
function openModal(html, wide) {
  var root = document.getElementById("modal-root");
  root.innerHTML = '<div class="modal-back" id="modal-back"><div class="modal' + (wide ? " wide" : "") + '">' + html + "</div></div>";
  document.getElementById("modal-back").addEventListener("mousedown", function (e) { if (e.target.id === "modal-back") closeModal(); });
}
function closeModal() { document.getElementById("modal-root").innerHTML = ""; }
function fieldHtml(f, val) {
  var v = val == null ? "" : val;
  if (f.type === "select") {
    return '<label class="f"><span>' + esc(f.label) + '</span><select class="input" name="' + f.name + '">' + f.options.map(function (o) { return '<option value="' + esc(o) + '"' + (String(v) === String(o) ? " selected" : "") + ">" + esc(o) + "</option>"; }).join("") + "</select></label>";
  }
  if (f.type === "textarea") return '<label class="f"><span>' + esc(f.label) + '</span><textarea class="input" name="' + f.name + '" rows="2">' + esc(v) + "</textarea></label>";
  return '<label class="f"><span>' + esc(f.label) + '</span><input class="input" name="' + f.name + '" type="' + (f.type || "text") + '" value="' + esc(v) + '"' + (f.step ? ' step="' + f.step + '"' : "") + " /></label>";
}
function formModal(title, fields, initial, onSave) {
  openModal("<h3>" + esc(title) + '</h3><form id="mform"><div class="grid grid-2">' +
    fields.map(function (f) { return fieldHtml(f, initial ? initial[f.name] : f.default); }).join("") +
    '</div><div class="row" style="margin-top:6px"><button type="button" class="btn ghost" onclick="closeModal()">Cancel</button><span class="spacer"></span><button type="submit" class="btn">Save</button></div></form>');
  document.getElementById("mform").addEventListener("submit", function (e) {
    e.preventDefault();
    var fd = new FormData(e.target), out = {};
    fields.forEach(function (f) { var raw = fd.get(f.name); out[f.name] = f.type === "number" ? (raw === "" || raw == null ? 0 : Number(raw)) : (raw == null ? "" : String(raw)); });
    if (onSave(out) === false) return; /* validation failed: keep the form open */
    closeModal();
  });
}
function confirmModal(title, text, onYes) {
  openModal("<h3>" + esc(title) + "</h3><p class='small'>" + esc(text) + '</p><div class="row"><button class="btn ghost" onclick="closeModal()">Cancel</button><span class="spacer"></span><button class="btn danger" id="confirm-yes">Yes, continue</button></div>');
  document.getElementById("confirm-yes").addEventListener("click", function () { closeModal(); onYes(); });
}
function revealInit() {
  var els = document.querySelectorAll(".scroll-reveal:not(.is-revealed)");
  if (instantReveal) { /* just saved something: show the result NOW, no animation wait */
    instantReveal = false;
    els.forEach(function (e) { e.classList.add("is-revealed"); });
    return;
  }
  if (typeof IntersectionObserver === "undefined") { els.forEach(function (e) { e.classList.add("is-revealed"); }); return; }
  var io = new IntersectionObserver(function (entries) { entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-revealed"); io.unobserve(en.target); } }); }, { threshold: 0.06, rootMargin: "0px 0px -24px 0px" });
  els.forEach(function (e) {
    /* Anything already on screen appears immediately; only below-fold
       sections wait for the scroll observer. */
    var r = e.getBoundingClientRect();
    if (r.top < window.innerHeight + 80 && r.bottom > -80) e.classList.add("is-revealed", "instant");
    else io.observe(e);
  });
}
function navigate(v) { view = v; document.querySelectorAll(".sidebar").forEach(function (s) { s.classList.remove("open"); }); renderApp(); window.scrollTo(0, 0); }

/* ---------- login ---------- */
function renderLogin(err) {
  document.getElementById("app").innerHTML =
    '<div class="login-wrap"><div class="login-card">' +
    '<img src="logo-tree.jpg" alt="SpringHomestays gold tree logo" />' +
    '<div class="font-display" style="font-size:26px;font-weight:700;color:var(--accent-deep)">Springhomestays</div>' +
    '<div style="letter-spacing:.25em;font-size:11px;font-weight:700;color:var(--gold)">MANAGEMENT</div>' +
    '<div class="gold-line"></div>' +
    '<p class="muted">Private owner CRM · Chennai · Since 2016<br/>Better Place to Call Home</p>' +
    (err ? '<p style="color:var(--danger);font-weight:600" class="small">' + esc(err) + "</p>" : "") +
    '<form id="login-form" style="text-align:left;margin-top:14px">' +
    '<label class="f"><span>Username</span><input class="input" name="username" autocomplete="username" placeholder="springhomestays@1" required /></label>' +
    '<label class="f"><span>Password</span><input class="input" name="password" type="password" autocomplete="current-password" required /></label>' +
    '<button class="btn" style="width:100%;justify-content:center" type="submit">Sign in</button></form>' +
    '<p class="muted" style="margin-top:14px">Authorised family members only. No public registration.</p>' +
    "</div></div>";
  document.getElementById("login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    try { await attemptLogin(e.target); }
    catch (err) { renderLogin("Sign-in could not be completed in this browser. Please try again."); }
  });
}
async function attemptLogin(form) {
    var fd = new FormData(form);
    var user = String(fd.get("username") || "").trim(), pass = String(fd.get("password") || "");
    var hash = await sha256(pass);
    var acct = null;
    if (user.toLowerCase() === settings.ownerUsername.toLowerCase() && hash === settings.ownerPasswordHash) acct = { role: "Owner", name: "Owner" };
    else { var fam = settings.family.find(function (f) { return f.username.toLowerCase() === user.toLowerCase() && f.passwordHash === hash && f.active !== false; }); if (fam) acct = { role: fam.role, name: fam.name || fam.username }; }
    if (!acct) { renderLogin("Username or password is incorrect."); return; }
    session = { role: acct.role, name: acct.name, username: user };
    sessionStorage.setItem(SES_KEY, JSON.stringify(session));
    settings.loginHistory.unshift({ username: user, role: acct.role, at: new Date().toISOString() });
    settings.loginHistory = settings.loginHistory.slice(0, 50); saveSettings();
    logActivity("login", "session", user, "Signed in as " + acct.role); saveDB();
    /* Sign-in always opens the Dashboard. If the initial password is
       still in use, the gold strip at the top of the Dashboard asks
       for the change — it no longer sends the owner to Settings
       instead of the Dashboard. */
    view = "dashboard";
    startIdleTimer();
    renderApp(true);
    toast("Signed in — welcome to SpringHomestays.");
}
function signOut() { session = null; sessionStorage.removeItem(SES_KEY); renderLogin(); }
var idleTimerStarted = false;
function startIdleTimer() {
  if (idleTimerStarted) return;
  idleTimerStarted = true;
  var last = Date.now();
  ["click", "keydown", "touchstart"].forEach(function (ev) { window.addEventListener(ev, function () { last = Date.now(); }, { passive: true }); });
  setInterval(function () { if (session && Date.now() - last > 30 * 60 * 1000) { signOut(); toast("Signed out after 30 minutes of inactivity."); } }, 60000);
}

/* ---------- shell ---------- */
var NAV = [
  ["dashboard", "🏠 Dashboard"], ["residents", "👥 Residents"], ["rooms", "🛏 Rooms"], ["rent", "₹ Rent"],
  ["eb", "⚡ EB Bills"], ["refunds", "🧾 Refunds"], ["vacating", "📅 Vacating"], ["expenses", "💼 Expenses"],
  ["groceries", "🛒 Groceries"], ["finance", "📊 Finance"], ["reports", "📁 Reports & Data"], ["settings", "⚙ Access & Settings"]
];
function renderApp(forceShell) {
  if (!session) { renderLogin(); return; }
  /* Fast path: the shell (sidebar, topbar, search) is already on screen,
     so a save/filter change re-renders ONLY the content area. That is
     what makes edits appear instantly instead of rebuilding the page. */
  if (!forceShell && document.getElementById("content") && document.getElementById("sidebar")) { renderContent(); return; }
  buildShell();
  renderContent();
}
function buildShell() {
  var app = document.getElementById("app");
  app.innerHTML =
    '<div class="shell"><aside class="sidebar" id="sidebar"><div class="brand"><img src="logo-tree.jpg" alt="SpringHomestays gold tree logo" />' +
    '<div class="font-display" style="font-size:20px;font-weight:700">Springhomestays</div><div style="letter-spacing:.25em;font-size:10px;font-weight:700;color:var(--gold)">MANAGEMENT</div></div>' +
    "<nav>" + NAV.map(function (n) { return '<button data-nav="' + n[0] + '" class="' + (view === n[0] ? "active" : "") + '">' + n[1] + "</button>"; }).join("") + "</nav>" +
    '<div class="foot">Since 2016 · Chennai<br/><em>Better Place to Call Home</em><br/><br/><button class="btn ghost small" id="signout">Sign out (' + esc(session.name) + ')</button><div style="margin-top:6px">Signed in as ' + esc(session.role) + "</div></div></aside>" +
    '<div class="main"><header class="topbar"><button class="btn ghost small hamb" id="hamb">☰</button>' +
    '<div class="search-wrap"><span style="position:absolute;left:12px;top:10px;color:var(--dim)">🔍</span><input id="global-search" placeholder="Search residents, rooms, payments, refunds…" autocomplete="off" /><div id="search-box"></div></div>' +
    '<span class="badge b-gold">' + esc(session.role) + "</span></header>" +
    (settings.mustChangePassword && session.role === "Owner" && view !== "settings" ? '<button class="warn-strip" id="pw-warn">You are using the initial setup password — tap here to change it now.</button>' : "") +
    '<main class="content" id="content"></main></div></div>';
  document.querySelectorAll("[data-nav]").forEach(function (b) { b.addEventListener("click", function () { navigate(b.getAttribute("data-nav")); }); });
  document.getElementById("signout").addEventListener("click", signOut);
  document.getElementById("hamb").addEventListener("click", function () { document.getElementById("sidebar").classList.toggle("open"); });
  var warn = document.getElementById("pw-warn"); if (warn) warn.addEventListener("click", function () { navigate("settings"); });
  var gs = document.getElementById("global-search");
  gs.addEventListener("input", function () { renderSearch(gs.value); });
  gs.addEventListener("blur", function () { setTimeout(function () { document.getElementById("search-box").innerHTML = ""; }, 200); });
}
function renderContent() {
  var content = document.getElementById("content");
  if (!content) { buildShell(); content = document.getElementById("content"); }
  /* Keep the sidebar highlight and the password warning in step without
     rebuilding the shell. */
  document.querySelectorAll("[data-nav]").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-nav") === view); });
  var warn = document.getElementById("pw-warn");
  var showWarn = settings && settings.mustChangePassword && session && session.role === "Owner" && view !== "settings";
  if (warn && !showWarn) warn.remove();
  var renderers = { dashboard: renderDashboard, residents: renderResidents, rooms: renderRooms, rent: renderRent, eb: renderEb, refunds: renderRefunds, vacating: renderVacating, expenses: renderExpenses, groceries: renderGroceries, finance: renderFinance, reports: renderReports, settings: renderSettings };
  content.innerHTML = "";
  var div = document.createElement("div"); div.className = "rise-in"; content.appendChild(div);
  (renderers[view] || renderDashboard)(div);
  revealInit();
}
function renderSearch(q) {
  var box = document.getElementById("search-box");
  q = q.trim().toLowerCase(); if (q.length < 2) { box.innerHTML = ""; return; }
  var out = [];
  db.residents.forEach(function (r) { if ((r.fullName + " " + (r.phone || "") + " " + r.residentCode).toLowerCase().includes(q)) out.push({ label: r.fullName, sub: "resident · " + roomLabelOf(r) + " · " + (r.phone || ""), go: "residents" }); });
  db.rooms.forEach(function (r) { if (r.roomNumber.toLowerCase().includes(q)) out.push({ label: r.roomNumber, sub: "room · " + r.occupiedBeds + "/" + r.totalBeds + " beds occupied", go: "rooms" }); });
  db.refunds.forEach(function (r) { if ((r.residentName + " " + (r.phone || "")).toLowerCase().includes(q)) out.push({ label: r.residentName, sub: "refund · " + r.status + " · " + inr(refundFinal(r)), go: "refunds" }); });
  db.rent.forEach(function (r) { var res = residentById(r.residentId); if (res && (res.fullName + " " + (r.transactionRef || "")).toLowerCase().includes(q)) out.push({ label: res.fullName, sub: "rent · " + monthLabel(r.month) + " · " + inr(r.totalDue) + " · " + r.paymentStatus, go: "rent" }); });
  box.innerHTML = out.length ? '<div class="search-results">' + out.slice(0, 10).map(function (o, i) { return '<button data-go="' + o.go + '"><strong>' + esc(o.label) + '</strong><br/><span class="muted">' + esc(o.sub) + "</span></button>"; }).join("") + "</div>" : '<div class="search-results"><p class="muted" style="padding:10px 16px">No matches found.</p></div>';
  box.querySelectorAll("[data-go]").forEach(function (b) { b.addEventListener("mousedown", function () { navigate(b.getAttribute("data-go")); }); });
}
function statCard(label, value, sub, accent) {
  return '<div class="card stat' + (accent ? " accent" : "") + '"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + '</div>' + (sub ? '<div class="sub">' + esc(sub) + "</div>" : "") + "</div>";
}
function monthOptions(sel, allLabel) {
  var months = availableMonths();
  return (allLabel ? '<option value="">' + allLabel + "</option>" : "") + months.map(function (m) { return '<option value="' + m + '"' + (m === sel ? " selected" : "") + ">" + monthLabel(m) + "</option>"; }).join("");
}
function bind(el, id, fn) { var n = el.querySelector("#" + id); if (n) n.addEventListener("click", fn); return n; }
function onChange(el, id, fn) { var n = el.querySelector("#" + id); if (n) n.addEventListener("change", function () { fn(n.value); }); }
function openMonthReport(m) {
  /* Monthly chart -> report: the tapped month becomes the Finance
     Monthly Report month, and Finance opens scrolled to it. */
  filters.finMonth = m;
  view = "finance";
  renderApp();
  setTimeout(function () { var t = document.getElementById("month-report"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80);
}

/* ---------- Dashboard ---------- */
function renderDashboard(el) {
  var month = filters.dashMonth || latestMonth();
  var s = monthStats(month);
  var monthResidents = new Set(s.rows.map(function (r) { return r.residentId; }));
  var unbilled = db.residents.filter(function (r) { return r.source === "manual" && r.occupancyStatus !== "Vacated" && !monthResidents.has(r.id); });
  var totalResidents = monthResidents.size + unbilled.length;
  var totalBeds = db.rooms.reduce(function (a, r) { return a + r.totalBeds; }, 0);
  var occBeds = db.rooms.reduce(function (a, r) { return a + r.occupiedBeds; }, 0);
  var resBeds = db.rooms.reduce(function (a, r) { return a + (r.reservedBeds || 0); }, 0);
  var maintBeds = db.rooms.reduce(function (a, r) { return a + (r.maintenanceBeds || 0); }, 0);
  var availBeds = Math.max(0, totalBeds - occBeds - resBeds - maintBeds);
  var occupancy = totalBeds ? Math.round(occBeds / totalBeds * 100) : 0;
  var openRefunds = db.refunds.filter(function (r) { return r.status !== "Refunded" && r.status !== "Cancelled"; });
  var refundsMonth = db.refunds.filter(function (r) { return r.sourceMonth === month || (r.vacatingDate || "").startsWith(month) || (r.refundPaymentDate || "").startsWith(month); });
  var refundsDoneMonth = db.refunds.filter(function (r) { return r.status === "Refunded" && (r.refundPaymentDate || "").startsWith(month); }).length;
  var upcoming = db.vacating.filter(function (n) { return n.status !== "Vacated" && n.status !== "Cancelled Notice"; }).sort(function (a, b) { return a.expectedVacatingDate < b.expectedVacatingDate ? -1 : 1; });
  var pct = s.expected ? Math.round(s.collected / s.expected * 100) : 0;
  var series = availableMonths().map(function (m) { var ms = monthStats(m); return { month: m, revenue: ms.collected, expenses: ms.expenses }; });
  var maxV = Math.max.apply(null, series.map(function (x) { return Math.max(x.revenue, x.expenses); }).concat([1]));
  var breakdown = {};
  db.expenses.filter(function (e) { return e.month === month; }).forEach(function (e) { breakdown[e.category] = (breakdown[e.category] || 0) + e.amount; });
  var groc = db.groceries.filter(function (g) { return g.month === month; }).reduce(function (a, g) { return a + g.price; }, 0);
  if (groc > 0) breakdown["Grocery"] = (breakdown["Grocery"] || 0) + groc;
  var bd = Object.keys(breakdown).map(function (k) { return { category: k, amount: breakdown[k] }; }).sort(function (a, b) { return b.amount - a.amount; });
  var bdMax = Math.max.apply(null, bd.map(function (x) { return x.amount; }).concat([1]));
  el.innerHTML =
    '<div class="row"><div><h2 class="title">' + esc(greetingNow() + ", " + (session ? session.name : "Owner")) + '</h2><p class="muted">Here\'s what\'s happening at SpringHomestays in ' + esc(monthLabel(month)) + '.</p></div><span class="spacer"></span>' +
    '<label class="small">Month <select class="filter" id="dash-month">' + monthOptions(month) + "</select></label></div>" +
    '<div class="scroll-reveal grid grid-4" style="margin-top:14px">' +
    statCard("Total Residents", String(totalResidents), "Currently staying") +
    statCard("Occupancy Rate", occupancy + "%", occBeds + " of " + totalBeds + " beds") +
    statCard("Rent Collected", inr(s.collected), monthLabel(month)) +
    statCard("Pending EB", inr(s.pendingEb), "Electricity still to collect", true) +
    statCard("Available Beds", String(availBeds), resBeds + " reserved · " + maintBeds + " maintenance") +
    statCard("Pending Rent", inr(s.pending), "of " + inr(s.expected) + " expected", true) +
    statCard("Total Expenses", inr(s.expenses), monthLabel(month)) +
    statCard("Monthly Profit", inr(s.profit), "Collected rent − expenses") +
    statCard("Upcoming Vacating", String(upcoming.length), "Residents leaving soon") +
    statCard("Refunds This Month", inr(refundsMonth.reduce(function (a, r) { return a + refundFinal(r); }, 0)), refundsMonth.length + " records") +
    statCard("Pending Refunds", inr(openRefunds.reduce(function (a, r) { return a + refundPending(r); }, 0)), openRefunds.length + " refunds open", true) +
    statCard("Refunds Completed", String(refundsDoneMonth), "Completed this month") +
    "</div>" +
    '<div class="scroll-reveal grid grid-3" style="margin-top:12px"><div class="card" style="grid-column:span 2"><h3 class="font-display">Financial Overview — Revenue vs Expenses</h3>' +
    (series.length ? series.map(function (x) { return '<div class="month-bar" data-month="' + x.month + '" role="button" tabindex="0" title="Open the ' + esc(monthLabel(x.month)) + ' report in Finance"><div class="bar-row"><span style="width:64px">' + esc(monthLabel(x.month)) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.round(x.revenue / maxV * 100) + '%"></div></div><strong style="width:90px;text-align:right">' + inr(x.revenue) + '</strong></div><div class="bar-row"><span style="width:64px"></span><div class="bar-track"><div class="bar-fill gold" style="width:' + Math.round(x.expenses / maxV * 100) + '%"></div></div><span style="width:90px;text-align:right" class="muted">' + inr(x.expenses) + '</span></div></div>'; }).join("") : '<p class="muted">No financial data yet.</p>') +
    '<p class="muted">Green = revenue (collected rent) · Gold = expenses · <strong>Tap any month</strong> to open its full report — that month\'s overall collection, shown with the Last 6 Months and Last 1 Year collections.</p></div>' +
    '<div class="card"><h3 class="font-display">Upcoming Vacating Residents</h3>' +
    (upcoming.length ? upcoming.slice(0, 5).map(function (n) { var res = residentById(n.residentId); var d = daysUntil(n.expectedVacatingDate); return '<div style="padding:8px 0;border-bottom:1px solid var(--border)"><div class="row"><strong>' + esc(res ? res.fullName : "Unknown") + '</strong><span class="spacer"></span><span class="badge ' + (d <= 0 ? "b-notpaid" : d <= 7 ? "b-pending" : "b-paid") + '">' + (d < 0 ? (-d) + "d overdue" : d === 0 ? "Today" : d + " days left") + '</span></div><div class="muted">' + esc(res ? roomLabelOf(res) : "") + " · " + esc(res && res.phone || "") + " · Vacating " + fmtDate(n.expectedVacatingDate) + " · Expected refund " + inr(n.expectedRefund || 0) + "</div></div>"; }).join("") : '<p class="muted">No vacating notices recorded. Add one from the Vacating section.</p>') +
    '<button class="btn ghost small" id="go-vac">View all →</button></div></div>' +
    '<div class="scroll-reveal grid grid-3" style="margin-top:12px"><div class="card"><h3 class="font-display">Rent Collection</h3>' +
    '<div class="row"><span class="muted">Collected</span><span class="spacer"></span><strong>' + pct + '%</strong></div><div class="progress" style="margin:8px 0"><div style="width:' + pct + '%"></div></div>' +
    '<div class="bar-row"><span>Expected</span><span class="spacer"></span><strong>' + inr(s.expected) + '</strong></div>' +
    '<div class="bar-row"><span>Collected</span><span class="spacer"></span><strong style="color:var(--accent)">' + inr(s.collected) + '</strong></div>' +
    '<div class="bar-row"><span>Pending</span><span class="spacer"></span><strong style="color:var(--gold)">' + inr(s.pending) + '</strong></div>' +
    '<div class="bar-row"><span>EB billed</span><span class="spacer"></span><strong>' + inr(s.ebBilled) + '</strong></div>' +
    '<div class="bar-row"><span>EB collected</span><span class="spacer"></span><strong style="color:var(--accent)">' + inr(s.ebCollected) + '</strong></div>' +
    '<div class="bar-row"><span>EB pending</span><span class="spacer"></span><strong style="color:var(--gold)">' + inr(s.pendingEb) + '</strong></div>' +
    '<hr style="border-color:var(--border)"/><h4>Room Occupancy</h4>' +
    '<div class="bar-row"><span>Occupied beds</span><span class="spacer"></span><strong>' + occBeds + '</strong></div>' +
    '<div class="bar-row"><span>Available beds</span><span class="spacer"></span><strong>' + availBeds + '</strong></div>' +
    '<div class="bar-row"><span>Reserved beds</span><span class="spacer"></span><strong>' + resBeds + '</strong></div>' +
    '<div class="bar-row"><span>Maintenance beds</span><span class="spacer"></span><strong>' + maintBeds + "</strong></div></div>" +
    '<div class="card"><h3 class="font-display">Expense Breakdown</h3>' + (bd.length ? bd.map(function (x) { return '<div class="bar-row"><span style="width:110px">' + esc(x.category) + '</span><div class="bar-track"><div class="bar-fill gold" style="width:' + Math.round(x.amount / bdMax * 100) + '%"></div></div><strong>' + inr(x.amount) + "</strong></div>"; }).join("") : '<p class="muted">No expenses recorded for this month.</p>') + "</div>" +
    '<div class="card"><h3 class="font-display">Recent Activity</h3>' + (db.activity.length ? db.activity.slice(0, 8).map(function (a) { return '<div style="padding:6px 0;border-bottom:1px solid #e3ddcb66"><strong class="small">' + esc(a.entityLabel || a.action) + '</strong><div class="muted">' + esc(a.detail || "") + " · " + esc(a.actorRole || "") + " · " + fmtDate(a.createdAt) + "</div></div>"; }).join("") : '<p class="muted">No activity recorded yet.</p>') + "</div></div>";
  onChange(el, "dash-month", function (v) { filters.dashMonth = v; renderApp(); });
  bind(el, "go-vac", function () { navigate("vacating"); });
  el.querySelectorAll(".month-bar").forEach(function (b) {
    b.addEventListener("click", function () { openMonthReport(b.getAttribute("data-month")); });
    b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMonthReport(b.getAttribute("data-month")); } });
  });
}

/* ---------- Residents ---------- */
var RES_FIELDS = [
  { name: "fullName", label: "Full name" }, { name: "phone", label: "Phone" }, { name: "altPhone", label: "Alt phone" },
  { name: "parentContact", label: "Parent contact" }, { name: "emergencyContact", label: "Emergency contact" }, { name: "email", label: "Email" },
  { name: "joiningDate", label: "Joining date (YYYY-MM-DD)" }, { name: "roomId", label: "Room", type: "select", options: [] },
  { name: "bedNumber", label: "Bed number" }, { name: "sharingType", label: "Sharing type", type: "select", options: ["2 Sharing", "3 Sharing", "4 Sharing", "5 Sharing", ""] },
  { name: "acType", label: "AC type", type: "select", options: ["AC", "Non-AC"] },
  { name: "monthlyRent", label: "Monthly rent (₹)", type: "number" }, { name: "maintenance", label: "Maintenance (₹)", type: "number" },
  { name: "securityDeposit", label: "Security deposit (₹)", type: "number" },
  { name: "paymentStatus", label: "Payment status", type: "select", options: ["Paid", "Partially Paid", "Pending", "Overdue", "Not Paid"] },
  { name: "occupancyStatus", label: "Occupancy status", type: "select", options: ["Active", "Notice Period", "Vacated"] },
  { name: "documentsNote", label: "Documents note" }, { name: "remarks", label: "Remarks", type: "textarea" }
];
function resFields() { var f = JSON.parse(JSON.stringify(RES_FIELDS)); f.forEach(function (x) { if (x.name === "roomId") x.options = [""].concat(db.rooms.map(function (r) { return String(r.id); })); }); return f; }
function renderResidents(el) {
  var q = filters.resSearch.toLowerCase(), st = filters.resStatus;
  var list = presentResidents().filter(function (r) { return (!q || (r.fullName + " " + (r.phone || "") + " " + r.residentCode + " " + roomLabelOf(r)).toLowerCase().includes(q)) && (!st || r.occupancyStatus === st); });
  el.innerHTML = '<div class="row"><h2 class="title">Residents</h2><span class="spacer"></span>' + (canEdit() ? '<button class="btn" id="res-add">+ Add resident</button>' : "") + "</div>" +
    '<p class="muted" style="margin:8px 0 0">Present residents only — the tenants in <strong>' + esc(monthLabel(latestMonth())) + '</strong>, the latest month in your Excel. When you import a newer month, this list updates to that month automatically. Tenants from earlier months are not shown here, but their rent still counts in Rent, Finance and the turnover history. The Payment status on each profile follows that resident\'s most recent rent record — mark a payment Paid in Rent, or import a workbook where they have paid, and the profile shows Paid at once, never a stale Pending.</p>' +
    '<div class="row" style="margin:12px 0"><input class="input" style="max-width:320px" id="res-q" placeholder="Search name, phone, room…" value="' + esc(filters.resSearch) + '" />' +
    '<select class="filter" id="res-st"><option value="">All statuses</option>' + ["Active", "Notice Period", "Vacated"].map(function (s) { return '<option' + (st === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + '</select><span class="muted">' + list.length + " present residents</span></div>" +
    '<div class="scroll-reveal table-wrap"><table><thead><tr><th>Name</th><th>Phone</th><th>Room</th><th>Sharing</th><th>Rent</th><th>Deposit</th><th>Payment</th><th>Status</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function (r) { return "<tr><td><strong>" + esc(r.fullName) + '</strong><br/><span class="muted">' + esc(r.residentCode) + " · joined " + fmtDate(r.joiningDate) + "</span></td><td>" + esc(r.phone || "—") + "</td><td>" + esc(roomLabelOf(r)) + "</td><td>" + esc(r.sharingType || "—") + " · " + esc(r.acType || "") + "</td><td>" + inr(r.monthlyRent) + "</td><td>" + inr(r.securityDeposit) + "</td><td>" + badge(r.paymentStatus) + "</td><td>" + badge(r.occupancyStatus) + '</td><td><button class="btn ghost small" data-profile="' + r.id + '">Profile</button></td></tr>'; }).join("") : '<tr><td colspan="9" class="muted" style="text-align:center;padding:24px">No residents match.</td></tr>') +
    "</tbody></table></div>";
  var resQT = null;
  el.querySelector("#res-q").addEventListener("input", function (e) {
    var v = e.target.value;
    clearTimeout(resQT);
    resQT = setTimeout(function () {
      filters.resSearch = v; instantReveal = true; renderApp();
      var n = document.querySelector("#res-q"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    }, 120);
  });
  onChange(el, "res-st", function (v) { filters.resStatus = v; renderApp(); });
  if (canEdit()) bind(el, "res-add", function () { residentForm(null); });
  el.querySelectorAll("[data-profile]").forEach(function (b) { b.addEventListener("click", function () { residentProfile(+b.getAttribute("data-profile")); }); });
}
function residentForm(r) {
  var init = r ? Object.assign({}, r, { roomId: r.roomId != null ? String(r.roomId) : "" }) : { paymentStatus: "Pending", occupancyStatus: "Active", acType: "AC", joiningDate: todayISO() };
  var wasHolding = r ? holdsBed(r) : false;
  var oldRoomId = r ? r.roomId : null;
  formModal(r ? "Edit resident" : "Add resident", resFields(), init, function (out) {
    out.roomId = out.roomId === "" ? null : Number(out.roomId);
    var saved, note = "";
    if (r) { Object.assign(r, out); saved = r; logActivity("edit", "resident", r.fullName, "Resident updated"); }
    else { saved = Object.assign({ id: nextId("residents"), residentCode: "SH-" + String(nextId("residents")).padStart(3, "0"), source: "manual" }, out); db.residents.push(saved); logActivity("add", "resident", saved.fullName, "Resident added"); }
    /* Instant room sync: the resident's name and the room's occupied-bed
       count change in Rooms at the same moment this form saves. */
    var nowHolding = holdsBed(saved);
    if (wasHolding && (!nowHolding || oldRoomId !== saved.roomId)) adjustRoomBeds(oldRoomId, -1);
    if (nowHolding && (!wasHolding || oldRoomId !== saved.roomId)) {
      var rmBefore = roomById(saved.roomId);
      if (rmBefore && (rmBefore.occupiedBeds || 0) >= (rmBefore.totalBeds || 0)) {
        /* The room is full but the owner is placing a resident in it, so
           the room gains the bed they are taking: total and occupied both
           go up by one and the change is visible in Rooms at once. */
        rmBefore.totalBeds = (rmBefore.totalBeds || 0) + 1;
        note = " Note: " + rmBefore.roomNumber + " was full, so one bed was added to it — it now has " + rmBefore.totalBeds + " beds.";
      }
      adjustRoomBeds(saved.roomId, 1);
    }
    syncResidentPaymentStatuses();
    saveDB(); instantReveal = true; renderApp();
    var rmNow = roomById(saved.roomId);
    toast(r ? "Resident updated — Rooms is up to date." + note : "Resident added — " + saved.fullName + " now shows in Rooms" + (rmNow ? " under " + rmNow.roomNumber : "") + "." + note);
  });
  wireResidentRoomPicker();
}
function wireResidentRoomPicker() {
  /* Room picker inside the resident form: rooms are labelled with their
     sharing, AC type and free beds. Choosing a sharing type (e.g.
     4 Sharing) puts the matching rooms first and selects the first one
     with a free bed; choosing a room fills in its sharing and AC type.
     That is what places a new resident in the right room immediately. */
  var roomSel = document.querySelector('select[name="roomId"]');
  var shareSel = document.querySelector('select[name="sharingType"]');
  var acSel = document.querySelector('select[name="acType"]');
  if (!roomSel) return;
  function freeOf(rm) { return Math.max(0, (rm.totalBeds || 0) - (rm.occupiedBeds || 0) - (rm.reservedBeds || 0) - (rm.maintenanceBeds || 0)); }
  function labelOf(rm) { var f = freeOf(rm); return rm.roomNumber + " — " + (rm.sharingType || "Sharing not set") + " · " + (rm.acType || "") + " · " + (f > 0 ? f + " bed" + (f === 1 ? "" : "s") + " free" : "Full"); }
  function fillRooms(preferSharing, keepValue) {
    var rooms = db.rooms.slice().sort(function (a, b) {
      var am = preferSharing && a.sharingType === preferSharing ? 0 : 1;
      var bm = preferSharing && b.sharingType === preferSharing ? 0 : 1;
      if (am !== bm) return am - bm;
      return freeOf(b) - freeOf(a);
    });
    roomSel.innerHTML = '<option value="">— Choose a room —</option>' + rooms.map(function (rm) { return '<option value="' + rm.id + '">' + esc(labelOf(rm)) + "</option>"; }).join("");
    roomSel.value = rooms.some(function (rm) { return String(rm.id) === String(keepValue); }) ? String(keepValue) : "";
  }
  function syncFromRoom() {
    var rm = roomById(+roomSel.value); if (!rm) return;
    if (shareSel && rm.sharingType) shareSel.value = rm.sharingType;
    if (acSel && rm.acType) acSel.value = rm.acType;
  }
  fillRooms(shareSel ? shareSel.value : "", roomSel.value);
  if (shareSel) shareSel.addEventListener("change", function () {
    var want = shareSel.value;
    fillRooms(want, roomSel.value);
    var cur = roomById(+roomSel.value);
    if (want && (!cur || cur.sharingType !== want)) {
      var matches = db.rooms.filter(function (rm) { return rm.sharingType === want; }).sort(function (a, b) { return freeOf(b) - freeOf(a); });
      if (matches.length) { roomSel.value = String(matches[0].id); syncFromRoom(); }
    }
  });
  roomSel.addEventListener("change", syncFromRoom);
}
function residentProfile(id) {
  var r = residentById(id); if (!r) return;
  var history = db.rent.filter(function (x) { return x.residentId === id; }).sort(function (a, b) { return a.month < b.month ? 1 : -1; });
  var vac = db.vacating.filter(function (n) { return n.residentId === id; });
  openModal("<h3>" + esc(r.fullName) + ' <span class="muted" style="font-size:14px">' + esc(r.residentCode) + "</span></h3>" +
    '<div class="grid grid-2 small">' +
    [["Phone", r.phone], ["Alt phone", r.altPhone], ["Parent", r.parentContact], ["Emergency", r.emergencyContact], ["Email", r.email], ["Joined", fmtDate(r.joiningDate)], ["Room", roomLabelOf(r)], ["Bed", r.bedNumber], ["Sharing", (r.sharingType || "") + " · " + (r.acType || "")], ["Monthly rent", inr(r.monthlyRent)], ["Maintenance", inr(r.maintenance)], ["Security deposit", inr(r.securityDeposit)], ["Payment", r.paymentStatus], ["Occupancy", r.occupancyStatus], ["Documents", r.documentsNote]].map(function (p) { return "<div><span class='muted'>" + p[0] + ":</span> <strong>" + esc(p[1] == null || p[1] === "" ? "—" : p[1]) + "</strong></div>"; }).join("") + "</div>" +
    '<h4>Remarks</h4><p class="small">' + esc(r.remarks || "No remarks.") + "</p>" +
    "<h4>Payment history</h4>" + (history.length ? '<div class="table-wrap"><table><thead><tr><th>Month</th><th>Rent</th><th>EB</th><th>Total</th><th>Paid</th><th>Pending</th><th>Status</th></tr></thead><tbody>' + history.map(function (h) { return "<tr><td>" + monthLabel(h.month) + "</td><td>" + inr(h.rentAmount) + "</td><td>" + inr(h.ebAmount) + "</td><td>" + inr(h.totalDue) + "</td><td>" + inr(h.amountPaid) + "</td><td>" + inr(Math.max(0, h.totalDue - h.amountPaid)) + "</td><td>" + badge(h.paymentStatus) + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="muted">No payments recorded.</p>') +
    (vac.length ? "<h4>Vacating notices</h4>" + vac.map(function (n) { return '<p class="small">' + fmtDate(n.expectedVacatingDate) + " · " + esc(n.status) + " · " + esc(n.reason || "") + "</p>"; }).join("") : "") +
    '<div class="row" style="margin-top:14px"><button class="btn ghost" onclick="closeModal()">Close</button><span class="spacer"></span>' +
    (canEdit() ? '<button class="btn gold" id="p-vac">Add vacating notice</button> <button class="btn" id="p-edit">Edit resident</button> <button class="btn danger" id="p-del">Delete</button>' : "") + "</div>", true);
  if (canEdit()) {
    bind(document, "p-edit", function () { residentForm(r); });
    bind(document, "p-vac", function () { vacatingForm(null, r); });
    bind(document, "p-del", function () { confirmModal("Delete resident?", "Delete " + r.fullName + " and their profile? Their rent records stay in the books.", function () { if (holdsBed(r)) adjustRoomBeds(r.roomId, -1); db.residents = db.residents.filter(function (x) { return x.id !== id; }); logActivity("delete", "resident", r.fullName, "Resident deleted"); saveDB(); instantReveal = true; renderApp(); toast("Resident deleted."); }); });
  }
}

/* ---------- Rooms ---------- */
function renderRooms(el) {
  var lm = latestMonth();
  /* Occupants are kept as {id, name} so a name edited here in Rooms
     always updates the right resident record, even when two residents
     share a name. */
  var occMap = {};
  function occPush(rid, res) {
    if (rid == null || !res) return;
    var arr = (occMap[rid] = occMap[rid] || []);
    if (!arr.some(function (o) { return o.id === res.id; })) arr.push({ id: res.id, name: res.fullName });
  }
  db.rent.filter(function (x) { return x.month === lm; }).forEach(function (rec) {
    var res = residentById(rec.residentId); if (!res) return;
    occPush(rec.roomId != null ? rec.roomId : res.roomId, res);
  });
  /* Residents added or moved in the CRM (who may not have a rent record
     in the latest month yet) show in their room straight away too. */
  presentResidents().forEach(function (res) {
    if (res.roomId == null || res.occupancyStatus === "Vacated") return;
    occPush(res.roomId, res);
  });
  el.innerHTML = '<div class="row"><h2 class="title">Rooms & Vacancy</h2><span class="spacer"></span>' + (canEdit() ? '<button class="btn" id="room-add">+ Add room</button>' : "") + "</div>" +
    '<p class="muted" style="margin:10px 0">Rooms & beds are taken from your latest Excel sheet (' + esc(monthLabel(lm)) + ') — a name in a room on that sheet shows below as that room\'s resident. When you import a newer workbook, rooms & beds update to that sheet automatically. Green = occupied · Gold = reserved · Grey = vacant · Red = maintenance. A resident you add or move in the CRM appears in their room below straight away, with the occupied-bed count updated at the same time. Bed counts also update when residents are vacated or transferred. The beds and the resident names on each room card below are editable right here in Rooms — change a name or the bed numbers in the card fields and tap Save, and it updates everywhere (Residents, Rent, Dashboard) at once.</p>' +
    '<div class="scroll-reveal grid grid-3">' + db.rooms.map(function (r) {
      var avail = Math.max(0, r.totalBeds - r.occupiedBeds - (r.reservedBeds || 0) - (r.maintenanceBeds || 0));
      var dots = "";
      for (var i = 0; i < r.totalBeds; i++) { var c = i < r.occupiedBeds ? "#065f46" : i < r.occupiedBeds + (r.reservedBeds || 0) ? "#d97706" : i < r.occupiedBeds + (r.reservedBeds || 0) + (r.maintenanceBeds || 0) ? "#b91c1c" : "#cbd5e1"; dots += '<span style="display:inline-block;width:16px;height:16px;border-radius:5px;background:' + c + ';margin:2px"></span>'; }
      var occ = occMap[r.id] || [];
      var occHtml = occ.length ? (canEdit()
        ? occ.map(function (o) { return '<div class="room-name-row"><input class="input room-name-input" data-res-name="' + o.id + '" value="' + esc(o.name) + '" aria-label="Resident name" /><button type="button" class="btn gold small" data-res-save="' + o.id + '">Save name</button></div>'; }).join("")
        : occ.map(function (o) { return "<strong>" + esc(o.name) + "</strong>"; }).join(", "))
        : '<span class="muted">No resident — all beds vacant</span>';
      var bedHtml = canEdit() ? '<div class="bed-edit" data-bed-edit="' + r.id + '"><label>Total beds<input type="number" min="0" step="1" data-bed="totalBeds" value="' + (r.totalBeds || 0) + '" /></label><label>Occupied<input type="number" min="0" step="1" data-bed="occupiedBeds" value="' + (r.occupiedBeds || 0) + '" /></label><label>Reserved<input type="number" min="0" step="1" data-bed="reservedBeds" value="' + (r.reservedBeds || 0) + '" /></label><label>Maintenance<input type="number" min="0" step="1" data-bed="maintenanceBeds" value="' + (r.maintenanceBeds || 0) + '" /></label><button type="button" class="btn small" data-bed-save="' + r.id + '">Save beds</button></div>' : "";
      return '<div class="card"><div class="row"><strong class="font-display" style="font-size:17px">' + esc(r.roomNumber) + '</strong><span class="spacer"></span>' + badge(r.status) + '</div><div class="muted">' + esc(r.block || "") + " · " + esc(r.sharingType || "") + " · " + esc(r.acType || "") + '</div><div style="margin:8px 0">' + dots + '</div><div class="small">Occupied <strong>' + r.occupiedBeds + "</strong> · Vacant <strong>" + avail + "</strong> · Reserved <strong>" + (r.reservedBeds || 0) + "</strong> · Maintenance <strong>" + (r.maintenanceBeds || 0) + '</strong></div>' +
      '<div class="small" style="margin-top:6px"><span class="muted">In this room (' + esc(monthLabel(lm)) + ')' + (canEdit() ? " — names editable here:" : ":") + '</span><div style="margin-top:4px">' + occHtml + "</div></div>" + bedHtml + (canEdit() ? '<div class="row" style="margin-top:8px"><button class="btn ghost small" data-roomedit="' + r.id + '">Edit room details</button><button class="btn danger small" data-roomdel="' + r.id + '">Delete room</button></div>' : "") + "</div>";
    }).join("") + "</div>";
  if (canEdit()) {
    bind(el, "room-add", function () { roomForm(null); });
    el.querySelectorAll("[data-roomedit]").forEach(function (b) { b.addEventListener("click", function () { roomForm(roomById(+b.getAttribute("data-roomedit"))); }); });
    el.querySelectorAll("[data-roomdel]").forEach(function (b) { b.addEventListener("click", function () { deleteRoom(+b.getAttribute("data-roomdel")); }); });
    /* Inline editing in Rooms: resident names (button or Enter key) */
    el.querySelectorAll("[data-res-save]").forEach(function (b) { b.addEventListener("click", function () { saveRoomResidentName(el, +b.getAttribute("data-res-save")); }); });
    el.querySelectorAll(".room-name-input").forEach(function (inp) { inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); saveRoomResidentName(el, +inp.getAttribute("data-res-name")); } }); });
    /* Inline editing in Rooms: bed numbers */
    el.querySelectorAll("[data-bed-save]").forEach(function (b) { b.addEventListener("click", function () { saveRoomBeds(el, +b.getAttribute("data-bed-save")); }); });
  }
}
function saveRoomResidentName(el, id) {
  var inp = el.querySelector('[data-res-name="' + id + '"]'); if (!inp) return;
  var res = residentById(id); if (!res) { toast("That resident could not be found.", true); return; }
  var name = String(inp.value || "").trim().replace(/\s+/g, " ");
  if (!name) { toast("A resident name cannot be empty.", true); inp.focus(); return; }
  if (name === res.fullName) { toast("Name unchanged."); return; }
  var old = res.fullName;
  res.fullName = name;
  /* Refund records carry a copied resident name — keep them in step. */
  db.refunds.forEach(function (rf) { if (rf.residentId === id) rf.residentName = name; });
  logActivity("edit", "resident", name, "Name edited in Rooms: " + old + " \u2192 " + name);
  saveDB(); instantReveal = true; renderApp();
  toast("Name saved: " + old + " \u2192 " + name + " — updated in Residents, Rent and Rooms.");
}
function saveRoomBeds(el, id) {
  var box = el.querySelector('[data-bed-edit="' + id + '"]'); var rm = roomById(id);
  if (!box || !rm) { toast("That room could not be found.", true); return; }
  function num(f) { var n = box.querySelector('[data-bed="' + f + '"]'); var v = n ? parseInt(n.value, 10) : 0; return isNaN(v) || v < 0 ? 0 : v; }
  var total = num("totalBeds");
  var occ = Math.min(num("occupiedBeds"), total);
  var res = Math.min(num("reservedBeds"), Math.max(0, total - occ));
  var maint = Math.min(num("maintenanceBeds"), Math.max(0, total - occ - res));
  var clamped = occ !== num("occupiedBeds") || res !== num("reservedBeds") || maint !== num("maintenanceBeds");
  rm.totalBeds = total; rm.occupiedBeds = occ; rm.reservedBeds = res; rm.maintenanceBeds = maint;
  rm.sharingType = total + " Sharing";
  if (rm.status !== "Maintenance") rm.status = total > 0 && occ >= total ? "Full" : "Available";
  logActivity("edit", "room", rm.roomNumber, "Beds edited in Rooms: " + occ + " of " + total + " occupied");
  saveDB(); instantReveal = true; renderApp();
  toast("Beds saved for " + rm.roomNumber + ": " + occ + " of " + total + " occupied." + (clamped ? " Numbers were kept within the total beds." : ""));
}
function deleteRoom(id) {
  var r = roomById(id);
  if (!r) { toast("That room could not be found — please refresh and try again.", true); return; }
  // A room can only be deleted when it is genuinely empty: no present
  // resident assigned to it and no occupied or reserved beds. Otherwise
  // the delete is blocked with a clear reason, never silently ignored.
  var present = presentResidents().filter(function (res) { return res.roomId === id; });
  var names = present.map(function (res) { return res.fullName; });
  var blockedBeds = (r.occupiedBeds || 0) + (r.reservedBeds || 0);
  if (present.length || blockedBeds > 0) {
    openModal("<h3>Cannot delete this room yet</h3>" +
      "<p class='small'><strong>" + esc(r.roomNumber) + "</strong> is not empty: " +
      (blockedBeds > 0 ? blockedBeds + " bed(s) are still marked occupied / reserved" : "") +
      (blockedBeds > 0 && names.length ? " and " : "") +
      (names.length ? "these present residents are in it — <strong>" + esc(names.join(", ")) + "</strong>" : "") + ".</p>" +
      "<p class='small'>To delete it: move those residents to another room (Residents → Profile → Edit) or mark them vacated, then set Occupied and Reserved to 0 in the bed fields on this room's card and tap <strong>Save beds</strong>. Then tap <strong>Delete room</strong> again — it will delete straight away.</p>" +
      '<div class="row"><span class="spacer"></span><button class="btn" onclick="closeModal()">OK, understood</button></div>');
    toast("Room not deleted — it still has residents / occupied beds.", true);
    return;
  }
  confirmModal("Delete room?", "Delete " + r.roomNumber + " permanently? The room and its beds will be removed from Rooms, the Dashboard and the occupancy totals. Resident, rent and payment history records are not deleted.", function () {
    db.rooms = db.rooms.filter(function (x) { return x.id !== id; });
    logActivity("delete", "room", r.roomNumber, "Room deleted");
    saveDB(); instantReveal = true; renderApp(); toast("Room deleted: " + r.roomNumber);
  });
}
function roomForm(r) {
  /* Sharing options cover every size the workbook can produce (a room's
     sharing is its bed count), and the room's current value is always
     included — previously a room whose sharing was not 2–5 Sharing had
     its sharing silently reset to 2 Sharing on every edit. */
  var shareOpts = ["1 Sharing", "2 Sharing", "3 Sharing", "4 Sharing", "5 Sharing", "6 Sharing"];
  if (r && r.sharingType && shareOpts.indexOf(r.sharingType) === -1) shareOpts.unshift(r.sharingType);
  var fields = [
    { name: "roomNumber", label: "Room number / label" }, { name: "block", label: "Block" }, { name: "floor", label: "Floor" },
    { name: "sharingType", label: "Sharing type", type: "select", options: shareOpts },
    { name: "acType", label: "AC type", type: "select", options: ["AC", "Non-AC"] },
    { name: "totalBeds", label: "Total beds", type: "number" }, { name: "occupiedBeds", label: "Occupied beds", type: "number" },
    { name: "reservedBeds", label: "Reserved beds", type: "number" }, { name: "maintenanceBeds", label: "Maintenance beds", type: "number" },
    { name: "status", label: "Status", type: "select", options: ["Available", "Full", "Maintenance"] }
  ];
  formModal(r ? "Edit room" : "Add room", fields, r || { acType: "AC", sharingType: "4 Sharing", status: "Available", totalBeds: 4, occupiedBeds: 0, reservedBeds: 0, maintenanceBeds: 0 }, function (out) {
    out.roomNumber = String(out.roomNumber || "").trim();
    if (!out.roomNumber) { toast("Please enter a room number / label.", true); return false; }
    var dupKey = out.roomNumber.replace(/\s+/g, "").toUpperCase();
    var dup = db.rooms.find(function (x) { return x !== r && x.roomNumber.replace(/\s+/g, "").toUpperCase() === dupKey; });
    if (dup) { toast("A room called \"" + dup.roomNumber + "\" already exists — edit that room instead of saving a second one.", true); return false; }
    /* Bed numbers are kept consistent so the edit is always visible:
       occupied + reserved + maintenance can never exceed total beds. */
    out.totalBeds = Math.max(0, out.totalBeds || 0);
    var rawSum = (out.occupiedBeds || 0) + (out.reservedBeds || 0) + (out.maintenanceBeds || 0);
    var clamped = rawSum > out.totalBeds;
    out.occupiedBeds = Math.max(0, Math.min(out.occupiedBeds || 0, out.totalBeds));
    out.reservedBeds = Math.max(0, Math.min(out.reservedBeds || 0, out.totalBeds - out.occupiedBeds));
    out.maintenanceBeds = Math.max(0, Math.min(out.maintenanceBeds || 0, out.totalBeds - out.occupiedBeds - out.reservedBeds));
    if (r) { Object.assign(r, out); logActivity("edit", "room", r.roomNumber, "Room updated"); }
    else { var nr = Object.assign({ id: nextId("rooms"), source: "manual" }, out); db.rooms.push(nr); logActivity("add", "room", nr.roomNumber, "Room added"); }
    saveDB(); instantReveal = true; renderApp();
    toast("Room saved: " + out.roomNumber + " — " + out.occupiedBeds + " of " + out.totalBeds + " beds occupied, showing now." + (clamped ? " Bed numbers were adjusted to fit within the total beds." : ""));
  });
}

/* ---------- Rent ---------- */
function renderRent(el) {
  var list = db.rent.filter(function (r) {
    var res = residentById(r.residentId);
    return (!filters.rentMonth || r.month === filters.rentMonth) && (!filters.rentStatus || r.paymentStatus === filters.rentStatus) &&
      (!filters.rentSearch || ((res ? res.fullName + " " + (res.phone || "") : "") + " " + (r.transactionRef || "")).toLowerCase().includes(filters.rentSearch.toLowerCase()));
  }).sort(function (a, b) { return a.month < b.month ? 1 : -1; });
  var expected = list.reduce(function (s, r) { return s + r.totalDue; }, 0);
  var collected = list.reduce(function (s, r) { return s + r.amountPaid; }, 0);
  var np = list.filter(function (r) { return r.paymentStatus === "Not Paid"; });
  var npTotal = np.reduce(function (s, r) { return s + r.totalDue; }, 0);
  el.innerHTML = '<div class="row"><h2 class="title">Rent Management</h2><span class="spacer"></span>' + (canEdit() ? '<button class="btn" id="rent-add">+ Add payment</button>' : "") + "</div>" +
    '<div class="row" style="margin:12px 0"><select class="filter" id="rent-month">' + monthOptions(filters.rentMonth, "All months") + '</select>' +
    '<select class="filter" id="rent-status"><option value="">All statuses</option>' + ["Paid", "Partially Paid", "Pending", "Overdue", "Not Paid"].map(function (s) { return '<option' + (filters.rentStatus === s ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select>" +
    '<input class="input" style="max-width:280px" id="rent-q" placeholder="Search resident, phone, reference…" value="' + esc(filters.rentSearch) + '" /></div>' +
    '<div class="row small" style="margin-bottom:12px"><span>Expected: <strong>' + inr(expected) + '</strong></span><span>Collected: <strong style="color:var(--accent)">' + inr(collected) + '</strong></span><span>Pending: <strong style="color:var(--gold)">' + inr(Math.max(0, expected - collected)) + "</strong></span>" +
    (np.length ? '<span class="muted">Not paid (PAID = NO in workbook): <strong style="color:var(--danger)">' + inr(npTotal) + "</strong> across " + np.length + " record" + (np.length === 1 ? "" : "s") + " — counted in Pending above, ₹0 in Collected</span>" : "") + "</div>" +
    '<div class="scroll-reveal table-wrap"><table><thead><tr><th>Resident</th><th>Month</th><th>Room</th><th>Rent</th><th>EB</th><th>Total due</th><th>Paid</th><th>Pending</th><th>Status</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function (r) { var res = residentById(r.residentId); return "<tr><td><strong>" + esc(res ? res.fullName : "Unknown") + '</strong><br/><span class="muted">' + esc(res && res.phone || "") + "</span></td><td>" + monthLabel(r.month) + "</td><td>" + esc(res ? roomLabelOf(res) : "") + "</td><td>" + inr(r.rentAmount) + "</td><td>" + inr(r.ebAmount) + "</td><td>" + inr(r.totalDue) + "</td><td>" + inr(r.amountPaid) + "</td><td>" + inr(Math.max(0, r.totalDue - r.amountPaid)) + "</td><td>" + badge(r.paymentStatus) + '</td><td style="white-space:nowrap"><button class="btn ghost small" data-receipt="' + r.id + '">Receipt</button>' + (canEdit() ? ' <button class="btn ghost small" data-rentedit="' + r.id + '">Edit</button> <button class="btn ghost small" data-rentdel="' + r.id + '">Delete</button>' : "") + "</td></tr>"; }).join("") : '<tr><td colspan="10" class="muted" style="text-align:center;padding:24px">No rent records match. Import the workbook or add a payment.</td></tr>') +
    "</tbody></table></div>";
  onChange(el, "rent-month", function (v) { filters.rentMonth = v; renderApp(); });
  onChange(el, "rent-status", function (v) { filters.rentStatus = v; renderApp(); });
  var rentQT = null;
  el.querySelector("#rent-q").addEventListener("input", function (e) {
    var v = e.target.value;
    clearTimeout(rentQT);
    rentQT = setTimeout(function () {
      filters.rentSearch = v; instantReveal = true; renderApp();
      var n = document.querySelector("#rent-q"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    }, 120);
  });
  el.querySelectorAll("[data-receipt]").forEach(function (b) { b.addEventListener("click", function () { printReceipt(+b.getAttribute("data-receipt")); }); });
  if (canEdit()) {
    bind(el, "rent-add", function () { rentForm(null); });
    el.querySelectorAll("[data-rentedit]").forEach(function (b) { b.addEventListener("click", function () { rentForm(db.rent.find(function (x) { return x.id === +b.getAttribute("data-rentedit"); })); }); });
    el.querySelectorAll("[data-rentdel]").forEach(function (b) { b.addEventListener("click", function () { var r = db.rent.find(function (x) { return x.id === +b.getAttribute("data-rentdel"); }); confirmModal("Delete rent record?", "Delete this " + monthLabel(r.month) + " record of " + inr(r.totalDue) + "?", function () { db.rent = db.rent.filter(function (x) { return x.id !== r.id; }); syncResidentPaymentStatuses(); logActivity("delete", "rent", "#" + r.id, "Rent record deleted"); saveDB(); instantReveal = true; renderApp(); }); }); });
  }
}
function rentForm(r) {
  var fields = [
    { name: "residentId", label: "Resident", type: "select", options: db.residents.filter(function (x) { return x.occupancyStatus !== "Vacated"; }).map(function (x) { return String(x.id); }) },
    { name: "month", label: "Month (YYYY-MM)" }, { name: "rentAmount", label: "Rent (₹)", type: "number" }, { name: "ebAmount", label: "EB (₹)", type: "number" },
    { name: "maintenanceAmount", label: "Maintenance (₹)", type: "number" }, { name: "otherCharges", label: "Other charges (₹)", type: "number" },
    { name: "lateFine", label: "Late fine (₹)", type: "number" }, { name: "amountPaid", label: "Amount paid (₹)", type: "number" },
    { name: "paymentStatus", label: "Status", type: "select", options: ["Paid", "Partially Paid", "Pending", "Overdue", "Not Paid"] },
    { name: "paymentDate", label: "Payment date (YYYY-MM-DD)" }, { name: "paymentMethod", label: "Method", type: "select", options: ["UPI", "Cash", "Bank Transfer", ""] },
    { name: "transactionRef", label: "Transaction reference" }, { name: "remarks", label: "Remarks", type: "textarea" }
  ];
  var init = r ? Object.assign({}, r, { residentId: String(r.residentId) }) : { month: latestMonth(), paymentStatus: "Paid", paymentMethod: "UPI", paymentDate: todayISO() };
  formModal(r ? "Edit rent record" : "Add rent payment", fields, init, function (out) {
    out.residentId = Number(out.residentId);
    out.totalDue = out.rentAmount + out.ebAmount + out.maintenanceAmount + out.otherCharges + out.lateFine;
    if (out.paymentStatus === "Paid") out.amountPaid = out.totalDue;
    if (out.paymentStatus === "Not Paid" || out.paymentStatus === "Pending") out.amountPaid = 0;
    if (r) { Object.assign(r, out); logActivity("edit", "rent", "#" + r.id, "Rent record updated"); }
    else { var nr = Object.assign({ id: nextId("rent"), source: "manual", maintenanceDue: null }, out); db.rent.push(nr); logActivity("add", "rent", (residentById(nr.residentId) || {}).fullName || "", "Rent payment added for " + monthLabel(nr.month)); }
    syncResidentPaymentStatuses();
    saveDB(); instantReveal = true; renderApp(); toast("Rent record saved — the resident's profile status is up to date.");
  });
  var sel = document.querySelector('select[name="residentId"]');
  if (sel) Array.from(sel.options).forEach(function (o) { var res = residentById(+o.value); if (res) o.textContent = res.fullName + " · " + roomLabelOf(res); });
}
function printReceipt(id) {
  var r = db.rent.find(function (x) { return x.id === id; }); if (!r) return;
  var res = residentById(r.residentId);
  var old = document.getElementById("print-area"); if (old) old.remove();
  var div = document.createElement("div"); div.id = "print-area";
  div.innerHTML = '<div style="max-width:520px;margin:0 auto;font-family:Georgia,serif"><h2 style="color:#043f2e">SpringHomestays Management</h2><p>Chennai · Since 2016 · Better Place to Call Home</p><hr/>' +
    "<h3>Rent Receipt — " + monthLabel(r.month) + "</h3>" +
    [["Resident", res ? res.fullName : ""], ["Phone", res ? res.phone : ""], ["Room", res ? roomLabelOf(res) : ""], ["Rent", inr(r.rentAmount)], ["EB bill", inr(r.ebAmount)], ["Maintenance", inr(r.maintenanceAmount)], ["Other charges", inr(r.otherCharges)], ["Late fine", inr(r.lateFine)], ["Total due", inr(r.totalDue)], ["Amount paid", inr(r.amountPaid)], ["Pending balance", inr(Math.max(0, r.totalDue - r.amountPaid))], ["Status", r.paymentStatus], ["Payment date", fmtDate(r.paymentDate)], ["Method", r.paymentMethod || "—"], ["Reference", r.transactionRef || "—"]].map(function (p) { return '<p style="display:flex;justify-content:space-between;border-bottom:1px dotted #ccc;padding:4px 0"><span>' + p[0] + "</span><strong>" + esc(p[1]) + "</strong></p>"; }).join("") +
    '<p style="margin-top:16px;font-size:12px">Generated from SpringHomestays CRM.</p></div>';
  document.body.appendChild(div);
  window.print();
  setTimeout(function () { div.remove(); }, 500);
}

/* ---------- EB Bills ---------- */
function renderEb(el) {
  var month = filters.ebMonth;
  var rows = db.rent.filter(function (r) { return (!month || r.month === month) && (r.ebAmount > 0 || r.paymentStatus !== "Paid"); });
  var ebBilled = rows.reduce(function (s, r) { return s + r.ebAmount; }, 0);
  var ebCollected = rows.reduce(function (s, r) { return s + ebPaidOf(r); }, 0);
  var bills = db.ebBills.filter(function (b) { return !month || b.billMonth === month; });
  el.innerHTML = '<div class="row"><h2 class="title">EB Bills</h2><span class="spacer"></span><select class="filter" id="eb-month">' + monthOptions(month, "All months") + "</select>" + (canEdit() ? '<button class="btn" id="eb-add">+ Add EB bill</button>' : "") + "</div>" +
    '<div class="row small" style="margin:12px 0"><span>Resident EB billed: <strong>' + inr(ebBilled) + '</strong></span><span>EB collected: <strong style="color:var(--accent)">' + inr(ebCollected) + '</strong></span><span>EB pending collection: <strong style="color:var(--gold)">' + inr(Math.max(0, ebBilled - ebCollected)) + '</strong></span><span class="muted">Standalone bills: ' + bills.length + "</span>" +
    (rows.some(function (r) { return r.paymentStatus === "Not Paid"; }) ? '<span class="muted">“Not Paid” records (PAID = NO) paid ₹0 — their full EB amount is counted in EB pending, not EB collected.</span>' : "") + "</div>" +
    '<h3 class="font-display">Building EB bills</h3>' + (bills.length ? '<div class="table-wrap"><table><thead><tr><th>Building</th><th>Month</th><th>Units</th><th>Bill</th><th>Paid</th><th>Pending</th><th>Status</th><th></th></tr></thead><tbody>' + bills.map(function (b) { return "<tr><td>" + esc(b.building) + "</td><td>" + monthLabel(b.billMonth) + "</td><td>" + (b.unitsConsumed == null ? "—" : b.unitsConsumed) + "</td><td>" + inr(b.billAmount) + "</td><td>" + inr(b.amountPaid) + "</td><td>" + inr(Math.max(0, b.billAmount - b.amountPaid)) + "</td><td>" + badge(b.paymentStatus) + "</td><td>" + (canEdit() ? '<button class="btn ghost small" data-ebedit="' + b.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") + "</tbody></table></div>" : '<p class="muted">No standalone building EB bills recorded. Add one for a whole block/building meter reading.</p>') +
    '<h3 class="font-display" style="margin-top:18px">Resident EB (from monthly rent records)</h3><div class="scroll-reveal table-wrap"><table><thead><tr><th>Resident</th><th>Month</th><th>Room</th><th>EB amount</th><th>Total due</th><th>Paid</th><th>Status</th></tr></thead><tbody>' +
    (rows.length ? rows.slice().sort(function (a, b) { return a.month < b.month ? 1 : -1; }).map(function (r) { var res = residentById(r.residentId); return "<tr><td><strong>" + esc(res ? res.fullName : "Unknown") + "</strong></td><td>" + monthLabel(r.month) + "</td><td>" + esc(res ? roomLabelOf(res) : "") + "</td><td>" + inr(r.ebAmount) + "</td><td>" + inr(r.totalDue) + "</td><td>" + inr(r.amountPaid) + "</td><td>" + badge(r.paymentStatus) + "</td></tr>"; }).join("") : '<tr><td colspan="7" class="muted" style="text-align:center;padding:24px">No resident EB rows for this filter.</td></tr>') + "</tbody></table></div>";
  onChange(el, "eb-month", function (v) { filters.ebMonth = v; renderApp(); });
  if (canEdit()) {
    bind(el, "eb-add", function () { ebForm(null); });
    el.querySelectorAll("[data-ebedit]").forEach(function (b) { b.addEventListener("click", function () { ebForm(db.ebBills.find(function (x) { return x.id === +b.getAttribute("data-ebedit"); })); }); });
  }
}
function ebForm(b) {
  var fields = [
    { name: "building", label: "Building / block" }, { name: "billMonth", label: "Bill month (YYYY-MM)" },
    { name: "previousReading", label: "Previous reading", type: "number" }, { name: "currentReading", label: "Current reading", type: "number" },
    { name: "billAmount", label: "Bill amount (₹)", type: "number" }, { name: "amountPaid", label: "Amount paid (₹)", type: "number" },
    { name: "paymentStatus", label: "Status", type: "select", options: ["Paid", "Partially Paid", "Pending", "Overdue"] },
    { name: "paymentDate", label: "Payment date (YYYY-MM-DD)" }, { name: "remarks", label: "Remarks", type: "textarea" }
  ];
  formModal(b ? "Edit EB bill" : "Add EB bill", fields, b || { billMonth: latestMonth(), paymentStatus: "Pending" }, function (out) {
    out.unitsConsumed = Math.max(0, (out.currentReading || 0) - (out.previousReading || 0));
    if (b) { Object.assign(b, out); logActivity("edit", "eb", b.building, "EB bill updated"); }
    else { db.ebBills.push(Object.assign({ id: nextId("ebBills") }, out)); logActivity("add", "eb", out.building, "EB bill added"); }
    saveDB(); instantReveal = true; renderApp(); toast("EB bill saved.");
  });
}

/* ---------- Refunds ---------- */
function renderRefunds(el) {
  var tab = filters.refundTab;
  var open = db.refunds.filter(function (r) { return r.status !== "Refunded" && r.status !== "Cancelled"; });
  var month = latestMonth();
  var thisMonth = db.refunds.filter(function (r) { return r.sourceMonth === month || (r.vacatingDate || "").startsWith(month) || (r.refundPaymentDate || "").startsWith(month); });
  var list = db.refunds.filter(function (r) { return tab === "all" || (tab === "pending" && open.includes(r)) || (tab === "month" && thisMonth.includes(r)); });
  el.innerHTML = '<div class="row"><h2 class="title">Refund Management</h2><span class="spacer"></span>' + (canEdit() ? '<button class="btn" id="ref-add">+ Add refund</button>' : "") + "</div>" +
    '<div class="notice" style="margin:12px 0">Refunds are tracked <strong>separately</strong> from rent and operating expenses. Security deposits are not business income. Pending refunds total <strong>' + inr(open.reduce(function (s, r) { return s + refundPending(r); }, 0)) + "</strong> across " + open.length + " open records. Workbook deposits start at ₹0 — fill each resident's deposit in to calculate exact refunds.</div>" +
    '<div class="row" style="margin-bottom:12px">' + [["all", "All refunds"], ["month", "This month (" + monthLabel(month) + ")"], ["pending", "Pending refunds"]].map(function (t) { return '<button class="btn ' + (tab === t[0] ? "" : "ghost") + ' small" data-tab="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>" +
    '<div class="scroll-reveal table-wrap"><table><thead><tr><th>Resident</th><th>Room</th><th>Vacating</th><th>Deposit</th><th>Deductions</th><th>Final refund</th><th>Refunded</th><th>Pending</th><th>Status</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function (r) { var ded = (r.outstandingDues || 0) + (r.damageCharges || 0) + (r.otherDeductions || 0); var overdue = r.status !== "Refunded" && r.vacatingDate && daysUntil(r.vacatingDate) < 0; return "<tr" + (overdue ? ' style="background:#fef2f2"' : "") + "><td><strong>" + esc(r.residentName) + '</strong><br/><span class="muted">' + esc(r.phone || "") + "</span></td><td>" + esc(r.roomNumber || "—") + "</td><td>" + fmtDate(r.vacatingDate) + "</td><td>" + inr(r.securityDeposit) + "</td><td>" + inr(ded) + "</td><td><strong>" + inr(refundFinal(r)) + "</strong></td><td>" + inr(r.amountRefunded) + "</td><td>" + inr(refundPending(r)) + "</td><td>" + badge(r.status) + "</td><td>" + (canEdit() ? '<button class="btn ghost small" data-refedit="' + r.id + '">Edit</button>' : "") + "</td></tr>"; }).join("") : '<tr><td colspan="10" class="muted" style="text-align:center;padding:24px">No refund records in this view.</td></tr>') +
    "</tbody></table></div>";
  el.querySelectorAll("[data-tab]").forEach(function (b) { b.addEventListener("click", function () { filters.refundTab = b.getAttribute("data-tab"); renderApp(); }); });
  if (canEdit()) {
    bind(el, "ref-add", function () { refundForm(null); });
    el.querySelectorAll("[data-refedit]").forEach(function (b) { b.addEventListener("click", function () { refundForm(db.refunds.find(function (x) { return x.id === +b.getAttribute("data-refedit"); })); }); });
  }
}
function refundForm(r) {
  var fields = [
    { name: "residentName", label: "Resident name" }, { name: "phone", label: "Phone" }, { name: "roomNumber", label: "Room number" },
    { name: "joiningDate", label: "Joining date (YYYY-MM-DD)" }, { name: "vacatingDate", label: "Vacating date (YYYY-MM-DD)" },
    { name: "securityDeposit", label: "Security deposit paid (₹)", type: "number" }, { name: "outstandingDues", label: "Outstanding dues (₹)", type: "number" },
    { name: "damageCharges", label: "Damage charges (₹)", type: "number" }, { name: "otherDeductions", label: "Other deductions (₹)", type: "number" },
    { name: "deductionReason", label: "Deduction reason" }, { name: "amountRefunded", label: "Amount already refunded (₹)", type: "number" },
    { name: "refundPaymentDate", label: "Refund payment date (YYYY-MM-DD)" }, { name: "refundMethod", label: "Refund method", type: "select", options: ["UPI", "Bank Transfer", "Cash", ""] },
    { name: "transactionRef", label: "Transaction reference" },
    { name: "status", label: "Status", type: "select", options: ["Refund Upcoming", "Refund Pending", "Under Verification", "Approved", "Partially Refunded", "Refunded", "On Hold", "Cancelled"] },
    { name: "remarks", label: "Remarks", type: "textarea" }
  ];
  formModal(r ? "Edit refund" : "Add refund", fields, r || { status: "Refund Pending", refundMethod: "UPI" }, function (out) {
    out.expectedRefund = Math.max(0, out.securityDeposit - out.outstandingDues - out.damageCharges - out.otherDeductions);
    if (r) { Object.assign(r, out); logActivity("edit", "refund", r.residentName, "Refund updated — final " + inr(refundFinal(r))); }
    else { db.refunds.push(Object.assign({ id: nextId("refunds"), residentId: null, sourceMonth: null, source: "manual" }, out)); logActivity("add", "refund", out.residentName, "Refund record added"); }
    saveDB(); instantReveal = true; renderApp(); toast("Refund saved. Final refund: " + inr(refundFinal(r || db.refunds[db.refunds.length - 1])) + " (deposit − dues − damage − other).");
  });
}

/* ---------- Vacating ---------- */
function renderVacating(el) {
  var f = filters.vacFilter;
  var list = db.vacating.slice().sort(function (a, b) { return a.expectedVacatingDate < b.expectedVacatingDate ? -1 : 1; }).filter(function (n) {
    var d = daysUntil(n.expectedVacatingDate);
    return !f || (f === "today" && d === 0) || (f === "week" && d >= 0 && d <= 7) || (f === "month" && n.expectedVacatingDate.startsWith(todayISO().slice(0, 7)));
  });
  el.innerHTML = '<div class="row"><h2 class="title">Upcoming Vacating Residents</h2><span class="spacer"></span>' + (canEdit() ? '<button class="btn" id="vac-add">+ Add vacating notice</button>' : "") + "</div>" +
    '<div class="row" style="margin:12px 0">' + [["", "All"], ["today", "Today"], ["week", "This week"], ["month", "This month"]].map(function (t) { return '<button class="btn ' + (f === t[0] ? "" : "ghost") + ' small" data-vf="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>" +
    '<div class="scroll-reveal table-wrap"><table><thead><tr><th>Resident</th><th>Room</th><th>Phone</th><th>Notice date</th><th>Vacating date</th><th>Days left</th><th>Expected refund</th><th>Status</th><th>Reason</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function (n) { var res = residentById(n.residentId); var d = daysUntil(n.expectedVacatingDate); return "<tr><td><strong>" + esc(res ? res.fullName : "Unknown") + "</strong></td><td>" + esc(res ? roomLabelOf(res) : "") + "</td><td>" + esc(res && res.phone || "") + "</td><td>" + fmtDate(n.noticeDate) + "</td><td>" + fmtDate(n.expectedVacatingDate) + "</td><td>" + (n.status === "Vacated" ? "—" : '<span class="badge ' + (d <= 0 ? "b-notpaid" : d <= 7 ? "b-pending" : "b-paid") + '">' + (d < 0 ? (-d) + "d overdue" : d === 0 ? "Today" : d + " days") + "</span>") + "</td><td>" + inr(n.expectedRefund || 0) + "</td><td>" + badge(n.status) + "</td><td>" + esc(n.reason || "—") + "</td><td style='white-space:nowrap'>" + (canEdit() && n.status !== "Vacated" ? '<button class="btn ghost small" data-vacedit="' + n.id + '">Edit</button> <button class="btn gold small" data-vacdone="' + n.id + '">Mark vacated</button>' : "") + "</td></tr>"; }).join("") : '<tr><td colspan="10" class="muted" style="text-align:center;padding:24px">No vacating notices in this view.</td></tr>') +
    "</tbody></table></div>";
  el.querySelectorAll("[data-vf]").forEach(function (b) { b.addEventListener("click", function () { filters.vacFilter = b.getAttribute("data-vf"); renderApp(); }); });
  if (canEdit()) {
    bind(el, "vac-add", function () { vacatingForm(null, null); });
    el.querySelectorAll("[data-vacedit]").forEach(function (b) { b.addEventListener("click", function () { vacatingForm(db.vacating.find(function (x) { return x.id === +b.getAttribute("data-vacedit"); }), null); }); });
    el.querySelectorAll("[data-vacdone]").forEach(function (b) { b.addEventListener("click", function () { markVacated(+b.getAttribute("data-vacdone")); }); });
  }
}
function vacatingForm(n, presetRes) {
  var fields = [
    { name: "residentId", label: "Resident", type: "select", options: db.residents.filter(function (x) { return x.occupancyStatus !== "Vacated"; }).map(function (x) { return String(x.id); }) },
    { name: "noticeDate", label: "Notice received (YYYY-MM-DD)" }, { name: "expectedVacatingDate", label: "Expected vacating date (YYYY-MM-DD)" },
    { name: "reason", label: "Vacating reason" }, { name: "expectedRefund", label: "Expected refund (₹)", type: "number" },
    { name: "status", label: "Status", type: "select", options: ["Notice Received", "Upcoming Vacating", "Vacating This Week", "Vacating Today", "Vacated", "Cancelled Notice"] },
    { name: "remarks", label: "Remarks", type: "textarea" }
  ];
  var init = n ? Object.assign({}, n, { residentId: String(n.residentId) }) : { residentId: presetRes ? String(presetRes.id) : "", noticeDate: todayISO(), expectedVacatingDate: "", status: "Notice Received", expectedRefund: presetRes ? (presetRes.securityDeposit || 0) : 0 };
  formModal(n ? "Edit vacating notice" : "Add vacating notice", fields, init, function (out) {
    out.residentId = Number(out.residentId);
    if (n) { Object.assign(n, out); logActivity("edit", "vacating", (residentById(n.residentId) || {}).fullName || "", "Vacating notice updated"); }
    else { db.vacating.push(Object.assign({ id: nextId("vacating") }, out)); var res = residentById(out.residentId); if (res) { res.occupancyStatus = "Notice Period"; } logActivity("add", "vacating", res ? res.fullName : "", "Vacating notice for " + fmtDate(out.expectedVacatingDate)); }
    saveDB(); instantReveal = true; renderApp(); toast("Vacating notice saved.");
  });
  var sel = document.querySelector('select[name="residentId"]');
  if (sel) Array.from(sel.options).forEach(function (o) { var res = residentById(+o.value); if (res) o.textContent = res.fullName + " · " + roomLabelOf(res); });
}
function markVacated(id) {
  var n = db.vacating.find(function (x) { return x.id === id; }); if (!n) return;
  var res = residentById(n.residentId);
  confirmModal("Mark as vacated?", (res ? res.fullName : "This resident") + " will be marked vacated, their bed released, and a refund record started (deposit − dues).", function () {
    n.status = "Vacated";
    if (res) {
      res.occupancyStatus = "Vacated";
      var room = roomById(res.roomId); if (room && room.occupiedBeds > 0) { room.occupiedBeds -= 1; room.status = "Available"; }
      db.refunds.push({ id: nextId("refunds"), residentId: res.id, residentName: res.fullName, phone: res.phone, roomNumber: roomLabelOf(res), joiningDate: res.joiningDate, vacatingDate: n.expectedVacatingDate, securityDeposit: res.securityDeposit || 0, expectedRefund: n.expectedRefund || (res.securityDeposit || 0), outstandingDues: 0, damageCharges: 0, otherDeductions: 0, deductionReason: null, amountRefunded: 0, refundPaymentDate: null, refundMethod: null, transactionRef: null, status: "Refund Pending", sourceMonth: null, remarks: n.remarks || null, source: "manual" });
    }
    logActivity("vacate", "vacating", res ? res.fullName : "", "Marked vacated; bed released; refund started");
    saveDB(); instantReveal = true; renderApp(); toast("Marked vacated. Bed released and refund record created.");
  });
}

/* ---------- Expenses ---------- */
var EXP_CATS = ["Grocery", "Electricity", "Maintenance", "Staff Salary", "Plumbing", "Electrical Repairs", "Cleaning", "Water", "Internet", "Furniture", "Appliances", "Transportation", "Salary", "Cook", "Housekeeping", "Drainage", "Gas", "Rent", "Other Expenses"];
function renderExpenses(el) {
  var month = filters.expMonth;
  var list = db.expenses.filter(function (e) { return !month || e.month === month; }).slice().sort(function (a, b) { return a.expenseDate < b.expenseDate ? 1 : -1; });
  var total = list.reduce(function (s, e) { return s + e.amount; }, 0);
  el.innerHTML = '<div class="row"><h2 class="title">Expenses</h2><span class="spacer"></span><select class="filter" id="exp-month">' + monthOptions(month, "All months") + "</select>" + (canEdit() ? '<button class="btn" id="exp-add">+ Add expense</button>' : "") + "</div>" +
    '<p class="small" style="margin:12px 0">Total: <strong>' + inr(total) + "</strong> · " + list.length + " records</p>" +
    '<div class="scroll-reveal table-wrap"><table><thead><tr><th>Date</th><th>Month</th><th>Category</th><th>Description</th><th>Amount</th><th>Vendor</th><th>Method</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function (e) { return "<tr><td>" + fmtDate(e.expenseDate) + "</td><td>" + monthLabel(e.month) + "</td><td>" + esc(e.category) + "</td><td>" + esc(e.description) + "</td><td><strong>" + inr(e.amount) + "</strong></td><td>" + esc(e.vendor || "—") + "</td><td>" + esc(e.paymentMethod || "—") + "</td><td>" + (canEdit() ? '<button class="btn ghost small" data-expedit="' + e.id + '">Edit</button> <button class="btn ghost small" data-expdel="' + e.id + '">Delete</button>' : "") + "</td></tr>"; }).join("") : '<tr><td colspan="8" class="muted" style="text-align:center;padding:24px">No expenses for this filter.</td></tr>') + "</tbody></table></div>";
  onChange(el, "exp-month", function (v) { filters.expMonth = v; renderApp(); });
  if (canEdit()) {
    bind(el, "exp-add", function () { expenseForm(null); });
    el.querySelectorAll("[data-expedit]").forEach(function (b) { b.addEventListener("click", function () { expenseForm(db.expenses.find(function (x) { return x.id === +b.getAttribute("data-expedit"); })); }); });
    el.querySelectorAll("[data-expdel]").forEach(function (b) { b.addEventListener("click", function () { var e = db.expenses.find(function (x) { return x.id === +b.getAttribute("data-expdel"); }); confirmModal("Delete expense?", "Delete " + e.category + " — " + inr(e.amount) + "?", function () { db.expenses = db.expenses.filter(function (x) { return x.id !== e.id; }); logActivity("delete", "expense", e.category, "Expense deleted"); saveDB(); instantReveal = true; renderApp(); }); }); });
  }
}
function expenseForm(e) {
  var fields = [
    { name: "expenseDate", label: "Date (YYYY-MM-DD)" }, { name: "category", label: "Category", type: "select", options: EXP_CATS },
    { name: "description", label: "Description" }, { name: "amount", label: "Amount (₹)", type: "number" }, { name: "vendor", label: "Vendor" },
    { name: "paymentMethod", label: "Method", type: "select", options: ["UPI", "Cash", "Bank Transfer", ""] }, { name: "invoiceRef", label: "Invoice ref" }, { name: "remarks", label: "Remarks", type: "textarea" }
  ];
  formModal(e ? "Edit expense" : "Add expense", fields, e || { expenseDate: todayISO(), category: "Other Expenses", paymentMethod: "UPI" }, function (out) {
    out.month = (out.expenseDate || todayISO()).slice(0, 7);
    if (e) { Object.assign(e, out); logActivity("edit", "expense", e.category, "Expense updated"); }
    else { db.expenses.push(Object.assign({ id: nextId("expenses"), source: "manual" }, out)); logActivity("add", "expense", out.category, "Expense " + inr(out.amount) + " added"); }
    saveDB(); instantReveal = true; renderApp(); toast("Expense saved.");
  });
}

/* ---------- Groceries ---------- */
function renderGroceries(el) {
  var month = filters.groMonth;
  var list = db.groceries.filter(function (g) { return !month || g.month === month; }).slice().sort(function (a, b) { return a.purchaseDate < b.purchaseDate ? 1 : -1; });
  var total = list.reduce(function (s, g) { return s + g.price; }, 0);
  var byCat = {}; list.forEach(function (g) { byCat[g.category] = (byCat[g.category] || 0) + g.price; });
  el.innerHTML = '<div class="row"><h2 class="title">Groceries</h2><span class="spacer"></span><select class="filter" id="gro-month">' + monthOptions(month, "All months") + "</select>" + (canEdit() ? '<button class="btn" id="gro-add">+ Add purchase</button>' : "") + "</div>" +
    '<p class="small" style="margin:12px 0">Total: <strong>' + inr(total) + "</strong> · " + Object.keys(byCat).map(function (k) { return esc(k) + ": " + inr(byCat[k]); }).join(" · ") + "</p>" +
    '<div class="scroll-reveal table-wrap"><table><thead><tr><th>Date</th><th>Item</th><th>Category</th><th>Qty</th><th>Amount</th><th>Shop</th><th>Status</th><th></th></tr></thead><tbody>' +
    (list.length ? list.map(function (g) { return "<tr><td>" + fmtDate(g.purchaseDate) + "</td><td>" + esc(g.itemName) + "</td><td>" + esc(g.category) + "</td><td>" + esc(g.quantity) + " " + esc(g.unit || "") + "</td><td><strong>" + inr(g.price) + "</strong></td><td>" + esc(g.shopName || "—") + "</td><td>" + badge(g.paymentStatus) + "</td><td>" + (canEdit() ? '<button class="btn ghost small" data-groedit="' + g.id + '">Edit</button> <button class="btn ghost small" data-grodel="' + g.id + '">Delete</button>' : "") + "</td></tr>"; }).join("") : '<tr><td colspan="8" class="muted" style="text-align:center;padding:24px">No grocery purchases for this filter.</td></tr>') + "</tbody></table></div>";
  onChange(el, "gro-month", function (v) { filters.groMonth = v; renderApp(); });
  if (canEdit()) {
    bind(el, "gro-add", function () { groceryForm(null); });
    el.querySelectorAll("[data-groedit]").forEach(function (b) { b.addEventListener("click", function () { groceryForm(db.groceries.find(function (x) { return x.id === +b.getAttribute("data-groedit"); })); }); });
    el.querySelectorAll("[data-grodel]").forEach(function (b) { b.addEventListener("click", function () { var g = db.groceries.find(function (x) { return x.id === +b.getAttribute("data-grodel"); }); confirmModal("Delete purchase?", "Delete " + g.itemName + " — " + inr(g.price) + "?", function () { db.groceries = db.groceries.filter(function (x) { return x.id !== g.id; }); saveDB(); instantReveal = true; renderApp(); }); }); });
  }
}
function groceryForm(g) {
  var fields = [
    { name: "purchaseDate", label: "Date (YYYY-MM-DD)" }, { name: "itemName", label: "Item name" },
    { name: "category", label: "Category", type: "select", options: ["Rice", "Vegetables", "Fruits", "Milk", "Cooking Oil", "Dal", "Spices", "Other Groceries"] },
    { name: "quantity", label: "Quantity", type: "number", step: "0.01" }, { name: "unit", label: "Unit", type: "select", options: ["kg", "litre", "pcs", "lot", ""] },
    { name: "price", label: "Total amount (₹)", type: "number" }, { name: "shopName", label: "Shop name" },
    { name: "paymentStatus", label: "Status", type: "select", options: ["Paid", "Pending", "Partially Paid"] }, { name: "invoiceRef", label: "Invoice ref" }, { name: "remarks", label: "Remarks", type: "textarea" }
  ];
  formModal(g ? "Edit purchase" : "Add grocery purchase", fields, g || { purchaseDate: todayISO(), category: "Other Groceries", paymentStatus: "Paid", quantity: 1, unit: "kg" }, function (out) {
    out.month = (out.purchaseDate || todayISO()).slice(0, 7);
    if (g) { Object.assign(g, out); } else { db.groceries.push(Object.assign({ id: nextId("groceries"), source: "manual" }, out)); logActivity("add", "grocery", out.itemName, "Grocery purchase added"); }
    saveDB(); instantReveal = true; renderApp(); toast("Purchase saved.");
  });
}

/* ---------- Finance ---------- */
/* Finance income: collected amounts only (PAID = YES; a Not Paid record
   contributes ₹0). Tamil Selvi was deleted from the live CRM on the
   owner's instruction, and her resident record and rent records have
   been removed from this seed data too, so the ZIP matches the live CRM
   exactly with no exclusion needed: last 6 months ₹24,21,177 and
   last 1 year ₹28,98,927. */
function financeCollected(month) {
  return db.rent.filter(function (r) { return r.month === month; }).reduce(function (s, r) {
    if (r.paymentStatus === "Not Paid") return s;
    return s + r.amountPaid;
  }, 0);
}
var finPeriod = null;
/* ---------- Pie charts (pure SVG donut — no library, works offline) ---------- */
var PIE_COLORS = ["#065f46", "#d97706", "#0b7a5c", "#b45309", "#334155", "#92400e", "#047857", "#78716c", "#b91c1c", "#075985"];
function donutChart(slices, centerValue, centerLabel) {
  var clean = slices.filter(function (s) { return s.value > 0; });
  var total = clean.reduce(function (a, s) { return a + s.value; }, 0);
  if (!total) return '<p class="muted">No amounts recorded for this period yet.</p>';
  var acc = 25;
  var circles = clean.map(function (s, i) {
    var pct = s.value / total * 100;
    var el = '<circle r="15.9155" cx="21" cy="21" fill="none" stroke="' + (s.color || PIE_COLORS[i % PIE_COLORS.length]) + '" stroke-width="7" stroke-dasharray="' + pct.toFixed(2) + " " + (100 - pct).toFixed(2) + '" stroke-dashoffset="' + acc.toFixed(2) + '"></circle>';
    acc -= pct; return el;
  }).join("");
  var legend = clean.map(function (s, i) {
    var pct = Math.round(s.value / total * 100);
    return '<div class="bar-row"><span class="pie-dot" style="background:' + (s.color || PIE_COLORS[i % PIE_COLORS.length]) + '"></span><span style="flex:1">' + esc(s.label) + '</span><strong>' + inr(s.value) + '</strong><span class="muted" style="width:38px;text-align:right">' + pct + "%</span></div>";
  }).join("");
  return '<div class="pie-wrap"><svg viewBox="0 0 42 42" class="pie-svg" role="img" aria-label="Pie chart">' +
    '<circle r="15.9155" cx="21" cy="21" fill="none" stroke="#f3efe4" stroke-width="7"></circle>' + circles + "</svg>" +
    '<div class="pie-center"><strong>' + esc(centerValue) + '</strong><span>' + esc(centerLabel) + "</span></div></div>" +
    '<div class="pie-legend">' + legend + "</div>";
}
function expenseBreakdownFor(monthList) {
  var map = {};
  db.expenses.filter(function (e) { return monthList.indexOf(e.month) !== -1; }).forEach(function (e) { map[e.category] = (map[e.category] || 0) + e.amount; });
  var groc = db.groceries.filter(function (g) { return monthList.indexOf(g.month) !== -1; }).reduce(function (a, g) { return a + g.price; }, 0);
  if (groc > 0) map["Grocery"] = (map["Grocery"] || 0) + groc;
  return Object.keys(map).map(function (k, i) { return { label: k, value: map[k], color: PIE_COLORS[i % PIE_COLORS.length] }; }).sort(function (a, b) { return b.value - a.value; })
    .map(function (s, i) { s.color = PIE_COLORS[i % PIE_COLORS.length]; return s; });
}
function periodPieBlock(title, periodRows, rangeText) {
  var inc = periodRows.reduce(function (a, r) { return a + r.income; }, 0);
  var exp = periodRows.reduce(function (a, r) { return a + r.expenses; }, 0);
  var profit = inc - exp;
  var monthList = periodRows.map(function (r) { return r.month; });
  var incomeSlices = profit >= 0
    ? [{ label: "Expenses", value: exp, color: "#d97706" }, { label: "Profit (kept from income)", value: profit, color: "#065f46" }]
    : [{ label: "Income", value: inc, color: "#065f46" }, { label: "Expenses over income (loss)", value: Math.abs(profit), color: "#b91c1c" }];
  return '<div class="pie-period"><h4 class="font-display" style="margin:0 0 2px;font-size:17px;color:var(--accent-deep)">' + esc(title) + '</h4><p class="muted" style="margin:0 0 10px">' + esc(rangeText) + " · Income " + inr(inc) + " · Expenses " + inr(exp) + " · Profit " + inr(profit) + "</p>" +
    '<h5 class="pie-h">Income vs Expenses — pie</h5>' + donutChart(incomeSlices, inr(inc), "Income") +
    '<p class="muted">This pie splits the income: gold is what went out as expenses, green is the profit kept. Together they equal the income in the middle.</p>' +
    '<h5 class="pie-h">Expense Breakdown — pie</h5>' + donutChart(expenseBreakdownFor(monthList), inr(exp), "Expenses") + "</div>";
}
function renderFinance(el) {
  var months = availableMonths();
  var rows = months.map(function (m) { var s = monthStats(m); var inc = financeCollected(m); return { month: m, income: inc, expenses: s.expenses, profit: inc - s.expenses, expected: s.expected, pending: s.pending }; });
  var tot = rows.reduce(function (a, r) { return { income: a.income + r.income, expenses: a.expenses + r.expenses, profit: a.profit + r.profit }; }, { income: 0, expenses: 0, profit: 0 });
  var years = {}; rows.forEach(function (r) { var y = r.month.slice(0, 4); years[y] = years[y] || { income: 0, expenses: 0 }; years[y].income += r.income; years[y].expenses += r.expenses; });
  var deposits = db.residents.reduce(function (s, r) { return s + (r.securityDeposit || 0); }, 0);
  var openRef = db.refunds.filter(function (r) { return r.status !== "Refunded" && r.status !== "Cancelled"; });
  var last6 = rows.slice(-6), last12 = rows.slice(-12);
  var inc6 = last6.reduce(function (s, r) { return s + r.income; }, 0);
  var inc12 = last12.reduce(function (s, r) { return s + r.income; }, 0);
  var rangeOf = function (rs) { return rs.length ? monthLabel(rs[0].month) + " – " + monthLabel(rs[rs.length - 1].month) : "No months in the books"; };
  /* Monthly Report focus: the month chosen from a chart (Dashboard or
     the chart inside this report). Defaults to the latest month, so
     December 2026 is shown until another month is tapped. */
  var focusMonth = filters.finMonth && months.indexOf(filters.finMonth) !== -1 ? filters.finMonth : (months.length ? months[months.length - 1] : "");
  var focusRow = rows.find(function (r) { return r.month === focusMonth; }) || null;
  var focusStats = focusMonth ? monthStats(focusMonth) : null;
  var focusResidents = focusMonth ? new Set(db.rent.filter(function (r) { return r.month === focusMonth; }).map(function (r) { return r.residentId; })).size : 0;
  var focusMax = Math.max.apply(null, rows.map(function (r) { return r.income; }).concat([1]));
  var periodRows = finPeriod === "6" ? last6 : finPeriod === "12" ? last12 : null;
  var breakdown = "";
  if (periodRows) {
    var pTot = periodRows.reduce(function (a, r) { return { income: a.income + r.income, expenses: a.expenses + r.expenses, profit: a.profit + r.profit }; }, { income: 0, expenses: 0, profit: 0 });
    breakdown = '<div class="table-wrap" style="border:0;box-shadow:none;margin-top:12px"><table><thead><tr><th>Month</th><th>Income (collected rent + EB)</th><th>Expenses</th><th>Profit</th></tr></thead><tbody>' +
      periodRows.slice().reverse().map(function (r) { return '<tr class="month-row' + (r.month === focusMonth ? " selected" : "") + '" data-month="' + r.month + '" title="Show ' + esc(monthLabel(r.month)) + ' in the Monthly Report"><td><strong>' + monthLabel(r.month) + "</strong></td><td>" + inr(r.income) + "</td><td>" + inr(r.expenses) + "</td><td>" + inr(r.profit) + "</td></tr>"; }).join("") +
      '<tr style="background:var(--surface-alt)"><td><strong>' + (finPeriod === "6" ? "Last 6 months" : "Last 1 year") + ' total</strong></td><td><strong>' + inr(pTot.income) + "</strong></td><td><strong>" + inr(pTot.expenses) + "</strong></td><td><strong>" + inr(pTot.profit) + "</strong></td></tr></tbody></table></div>";
  }
  var monthReport = "";
  if (focusRow && focusStats) {
    monthReport = '<div class="card scroll-reveal" id="month-report" style="margin-bottom:12px"><div class="row"><h3 class="font-display" style="margin:0">Monthly Report — ' + esc(monthLabel(focusMonth)) + '</h3><span class="spacer"></span><label class="small">Month <select class="filter" id="fin-month-sel">' + monthOptions(focusMonth) + "</select></label></div>" +
      '<p class="muted">This report comes from the monthly chart: tap any month in the chart below — or in the Dashboard chart — and this report switches to that month automatically (tap December and December shows here).</p>' +
      rows.map(function (r) { return '<div class="bar-row month-bar' + (r.month === focusMonth ? " selected" : "") + '" data-month="' + r.month + '" role="button" tabindex="0" title="Show ' + esc(monthLabel(r.month)) + ' in this report"><span style="width:64px">' + esc(monthLabel(r.month)) + '</span><div class="bar-track"><div class="bar-fill" style="width:' + Math.round(r.income / focusMax * 100) + '%"></div></div><strong style="width:90px;text-align:right">' + inr(r.income) + "</strong></div>"; }).join("") +
      '<div class="grid grid-4" style="margin-top:12px">' +
      statCard(monthLabel(focusMonth) + " — Overall Collection", inr(focusRow.income), focusResidents + " residents · collected rent + EB") +
      statCard("Expected — " + monthLabel(focusMonth), inr(focusStats.expected), "Rent + EB billed that month") +
      statCard("Pending — " + monthLabel(focusMonth), inr(focusStats.pending), "of which EB pending " + inr(focusStats.pendingEb), true) +
      statCard("Expenses — " + monthLabel(focusMonth), inr(focusRow.expenses), "Profit " + inr(focusRow.profit)) +
      "</div>" +
      '<div class="grid grid-2" style="margin-top:12px">' +
      '<div class="card stat"><div class="label">Overall Collection — Last 6 Months</div><div class="value">' + inr(inc6) + '</div><div class="sub">' + esc(rangeOf(last6)) + "</div></div>" +
      '<div class="card stat"><div class="label">Overall Collection — Last 1 Year</div><div class="value">' + inr(inc12) + '</div><div class="sub">' + esc(rangeOf(last12)) + "</div></div></div>" +
      '<p class="muted" style="margin-top:10px">On one screen: the tapped month\'s own overall collection, plus the Last 6 Months and Last 1 Year overall collections. All collected-only (PAID = YES); Not Paid records contribute ₹0.</p></div>';
  }
  el.innerHTML = '<h2 class="title">Financial Overview</h2>' +
    '<div class="scroll-reveal grid grid-4" style="margin:14px 0">' + statCard("Total Income (collected)", inr(tot.income), "All months in the books") + statCard("Total Expenses", inr(tot.expenses), "Expenses + groceries") + statCard("Net Operating Profit", inr(tot.profit), "Income − expenses") + statCard("Deposits Held (not income)", inr(deposits), "Refundable security deposits") + "</div>" + monthReport +
    '<div class="card scroll-reveal" style="margin-bottom:12px"><h3 class="font-display">Overall Income</h3>' +
    '<div class="grid grid-2">' +
    '<button type="button" class="card stat fin-card' + (finPeriod === "6" ? " open" : "") + '" id="fin-6"><div class="label">Overall Income — Last 6 Months</div><div class="value">' + inr(inc6) + '</div><div class="sub">' + esc(rangeOf(last6)) + " · Tap to see month by month</div></button>" +
    '<button type="button" class="card stat fin-card' + (finPeriod === "12" ? " open" : "") + '" id="fin-12"><div class="label">Overall Income — Last 1 Year</div><div class="value">' + inr(inc12) + '</div><div class="sub">' + esc(rangeOf(last12) + (last12.length < 12 ? " · " + last12.length + " months in your books" : "")) + " · Tap to see month by month</div></button></div>" +
    breakdown +
    '<p class="muted">Tap either card above to open that period month by month — December, November, October and so on. Overall income is the rent + EB actually collected (PAID = YES) in each period, across every tenant in the books for those months — including tenants who have since left, so this is your full turnover for the period.</p></div>' +
    '<div class="card scroll-reveal" style="margin-bottom:12px"><h3 class="font-display">Pie Charts — Last 6 Months &amp; Last 1 Year</h3>' +
    '<div class="grid grid-2">' + periodPieBlock("Last 6 Months", last6, rangeOf(last6)) + periodPieBlock("Last 1 Year", last12, rangeOf(last12) + (last12.length < 12 ? " · " + last12.length + " months in your books" : "")) + "</div>" +
    '<p class="muted" style="margin-top:10px">Both periods are shown as pies: one pie splits each period\'s income into expenses and profit, and the other splits its expenses by category (Building Rent, Staff Salary, Grocery, Drainage and any other categories in your books). The amounts are the same collected-only figures as Overall Income above.</p></div>' +
    '<div class="card"><h3 class="font-display">Monthly Profit & Loss</h3><div class="table-wrap" style="border:0;box-shadow:none"><table><thead><tr><th>Month</th><th>Income (collected rent)</th><th>Expenses</th><th>Profit</th><th>Expected rent</th><th>Pending rent</th></tr></thead><tbody>' +
    rows.map(function (r) { return '<tr class="month-row' + (r.month === focusMonth ? " selected" : "") + '" data-month="' + r.month + '" title="Show ' + esc(monthLabel(r.month)) + ' in the Monthly Report"><td>' + monthLabel(r.month) + "</td><td>" + inr(r.income) + "</td><td>" + inr(r.expenses) + "</td><td><strong>" + inr(r.profit) + "</strong></td><td>" + inr(r.expected) + "</td><td>" + inr(r.pending) + "</td></tr>"; }).join("") +
    '<tr style="background:var(--surface-alt)"><td><strong>All months</strong></td><td><strong>' + inr(tot.income) + "</strong></td><td><strong>" + inr(tot.expenses) + "</strong></td><td><strong>" + inr(tot.profit) + "</strong></td><td></td><td></td></tr></tbody></table></div>" +
    '<p class="muted">Income counts collected rent only (PAID = YES / paid amounts). Pending rent and refundable deposits are kept separate and are never counted as income. Refunds are not operating expenses.</p></div>' +
    '<div class="grid grid-2" style="margin-top:12px"><div class="card"><h3 class="font-display">Yearly Performance</h3>' + Object.keys(years).sort().map(function (y) { return '<div class="bar-row"><span style="width:60px"><strong>' + y + '</strong></span><span>Income ' + inr(years[y].income) + "</span><span>Expenses " + inr(years[y].expenses) + "</span><strong>Profit " + inr(years[y].income - years[y].expenses) + "</strong></div>"; }).join("") + "</div>" +
    '<div class="card"><h3 class="font-display">Refund Summary</h3><div class="bar-row"><span>Refund records</span><span class="spacer"></span><strong>' + db.refunds.length + '</strong></div><div class="bar-row"><span>Pending refunds</span><span class="spacer"></span><strong>' + openRef.length + " · " + inr(openRef.reduce(function (s, r) { return s + refundPending(r); }, 0)) + '</strong></div><div class="bar-row"><span>Refunded so far</span><span class="spacer"></span><strong>' + inr(db.refunds.reduce(function (s, r) { return s + (r.amountRefunded || 0); }, 0)) + '</strong></div><div class="bar-row"><span>Deposits held</span><span class="spacer"></span><strong>' + inr(deposits) + "</strong></div></div></div>";
  bind(el, "fin-6", function () { finPeriod = finPeriod === "6" ? null : "6"; renderApp(); });
  bind(el, "fin-12", function () { finPeriod = finPeriod === "12" ? null : "12"; renderApp(); });
  function showMonthReport() { setTimeout(function () { var t = document.getElementById("month-report"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }, 80); }
  onChange(el, "fin-month-sel", function (v) { filters.finMonth = v; instantReveal = true; renderApp(); showMonthReport(); });
  el.querySelectorAll(".month-bar, .month-row").forEach(function (b) {
    b.addEventListener("click", function () { filters.finMonth = b.getAttribute("data-month"); instantReveal = true; renderApp(); showMonthReport(); });
    b.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); filters.finMonth = b.getAttribute("data-month"); instantReveal = true; renderApp(); showMonthReport(); } });
  });
}

/* ---------- Reports & Data ---------- */
function ensureWorkbookParser(cb) {
  /* The Excel reader (SheetJS bundle, ~350 KB) loads only when an import
     is actually started, so the CRM itself opens fast. */
  if (window.WorkbookParser) { cb(null); return; }
  if (parserCallbacks) { parserCallbacks.push(cb); return; }
  parserCallbacks = [cb];
  function done(err) { var cbs = parserCallbacks; parserCallbacks = null; cbs.forEach(function (f) { f(err); }); }
  var s1 = document.createElement("script");
  s1.src = "workbook-parser-bundle.js";
  s1.onerror = function () { done(new Error("Could not load the Excel reader (workbook-parser-bundle.js). Check the file is deployed with the CRM.")); };
  s1.onload = function () {
    var s2 = document.createElement("script");
    s2.src = "workbook-parser.js";
    s2.onerror = function () { done(new Error("Could not load the Excel reader (workbook-parser.js). Check the file is deployed with the CRM.")); };
    s2.onload = function () { done(window.WorkbookParser ? null : new Error("The Excel reader did not initialise.")); };
    document.head.appendChild(s2);
  };
  document.head.appendChild(s1);
}
var pendingImport = null;
function renderReports(el) {
  var meta = db.monthsMeta || [];
  el.innerHTML = '<h2 class="title">Reports & Data</h2>' +
    '<div class="card" style="margin-top:14px"><h3 class="font-display">Excel workbook import</h3>' +
    '<p class="small">Upload a new copy of your workbook (same layout: one sheet per month) and this CRM updates itself — residents, rooms, rent & EB, expenses, groceries and refunds. Workbook rows for the months in the file are replaced; records you added manually are kept. The summary is shown before anything is imported. After an import, the Residents screen automatically shows only the tenants of the newest month in the file; earlier tenants stay in the rent and finance history for turnover. Each resident\'s payment status is also taken from their newest rent record in the file, so a resident marked paid in Excel shows as Paid in Residents straight away.</p>' +
    '<p class="small"><strong>Next month:</strong> fill the new month\'s sheet in your workbook in the same layout (your file already has an empty JANUARY2027 sheet — an empty sheet is skipped, so fill it in first), then upload the whole workbook here. Everything then changes according to that newest sheet automatically: new residents become the present residents, rooms & beds rebuild from it, and the new month\'s rent, EB, expenses — including salary — groceries and refunds are added, so the Dashboard, Finance and the Last 6 Months / Last 1 Year totals all update. Months already in the books stay exactly as they are unless the file carries a newer copy of them.</p>' +
    (isOwner() ? '<div class="row"><input type="file" id="xl-file" accept=".xlsx" class="input" style="max-width:360px" /><button class="btn" id="xl-preview">Read workbook & show summary</button><button class="btn ghost" id="xl-reimport">Re-import bundled Jun–Dec 2026 data</button></div><div id="xl-out" style="margin-top:12px"></div>'
      : '<p class="muted">Only the Owner can import workbooks.</p>') + "</div>" +
    '<div class="card" style="margin-top:12px"><h3 class="font-display">Import reconciliation (bundled workbook)</h3><div class="table-wrap" style="border:0;box-shadow:none"><table><thead><tr><th>Month</th><th>Records</th><th>Sheet rent</th><th>Imported rent</th><th>Sheet EB</th><th>Imported EB</th><th>Match</th></tr></thead><tbody>' +
    meta.map(function (m) { var ok = m.sheetRentTotal === m.computedRentTotal && m.sheetEbTotal === m.computedEbTotal; return "<tr><td>" + monthLabel(m.month) + "</td><td>" + m.records + "</td><td>" + inr(m.sheetRentTotal) + "</td><td>" + inr(m.computedRentTotal) + "</td><td>" + inr(m.sheetEbTotal) + "</td><td>" + inr(m.computedEbTotal) + "</td><td>" + (ok ? '<span class="badge b-paid">Matches sheet</span>' : '<span class="badge b-pending">Check sheet</span>') + "</td></tr>"; }).join("") + "</tbody></table></div></div>" +
    '<div class="card" style="margin-top:12px"><h3 class="font-display">Export reports (CSV)</h3><div class="row">' +
    [["residents", "Present residents"], ["rent", "Rent collection"], ["pending", "Pending rent"], ["eb", "EB report"], ["refunds", "Refunds"], ["vacating", "Vacating"], ["expenses", "Expenses"], ["groceries", "Groceries"], ["finance", "Finance (P&L)"]].map(function (x) { return '<button class="btn ghost small" data-export="' + x[0] + '">' + x[1] + " CSV</button>"; }).join("") + "</div>" +
    '<h3 class="font-display" style="margin-top:18px">Backup & restore</h3><div class="row"><button class="btn gold small" id="backup">Download full backup (JSON)</button><label class="btn ghost small" style="cursor:pointer">Restore from backup<input type="file" id="restore-file" accept=".json" style="display:none" /></label>' +
    (isOwner() ? '<button class="btn danger small" id="reset">Reset to bundled workbook data</button>' : "") + "</div>" +
    '<p class="muted">In this standalone version your data is stored in this browser (localStorage) on this device. Download a backup regularly, and after deploying, use the deployed copy on one main device/browser.</p></div>' +
    '<div class="card" style="margin-top:12px"><h3 class="font-display">Activity history</h3>' + (db.activity.length ? db.activity.slice(0, 25).map(function (a) { return '<div style="padding:6px 0;border-bottom:1px solid #e3ddcb66"><strong class="small">' + esc(a.action) + " · " + esc(a.entityLabel || "") + '</strong><div class="muted">' + esc(a.detail || "") + " · " + esc(a.actorRole || "") + " · " + fmtDate(a.createdAt) + "</div></div>"; }).join("") : '<p class="muted">No activity yet.</p>') + "</div>";
  el.querySelectorAll("[data-export]").forEach(function (b) { b.addEventListener("click", function () { exportCSV(b.getAttribute("data-export")); }); });
  bind(el, "backup", function () { download("springhomestays-backup-" + todayISO() + ".json", JSON.stringify(db, null, 2), "application/json"); toast("Backup downloaded."); });
  var rf = el.querySelector("#restore-file");
  if (rf) rf.addEventListener("change", function () { var f = rf.files[0]; if (!f) return; f.text().then(function (t) { try { var parsed = JSON.parse(t); if (!parsed.residents || !parsed.rent) throw new Error("bad"); db = parsed; saveDB(); logActivity("restore", "backup", f.name, "Backup restored"); saveDB(); instantReveal = true; renderApp(); toast("Backup restored."); } catch (e) { toast("That file is not a valid CRM backup.", true); } }); });
  if (isOwner()) {
    bind(el, "reset", function () { confirmModal("Reset all data?", "Every record will be replaced with the bundled Jun–Dec 2026 workbook data. Download a backup first if you need the current data.", function () { db = seedDB(); logActivity("reset", "data", "workbook", "Reset to bundled workbook data"); saveDB(); instantReveal = true; renderApp(); toast("Data reset to the bundled workbook."); }); });
    bind(el, "xl-reimport", function () { db = seedDB(); logActivity("import", "workbook", "ACCOUNTS_SPRINGHOMESTAYS.xlsx", "Re-imported bundled workbook data"); saveDB(); instantReveal = true; renderApp(); toast("Bundled workbook data re-imported."); });
    bind(el, "xl-preview", function () {
      var f = el.querySelector("#xl-file").files[0];
      if (!f) { toast("Choose an .xlsx file first.", true); return; }
      if (!window.WorkbookParser) toast("Loading the Excel reader — one moment…");
      ensureWorkbookParser(function (err) {
        if (err) { toast(err.message, true); return; }
        f.arrayBuffer().then(function (buf) {
          try { pendingImport = window.WorkbookParser.parseWorkbook(buf, f.name); showImportPreview(el); }
          catch (e) { toast("Could not read that workbook: " + e.message, true); }
        });
      });
    });
  }
}
function showImportPreview(el) {
  var out = el.querySelector("#xl-out"); var p = pendingImport;
  var dupMonths = p.summary.map(function (s) { return s.month; }).filter(function (m, i, a) { return a.indexOf(m) !== i; });
  out.innerHTML = '<div class="notice"><strong>Import summary — ' + esc(p.fileName) + '</strong><br/>Check the totals against your sheets, then confirm. Nothing has been imported yet.</div>' +
    '<div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Sheet</th><th>Month</th><th>Residents</th><th>Vacant</th><th>Sheet rent</th><th>Computed rent</th><th>Sheet EB</th><th>Computed EB</th><th>Expenses</th><th>Groceries</th><th>Refunds</th></tr></thead><tbody>' +
    p.summary.map(function (s) { return "<tr><td>" + esc(s.sheetName) + "</td><td>" + monthLabel(s.month) + "</td><td>" + s.residentRows + "</td><td>" + s.vacantRows + "</td><td>" + (s.sheetRentTotal == null ? "—" : inr(s.sheetRentTotal)) + "</td><td>" + inr(s.computedRentTotal) + "</td><td>" + (s.sheetEbTotal == null ? "—" : inr(s.sheetEbTotal)) + "</td><td>" + inr(s.computedEbTotal) + "</td><td>" + s.expenses + "</td><td>" + s.groceries + "</td><td>" + s.refunds + "</td></tr>"; }).join("") + "</tbody></table></div>" +
    (p.skippedSheets.length ? '<p class="small" style="color:var(--danger)">Skipped sheets: ' + esc(p.skippedSheets.join(", ")) + "</p>" : "") +
    (p.warnings.length ? '<p class="small" style="color:var(--gold)">' + p.warnings.map(esc).join("<br/>") + "</p>" : "") +
    (dupMonths.length ? '<p class="small" style="color:var(--danger)">Duplicate months in file: ' + esc(dupMonths.join(", ")) + " — remove one sheet per month before importing.</p>" : "") +
    '<div class="row" style="margin-top:10px"><button class="btn ghost" id="xl-cancel">Cancel</button><span class="spacer"></span><button class="btn" id="xl-confirm"' + (dupMonths.length ? " disabled" : "") + ">Confirm import</button></div>";
  bind(el, "xl-cancel", function () { pendingImport = null; out.innerHTML = ""; });
  bind(el, "xl-confirm", function () { var res = applyImport(pendingImport); pendingImport = null; filters.finMonth = ""; filters.dashMonth = ""; /* Dashboard and the Monthly Report now default to the newest month in the books */ logActivity("import", "workbook", res.fileName, "Imported " + res.rentRecords + " rent records, " + res.expenses + " expenses, " + res.groceries + " groceries, " + res.refunds + " refunds"); saveDB(); instantReveal = true; renderApp(); toast("Workbook imported — everything now follows " + monthLabel(res.newLatest) + ": present residents, rooms & beds, rent, EB, expenses, salaries, groceries and all totals updated (" + res.rentRecords + " rent records across " + res.months + " months)."); });
}
function normRoomKey(lbl) { return String(lbl || "").replace(/\s+/g, "").toUpperCase(); }
function applyImport(parsed) {
  // Mirrors the live CRM import: rooms rebuilt from the latest month in the
  // file, residents matched by phone (else name+room), workbook rows for the
  // imported months replaced, manual records preserved.
  var monthsInFile = parsed.sheets.map(function (s) { return s.month; });
  var roomMonths = {};
  parsed.sheets.forEach(function (sh) { sh.rows.forEach(function (row) { var lbl = roomLabelParsed(row); if (!roomMonths[lbl]) roomMonths[lbl] = {}; var cur = roomMonths[lbl][sh.month] || { total: 0, occupied: 0, block: row.block || "Main" }; cur.total++; if (!row.vacant) cur.occupied++; roomMonths[lbl][sh.month] = cur; }); });
  var roomIdByLabel = {};
  var usedRoomIds = {};
  var fileLatest = monthsInFile.slice().sort().pop();
  Object.keys(roomMonths).forEach(function (lbl) {
    var by = roomMonths[lbl]; var agg = by[fileLatest]; if (!agg) return;
    /* Match an existing room ignoring spaces and case in its label
       ("1A · ROOM1" and "1A · ROOM 1" are the same room), so a room
       re-spelled in the new month's sheet updates in place — same id,
       reserved / maintenance beds kept — instead of duplicating. */
    var key = normRoomKey(lbl);
    var existing = db.rooms.find(function (r) { return normRoomKey(r.roomNumber) === key; });
    var data = { roomNumber: lbl, block: agg.block, sharingType: agg.total + " Sharing", acType: /NON\s*AC/i.test(agg.block || "") ? "Non-AC" : "AC", totalBeds: agg.total, occupiedBeds: agg.occupied, reservedBeds: existing ? (existing.reservedBeds || 0) : 0, maintenanceBeds: existing ? (existing.maintenanceBeds || 0) : 0, status: agg.total - agg.occupied > 0 ? "Available" : "Full", source: "workbook" };
    if (existing) { Object.assign(existing, data); roomIdByLabel[key] = existing.id; usedRoomIds[existing.id] = true; }
    else { var nr = Object.assign({ id: nextId("rooms"), floor: "" }, data); db.rooms.push(nr); roomIdByLabel[key] = nr.id; usedRoomIds[nr.id] = true; }
  });
  // Rooms & beds must reflect the latest sheet in the file only: drop
  // workbook rooms that are not on that latest sheet (rooms added
  // manually in the CRM are kept). Residents or rent rows still pointing
  // at a dropped room that was only re-spelled are moved onto the room
  // that replaced it, so nobody loses their room.
  var droppedRooms = db.rooms.filter(function (r) { return r.source === "workbook" && !usedRoomIds[r.id]; });
  db.rooms = db.rooms.filter(function (r) { return r.source !== "workbook" || usedRoomIds[r.id]; });
  droppedRooms.forEach(function (old) {
    var repl = db.rooms.find(function (r) { return normRoomKey(r.roomNumber) === normRoomKey(old.roomNumber); });
    if (!repl) return;
    db.residents.forEach(function (res) { if (res.roomId === old.id) res.roomId = repl.id; });
    db.rent.forEach(function (rec) { if (rec.roomId === old.id) rec.roomId = repl.id; });
  });
  db.rent = db.rent.filter(function (r) { return !(r.source === "workbook" && monthsInFile.includes(r.month)); });
  db.expenses = db.expenses.filter(function (e) { return !(e.source === "workbook" && monthsInFile.includes(e.month)); });
  db.groceries = db.groceries.filter(function (g) { return !(g.source === "workbook" && monthsInFile.includes(g.month)); });
  db.refunds = db.refunds.filter(function (r) { return !(r.source === "workbook" && monthsInFile.includes(r.sourceMonth)); });
  var resByKey = {}; db.residents.forEach(function (r) { resByKey[r.phone ? "phone:" + r.phone : "name:" + normName(r.fullName) + "|" + (r.roomId || "")] = r; });
  var counts = { rentRecords: 0, expenses: 0, groceries: 0, refunds: 0, months: parsed.sheets.length, fileName: parsed.fileName };
  var refundByKey = {};
  parsed.sheets.forEach(function (sh) {
    sh.rows.forEach(function (row) {
      if (row.vacant) return;
      var lbl = roomLabelParsed(row); var roomId = roomIdByLabel[normRoomKey(lbl)] != null ? roomIdByLabel[normRoomKey(lbl)] : null;
      var key = row.phone ? "phone:" + row.phone : row.name ? "name:" + normName(row.name) + "|" + (roomId || "") : "missing:" + lbl;
      var res = resByKey[key];
      if (!res && row.name) {
        // Name-only rows (no phone): match the one resident with that name,
        // even if they have since moved rooms.
        var sameName = db.residents.filter(function (r) { return normName(r.fullName) === normName(row.name); });
        if (sameName.length === 1) res = sameName[0];
      }
      if (!res) {
        // Blank-name workbook rows are matched by joining date + room, or
        // fall back to the placeholder resident recorded for that room.
        res = (row.joining ? db.residents.find(function (r) { return r.joiningDate === row.joining && r.roomId === roomId; }) : null) ||
          db.residents.find(function (r) { return r.fullName === "Name not recorded in workbook" && r.roomId === roomId; });
        if (res && row.name) res.fullName = titleCase(row.name);
      }
      if (!res) {
        res = { id: nextId("residents"), residentCode: "", fullName: row.name ? titleCase(row.name) : "Name not recorded in workbook", phone: row.phone, altPhone: null, parentContact: null, emergencyContact: null, email: null, joiningDate: row.joining, roomId: roomId, bedNumber: null, sharingType: roomId ? (roomById(roomId) || {}).sharingType : null, acType: /NON\s*AC/i.test(row.block || "") ? "Non-AC" : "AC", monthlyRent: row.rent, maintenance: 0, securityDeposit: 0, paymentStatus: "Pending", occupancyStatus: "Active", documentsNote: row.formFilled ? "Form filled: " + row.formFilled : null, remarks: row.nameMissing ? "Name cell was blank in the workbook; please verify and correct." : null, source: "workbook" };
        res.residentCode = "SH-" + String(res.id).padStart(3, "0");
        db.residents.push(res); resByKey[key] = res;
      }
      if (res.source === "workbook") { res.roomId = roomId; res.monthlyRent = row.rent; }
      var mapped = window.WorkbookParser.mapPaid(row.paidRaw, row.rent, row.eb, row.total);
      var parts = []; if (row.remarks) parts.push(row.remarks); if (row.paidRaw && /^(RENT ONLY|NO EB|PAID\d+)$/i.test(row.paidRaw.trim())) parts.push("Workbook PAID entry: " + row.paidRaw); if (row.lateFineRaw) parts.push("Late payment fine column: " + row.lateFineRaw); if (row.joiningRaw) parts.push("Joining date as written: " + row.joiningRaw);
      db.rent.push({ id: nextId("rent"), residentId: res.id, roomId: roomId, month: sh.month, rentAmount: row.rent, ebAmount: row.eb, maintenanceAmount: 0, otherCharges: 0, lateFine: row.lateFine || 0, totalDue: row.total, amountPaid: mapped.amountPaid, paymentStatus: mapped.status, paymentDate: null, paymentMethod: null, transactionRef: null, maintenanceDue: row.maintenanceDue, remarks: parts.length ? parts.join(" · ") : null, source: "workbook" });
      counts.rentRecords++;
    });
    sh.expenses.forEach(function (e) { db.expenses.push({ id: nextId("expenses"), expenseDate: sh.month + "-01", month: sh.month, category: e.category, description: e.description, amount: e.amount, vendor: null, paymentMethod: null, invoiceRef: null, remarks: null, source: "workbook" }); counts.expenses++; });
    sh.groceries.forEach(function (g) { db.groceries.push({ id: nextId("groceries"), purchaseDate: sh.month + "-01", month: sh.month, itemName: g.shop + " groceries", category: "Other Groceries", quantity: 1, unit: "lot", price: g.amount, shopName: g.shop, paymentStatus: "Paid", invoiceRef: null, remarks: null, source: "workbook" }); counts.groceries++; });
    sh.refunds.forEach(function (rf) { if (normName(rf.name) !== "refunds") refundByKey[normName(rf.name) + "|" + (rf.note || "")] = { name: rf.name, note: rf.note, month: sh.month }; });
    var meta = { month: sh.month, sheetName: sh.sheetName, sheetRentTotal: sh.sheetTotals ? sh.sheetTotals.rent : null, sheetEbTotal: sh.sheetTotals ? sh.sheetTotals.eb : null, sheetGrandTotal: sh.sheetTotals ? sh.sheetTotals.total : null, computedRentTotal: sh.rows.filter(function (r) { return !r.vacant; }).reduce(function (s, r) { return s + r.rent; }, 0), computedEbTotal: sh.rows.filter(function (r) { return !r.vacant; }).reduce(function (s, r) { return s + r.eb; }, 0), records: sh.rows.filter(function (r) { return !r.vacant; }).length };
    db.monthsMeta = (db.monthsMeta || []).filter(function (m) { return m.month !== sh.month; }); db.monthsMeta.push(meta); db.monthsMeta.sort(function (a, b) { return a.month < b.month ? -1 : 1; });
  });
  Object.keys(refundByKey).forEach(function (k) {
    var rf = refundByKey[k]; var match = db.residents.find(function (r) { return normName(r.fullName) === normName(rf.name); });
    db.refunds.push({ id: nextId("refunds"), residentId: match ? match.id : null, residentName: titleCase(rf.name), phone: match ? match.phone : null, roomNumber: match ? roomLabelOf(match) : null, joiningDate: match ? match.joiningDate : null, vacatingDate: null, securityDeposit: 0, expectedRefund: null, outstandingDues: 0, damageCharges: 0, otherDeductions: 0, deductionReason: null, amountRefunded: 0, refundPaymentDate: null, refundMethod: null, transactionRef: null, status: "Refund Pending", sourceMonth: rf.month, remarks: rf.note ? rf.note + " (from workbook sheet for " + rf.month + ")" : "Refund noted in workbook sheet for " + rf.month, source: "workbook" });
    counts.refunds++;
  });
  /* Keep every resident's headline figures in step with the newest
     month now in the books: the payment status shown in Residents
     comes from that month's rent record, and sharing / AC follow the
     room the newest sheet places them in. This is what makes a
     next-month upload change Residents, Rooms, Finance and the
     Last 6 Months / Last 1 Year totals together. */
  var newLatest = latestMonth();
  db.rent.filter(function (r) { return r.month === newLatest; }).forEach(function (rec) {
    var res = residentById(rec.residentId); if (!res) return;
    res.paymentStatus = rec.paymentStatus;
    var rm = roomById(res.roomId);
    if (rm) { res.sharingType = rm.sharingType; res.acType = rm.acType; }
  });
  /* …and every other resident's status follows their own most recent
     record too, so the whole Residents screen is correct the moment
     the import finishes. */
  syncResidentPaymentStatuses();
  counts.newLatest = newLatest;
  return counts;
}
function roomLabelParsed(row) { if (row.block && row.room) return row.block + " · " + row.room; return row.block || row.room || "Unassigned"; }
function exportCSV(kind) {
  var name = "springhomestays-" + kind + "-" + todayISO() + ".csv", csv = "";
  if (kind === "residents") csv = toCSV(["Code", "Name", "Phone", "Room", "Sharing", "AC", "Rent", "Deposit", "Payment", "Status", "Joined"], presentResidents().map(function (r) { return [r.residentCode, r.fullName, r.phone, roomLabelOf(r), r.sharingType, r.acType, r.monthlyRent, r.securityDeposit, r.paymentStatus, r.occupancyStatus, r.joiningDate]; }));
  else if (kind === "rent" || kind === "pending") { var rows = db.rent.filter(function (r) { return kind === "rent" || r.totalDue - r.amountPaid > 0; }); csv = toCSV(["Month", "Resident", "Phone", "Room", "Rent", "EB", "Total Due", "Amount Paid", "Pending", "Status"], rows.map(function (r) { var res = residentById(r.residentId); return [r.month, res ? res.fullName : "", res ? res.phone : "", res ? roomLabelOf(res) : "", r.rentAmount, r.ebAmount, r.totalDue, r.amountPaid, Math.max(0, r.totalDue - r.amountPaid), r.paymentStatus]; })); }
  else if (kind === "eb") csv = toCSV(["Month", "Resident", "Phone", "EB Amount", "Total Due", "Amount Paid", "EB Paid", "EB Pending", "Status"], db.rent.map(function (r) { var res = residentById(r.residentId); return [r.month, res ? res.fullName : "", res ? res.phone : "", r.ebAmount, r.totalDue, r.amountPaid, ebPaidOf(r), Math.max(0, r.ebAmount - ebPaidOf(r)), r.paymentStatus]; }));
  else if (kind === "refunds") csv = toCSV(["Resident", "Phone", "Room", "Vacating", "Deposit", "Deductions", "Final Refund", "Refunded", "Pending", "Status"], db.refunds.map(function (r) { return [r.residentName, r.phone, r.roomNumber, r.vacatingDate, r.securityDeposit, (r.outstandingDues || 0) + (r.damageCharges || 0) + (r.otherDeductions || 0), refundFinal(r), r.amountRefunded, refundPending(r), r.status]; }));
  else if (kind === "vacating") csv = toCSV(["Resident", "Room", "Phone", "Notice", "Vacating Date", "Expected Refund", "Status", "Reason"], db.vacating.map(function (n) { var res = residentById(n.residentId); return [res ? res.fullName : "", res ? roomLabelOf(res) : "", res ? res.phone : "", n.noticeDate, n.expectedVacatingDate, n.expectedRefund, n.status, n.reason]; }));
  else if (kind === "expenses") csv = toCSV(["Date", "Month", "Category", "Description", "Amount", "Vendor", "Method"], db.expenses.map(function (e) { return [e.expenseDate, e.month, e.category, e.description, e.amount, e.vendor, e.paymentMethod]; }));
  else if (kind === "groceries") csv = toCSV(["Date", "Month", "Item", "Category", "Qty", "Unit", "Amount", "Shop", "Status"], db.groceries.map(function (g) { return [g.purchaseDate, g.month, g.itemName, g.category, g.quantity, g.unit, g.price, g.shopName, g.paymentStatus]; }));
  else if (kind === "finance") csv = toCSV(["Month", "Income (Collected Rent)", "Expenses", "Profit", "Expected Rent", "Pending Rent"], availableMonths().map(function (m) { var s = monthStats(m); return [m, s.collected, s.expenses, s.profit, s.expected, s.pending]; }));
  download(name, csv, "text/csv"); toast("Exported " + name);
}

/* ---------- Settings ---------- */
function renderSettings(el) {
  el.innerHTML = '<h2 class="title">Access & Settings</h2>' +
    '<div class="grid grid-2" style="margin-top:14px"><div class="card"><h3 class="font-display">Owner account</h3>' +
    '<p class="small">Username: <strong>' + esc(settings.ownerUsername) + '</strong></p>' +
    '<form id="pw-form"><label class="f"><span>Current password</span><input class="input" type="password" name="cur" required /></label>' +
    '<label class="f"><span>New password (min 8 characters)</span><input class="input" type="password" name="next" required minlength="8" /></label>' +
    '<button class="btn" type="submit">Change password</button></form>' +
    (settings.mustChangePassword ? '<p class="small" style="color:var(--gold);font-weight:600">You are still using the initial password — change it now.</p>' : "") +
    '<h4 style="margin-top:20px">Login history</h4>' + (settings.loginHistory.length ? settings.loginHistory.slice(0, 10).map(function (h) { return '<p class="small" style="margin:4px 0">' + esc(h.username) + " · " + esc(h.role) + " · " + fmtDate(h.at) + "</p>"; }).join("") : '<p class="muted">No logins recorded.</p>') + "</div>" +
    '<div class="card"><h3 class="font-display">Family accounts</h3>' +
    (isOwner() ? '<p class="small">Add family members with their own sign-in. Family Admin can manage records; Family Viewer is read-only. Accounts are stored in this browser only.</p><form id="fam-form"><div class="grid grid-2"><label class="f"><span>Name</span><input class="input" name="name" required /></label><label class="f"><span>Username</span><input class="input" name="username" required /></label><label class="f"><span>Password</span><input class="input" type="password" name="password" required minlength="8" /></label><label class="f"><span>Role</span><select class="input" name="role"><option>Family Admin</option><option>Family Viewer</option></select></label></div><button class="btn" type="submit">Add family account</button></form>' : '<p class="muted">Only the Owner manages family accounts.</p>') +
    (settings.family.length ? settings.family.map(function (f, i) { return '<div class="row" style="padding:8px 0;border-top:1px solid var(--border)"><strong>' + esc(f.name) + '</strong><span class="muted">' + esc(f.username) + " · " + esc(f.role) + " · " + (f.active === false ? "Deactivated" : "Active") + '</span><span class="spacer"></span>' + (isOwner() ? '<button class="btn ghost small" data-famtoggle="' + i + '">' + (f.active === false ? "Activate" : "Deactivate") + '</button> <button class="btn ghost small" data-famdel="' + i + '">Remove</button>' : "") + "</div>"; }).join("") : '<p class="muted" style="margin-top:10px">No family accounts yet.</p>') +
    '<p class="muted" style="margin-top:12px">Signed in as <strong>' + esc(session.role) + "</strong>. Sessions sign out automatically after 30 minutes without activity.</p></div></div>";
  el.querySelector("#pw-form").addEventListener("submit", async function (e) {
    e.preventDefault(); var fd = new FormData(e.target);
    var curHash = await sha256(String(fd.get("cur") || ""));
    var mine = session.role === "Owner" ? settings.ownerPasswordHash : (settings.family.find(function (f) { return f.username === session.username; }) || {}).passwordHash;
    if (curHash !== mine) { toast("Current password is incorrect.", true); return; }
    var next = await sha256(String(fd.get("next") || ""));
    if (session.role === "Owner") { settings.ownerPasswordHash = next; settings.mustChangePassword = false; }
    else { var fam = settings.family.find(function (f) { return f.username === session.username; }); if (fam) fam.passwordHash = next; }
    saveSettings(); toast("Password changed."); renderApp(true);
  });
  if (isOwner()) {
    var ff = el.querySelector("#fam-form");
    if (ff) ff.addEventListener("submit", async function (e) { e.preventDefault(); var fd = new FormData(e.target); settings.family.push({ name: String(fd.get("name")), username: String(fd.get("username")).trim(), passwordHash: await sha256(String(fd.get("password"))), role: String(fd.get("role")), active: true }); saveSettings(); toast("Family account added."); renderApp(); });
    el.querySelectorAll("[data-famtoggle]").forEach(function (b) { b.addEventListener("click", function () { var f = settings.family[+b.getAttribute("data-famtoggle")]; f.active = f.active === false ? true : false; saveSettings(); instantReveal = true; renderApp(); }); });
    el.querySelectorAll("[data-famdel]").forEach(function (b) { b.addEventListener("click", function () { settings.family.splice(+b.getAttribute("data-famdel"), 1); saveSettings(); instantReveal = true; renderApp(); }); });
  }
}

/* ---------- boot ---------- */
(async function boot() {
  await initSettings();
  loadDB();
  try { var raw = sessionStorage.getItem(SES_KEY); if (raw) session = JSON.parse(raw); } catch (e) { session = null; }
  if (session) startIdleTimer();
  renderApp();
})();
