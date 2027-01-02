/* =========================================================
   OLC Database — app
   ========================================================= */
(() => {
"use strict";

const CFG = window.OLC_CONFIG;
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

/* ---------------- state ---------------- */
const S = {
  session: null,
  profile: null,
  settings: { app_name: "OLC Database", motd: "" },
  route: "home",
  pendingCount: 0,
  reviewCount: 0,
  installPrompt: null,
  clockTimer: null
};

/* ---------------- helpers ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const emailFor = (u) => `${u.trim().toLowerCase()}@${CFG.emailDomain}`;
const pwFor = (pin) => `olc#${pin}#pin`;
const isMod = () => S.profile && ["mod", "admin"].includes(S.profile.role);
const isAdmin = () => S.profile && S.profile.role === "admin";
const hasIml = () => S.profile && (S.profile.iml || S.profile.role === "admin");
const hasCompanion = () => S.profile && (S.profile.companion || S.profile.role === "admin");
const hasSnapshot = () => S.profile && (S.snapshot || S.profile.role === "admin");
const fmtDate = (d) => new Date(d).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
const fmtDateTime = (d) => new Date(d).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const logo = () => S.settings.logo_url || "icon-512.png";
const errMsg = (e) => (e && (e.message || e.error_description)) || "Something went wrong";

function timeLeft(to) {
  let s = Math.max(0, Math.floor((new Date(to) - Date.now()) / 1000));
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  return `${m}m`;
}

function toast(msg, bad = false) {
  const t = document.createElement("div");
  t.className = "toast" + (bad ? " bad" : "");
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

function modal(html, onMount, opts = {}) {
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  // Dialogs with a text box sit at the top, so the phone keyboard can't cover what's typed.
  if (opts.top || /<input\b/.test(html)) wrap.classList.add("modal-top");
  const close = () => wrap.remove();
  if (!opts.sticky) wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
  document.body.appendChild(wrap);
  onMount && onMount(wrap, close);
  return close;
}

function confirmBox({ title, body = "", ok = "Confirm", danger = false }) {
  return new Promise((resolve) => {
    modal(`<h3>${esc(title)}</h3>${body ? `<p>${esc(body)}</p>` : ""}
      <div class="btns"><button class="btn" data-no>Cancel</button>
      <button class="btn ${danger ? "danger" : "primary"}" data-yes>${esc(ok)}</button></div>`,
      (w, close) => {
        $("[data-no]", w).onclick = () => { close(); resolve(false); };
        $("[data-yes]", w).onclick = () => { close(); resolve(true); };
      });
  });
}

function pinBox(title, body) {
  return new Promise((resolve) => {
    modal(`<h3>${esc(title)}</h3><p>${esc(body)}</p>
      <input class="input pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="••••">
      <div class="err"></div>
      <div class="btns"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Save</button></div>`,
      (w, close) => {
        const inp = $("input", w);
        setTimeout(() => inp.focus(), 50);
        $("[data-no]", w).onclick = () => { close(); resolve(null); };
        $("[data-yes]", w).onclick = () => {
          if (!/^\d{4}$/.test(inp.value)) { $(".err", w).textContent = "PIN must be 4 digits"; return; }
          close(); resolve(inp.value);
        };
      });
  });
}

function btnBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.textContent = label || "Working…"; }
  else { btn.disabled = false; btn.innerHTML = btn.dataset.label || btn.innerHTML; }
}

/* ---------------- icons ---------------- */
const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  menu: I('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  home: I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  log: I('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
  victim: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/><path d="M17 3l4 4M21 3l-4 4"/>'),
  crypto: I('<circle cx="12" cy="12" r="9"/><path d="M9 8h4.5a2 2 0 010 4H9h5a2 2 0 010 4H9V8zM11 6v2M11 16v2"/>'),
  lookup: I('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>'),
  software: I('<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 9l3 2.5L7 14M12 14h5"/><path d="M8 21h8"/>'),
  spam: I('<path d="M4 7l8 6 8-6"/><rect x="3" y="5" width="18" height="14" rx="2"/>'),
  siphon: I('<path d="M12 3v8"/><path d="M8 7l4 4 4-4"/><path d="M5 14c0 4 3 7 7 7s7-3 7-7"/>'),
  leads: I('<path d="M12 21s-7-6.5-7-11a7 7 0 0114 0c0 4.5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  mod: I('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>'),
  review: I('<path d="M9 4h6l1 2h3v15H5V6h3l1-2z"/><path d="M9 13l2 2 4-4"/>'),
  top: I('<path d="M8 21h8M12 17v4"/><path d="M7 4h10v5a5 5 0 01-10 0V4z"/><path d="M17 6h3v2a3 3 0 01-3 3M7 6H4v2a3 3 0 003 3"/>'),
  settings: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-1.8-.3 1.6 1.6 0 00-1 1.5V21a2 2 0 01-4 0v-.1a1.6 1.6 0 00-1-1.5 1.6 1.6 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.6 1.6 0 00.3-1.8 1.6 1.6 0 00-1.5-1H3a2 2 0 010-4h.1a1.6 1.6 0 001.5-1 1.6 1.6 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.6 1.6 0 001.8.3H9a1.6 1.6 0 001-1.5V3a2 2 0 014 0v.1a1.6 1.6 0 001 1.5 1.6 1.6 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.6 1.6 0 00-.3 1.8V9a1.6 1.6 0 001.5 1H21a2 2 0 010 4h-.1a1.6 1.6 0 00-1.5 1z"/>'),
  dots: I('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  copy: I('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h8"/>'),
  check: I('<path d="M5 12l5 5 9-10"/>'),
  download: I('<path d="M12 4v11M7 10l5 5 5-5"/><path d="M5 20h14"/>'),
  upload: I('<path d="M12 16V5M7 10l5-5 5 5"/><path d="M5 20h14"/>'),
  build: I('<path d="M14 6l4 4M3 21l3-1 11-11-2-2L4 18l-1 3z"/>'),
  device: I('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
  leveling: I('<path d="M4 20h4v-5H4zM10 20h4V10h-4zM16 20h4V4h-4z"/>'),
  history: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  process: I('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h2M7 13h2M7 17h2M12 9h5M12 13h5M12 17h3"/>'),
  myleads: I('<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>'),
  pleads: I('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
  route: I('<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 000-6H9a3 3 0 010-6h7"/>'),
  direct: I('<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M7.5 16.5L16.5 7.5"/>'),
  coverage: I('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 17.5l2 2 4-4"/>'),
  contrib: I('<path d="M12 3v12"/><path d="M8 11l4 4 4-4"/><rect x="4" y="17" width="16" height="4" rx="1"/>'),
  calc: I('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h8"/>'),
  builder: I('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'),
  list: I('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>'),
  mail: I('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>'),
  formulas: I('<path d="M5 4h14v16H5z"/><path d="M8 8h3M9.5 6.5v3M13 8h3M8 14l3 3M11 14l-3 3M13 15.5h3"/>'),
  trash: I('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/>'),
  reboot: I('<path d="M4 4v6h6"/><path d="M5.5 15a7 7 0 102-8.1L4 10"/>'),
  farm: I('<path d="M12 21V11"/><path d="M12 11c0-4 3-6 7-6 0 4-3 6-7 6z"/><path d="M12 14c0-3-2.5-5-6-5 0 3 2.5 5 6 5z"/><path d="M5 21h14"/>'),
  camera: I('<path d="M3.5 8h3.2l1.8-2.6h7l1.8 2.6h3.2v11h-17z"/><circle cx="12" cy="13.2" r="3.4"/>')
};

/* ---------------- routes ---------------- */
const NAV = [
  { sec: "Main" },
  { id: "home", label: "Home", icon: "home" },
  { sec: "Logs" },
  { id: "logs", label: "My Logs", icon: "log" },
  { id: "victim", label: "Victim Logs", icon: "victim" },
  { id: "process", label: "Process List", icon: "process" },
  { sec: "My Info" },
  { id: "device", label: "My Device", icon: "device" },
  { id: "leveling", label: "Leveling Guide", icon: "leveling" },
  { id: "history", label: "Level History", icon: "history" },
  { id: "myleads", label: "My Process Leads", icon: "myleads" },
  { sec: "Tracking" },
  { id: "crypto", label: "Crypto", icon: "crypto" },
  { id: "lookup", label: "Lookup", icon: "lookup" },
  { id: "software", label: "Software", icon: "software" },
  { id: "spam", label: "Spam", icon: "spam" },
  { id: "siphon", label: "Siphon", icon: "siphon" },
  { id: "leads", label: "Log Leads", icon: "leads" },
  { id: "pleads", label: "Process Leads", icon: "pleads" },
  { id: "reboot", label: "Last Reboot", icon: "reboot" },
  { id: "farm", label: "Farming", icon: "farm" },
  { sec: "Crew" },
  { id: "contrib", label: "Contributions", icon: "contrib" },
  { id: "calc", label: "Calculator", icon: "calc" },
  { id: "builder", label: "Character Builder", icon: "builder" },
  { id: "mod", label: "Mod Tools", icon: "mod", modOnly: true },
  { id: "review", label: "Mod Review", icon: "review", modOnly: true },
  { id: "coverage", label: "Software Coverage", icon: "coverage", modOnly: true },
  { id: "top", label: "Server Top 25", icon: "top", adminOnly: true },
  { id: "import", label: "Import IPs", icon: "upload", adminOnly: true },
  { sec: "You" },
  { id: "settings", label: "Settings", icon: "settings" },
  { id: "iml", label: "IP Master List", icon: "list", imlOnly: true },
  { id: "aml", label: "Admin Master List", icon: "list", adminOnly: true },
  { id: "companion", label: "Companion", icon: "device", companionOnly: true },
  { id: "snapshot", label: "Snapshot", icon: "camera", snapshotOnly: true },
  { id: "formulas", label: "Formulas", icon: "formulas", adminOnly: true },
  { id: "messages", label: "Messages", icon: "mail", adminOnly: true },
  { id: "deleted", label: "Deleted Items", icon: "trash", adminOnly: true },
  { id: "contact", label: "Contact Admin", icon: "mail", notAdmin: true }
];

const SOON_TEXT = {
  logs: ["Paste your own log", "Records visits, thefts, and who hit you", "Pairs IPs with wallet IDs automatically"],
  victim: ["Paste a victim's log", "Finds their targets and attackers", "Feeds the shared Log Leads list"],
  crypto: ["Today, this week, all time", "Your top 25 targets by total or average", "Cleanup checker for weak targets", "Proxied bucket and crypto stolen from you"],
  lookup: ["Search any wallet ID or IP", "Current and previous 5 IPs", "Flag scrambled or incorrect"],
  software: ["Paste or keypad entry for 10 programs", "Search a program at a level", "Search All at a level, best matches first"],
  spam: ["Paste your 64 spam slots", "Missing-slot check", "10 lowest-firewall suggestions", "Inactive spam list"],
  siphon: ["Paste your siphon list", "Level, %, amount and age per IP"],
  leads: ["IPs found in victim logs", "Amounts stolen both ways", "Copy, mark scrambled, or remove"],
  top: ["Top 25 across all members", "Crypto and siphon, day / week / all time"]
};

function go(route) {
  if (location.hash !== "#/" + route) location.hash = "#/" + route;
  else render();
}

function routeFromHash() {
  const parts = (location.hash.replace(/^#\/?/, "") || "home").split("?")[0].split("/");
  const r = parts[0];
  S.arg = parts[1] ? decodeURIComponent(parts[1]) : null;
  if (r === "ip" && S.arg) return "ip";
  if (r === "add") return "add";
  const item = NAV.find((n) => n.id === r);
  if (!item) return "home";
  if (item.modOnly && !isMod()) return "home";
  if (item.adminOnly && !isAdmin()) return "home";
  if (item.notAdmin && isAdmin()) return "messages";
  if (item.companionOnly && !hasCompanion()) return "home";
  if (item.imlOnly && !hasIml()) return "home";
  if (item.snapshotOnly && !hasSnapshot()) return "home";
  return r;
}

/* ---------------- theme ---------------- */
const THEMES = [
  { id: "green", name: "Terminal Green", c: ["#050a07", "#34f08a", "#d6f5e2"] },
  { id: "amber", name: "Amber", c: ["#0a0703", "#ffb43d", "#ffe8c2"] },
  { id: "blue", name: "Cyber Blue", c: ["#04070f", "#33d6ff", "#dbe9ff"] },
  { id: "red", name: "Red Alert", c: ["#0b0405", "#ff4458", "#ffe0e2"] },
  { id: "light", name: "Light", c: ["#f3f6f4", "#0f9d58", "#0f2219"] }
];
function applyTheme(id) {
  const t = THEMES.find((x) => x.id === id) ? id : "green";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("olc-theme", t); } catch (e) {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = THEMES.find((x) => x.id === t).c[0];
}

/* ---------------- data ---------------- */
async function loadSettings() {
  const { data } = await sb.from("app_settings").select("*").eq("id", 1).maybeSingle();
  if (data) S.settings = data;
  document.title = S.settings.app_name;
}
async function loadProfile() {
  const uid = S.session?.user?.id;
  if (!uid) { S.profile = null; return; }
  const { data } = await sb.from("profiles").select("*").eq("id", uid).maybeSingle();
  S.profile = data || null;
  if (S.profile) applyTheme(S.profile.theme);
  S.snapshot = false;
  if (S.profile && S.profile.role !== "admin") {
    try { const { data: on } = await sb.rpc("snapshot_allowed"); S.snapshot = !!on; } catch (e) {}
  }
}
/* Open 100/hr spam reports, leaving out IPs marked scrambled since they were reported
   (a scrambled IP can't be found in the game, so there's nothing to check). */
async function openSpamReports(limit = 100) {
  const { data, error } = await sb.from("possible_spam").select("*").eq("dismissed", false).order("per_hour", { ascending: false }).limit(limit);
  if (error) return { data: [], error };
  const list = data || [];
  if (!list.length) return { data: list, error: null };
  const scr = new Set();
  const ips = list.map((p) => p.ip);
  for (let i = 0; i < ips.length; i += 150) {
    const { data: t } = await sb.from("targets").select("ip").eq("scrambled", true).in("ip", ips.slice(i, i + 150));
    (t || []).forEach((x) => scr.add(x.ip));
  }
  return { data: list.filter((p) => !scr.has(p.ip)), error: null };
}
async function loadPendingCount() {
  if (!isMod()) { S.pendingCount = 0; S.reviewCount = 0; return; }
  const [a, b, c] = await Promise.all([
    sb.from("profiles").select("id", { count: "exact", head: true }).eq("approved", false),
    sb.from("flags").select("id", { count: "exact", head: true }).eq("resolved", false),
    openSpamReports(1000)
  ]);
  S.pendingCount = a.count || 0;
  S.reviewCount = (b.count || 0) + (c.data || []).length;
  if (isAdmin()) {
    let m = await sb.from("admin_messages").select("id", { count: "exact", head: true }).eq("from_admin", false);
    if (m.error) m = await sb.from("admin_messages").select("id", { count: "exact", head: true });   // before v1.30
    S.msgCount = m.error ? 0 : m.count || 0;           // 0 until the v1.26 update is run
  }
}

/* =========================================================
   AUTH SCREENS
   ========================================================= */
function renderAuth(mode = "login", msg = "") {
  stopClock();
  document.body.innerHTML = `
  <div class="auth">
    <div class="hero">
      <img src="${esc(logo())}" alt="">
      <h1>${esc(S.settings.app_name)}<span class="cur">_</span></h1>
      <div class="sub">Crew tracker for Hack Ex 2</div>
    </div>
    <div class="seg">
      <button data-mode="login" class="${mode === "login" ? "on" : ""}">Log in</button>
      <button data-mode="signup" class="${mode === "signup" ? "on" : ""}">Create account</button>
    </div>
    <form class="card" id="authForm" autocomplete="on">
      ${mode === "signup" ? `<div class="term">&gt; New accounts need approval from a <b>Mod</b> or the <b>Admin</b> before they can see crew data.</div>` : ""}
      <label class="f"><span>Username</span>
        <input class="input" name="u" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="20" required></label>
      <label class="f"><span>4-digit PIN</span>
        <input class="input pin" name="p" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4"
          autocomplete="${mode === "signup" ? "new-password" : "current-password"}" placeholder="••••" required></label>
      ${mode === "signup" ? `<label class="f"><span>Confirm PIN</span>
        <input class="input pin" name="p2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="new-password" placeholder="••••" required></label>` : ""}
      <div class="err" id="authErr">${esc(msg)}</div>
      <button class="btn primary block" type="submit">${mode === "signup" ? "Create account" : "Log in"}</button>
      ${mode === "signup" ? `<div class="hint">3–20 characters: letters, numbers, dot, dash, underscore.</div>` : `<div class="hint">You'll stay logged in on this device until you log out.</div>`}
    </form>
    <div id="toasts" class="toasts"></div>
  </div>`;
  $$("[data-mode]").forEach((b) => (b.onclick = () => renderAuth(b.dataset.mode)));
  $("#authForm").onsubmit = (e) => { e.preventDefault(); mode === "signup" ? doSignup(e.target) : doLogin(e.target); };
}

async function doLogin(f) {
  const u = f.u.value.trim(), p = f.p.value, err = $("#authErr"), btn = $("button[type=submit]", f);
  err.textContent = "";
  if (!u) return (err.textContent = "Enter your username");
  if (!/^\d{4}$/.test(p)) return (err.textContent = "PIN must be 4 digits");
  btnBusy(btn, true, "Logging in…");
  try {
    const { data: locked } = await sb.rpc("login_check", { p_username: u });
    if (locked > 0) { err.textContent = `Too many wrong PINs. Try again in ${Math.ceil(locked / 60)} min.`; return; }
    const { data, error } = await sb.auth.signInWithPassword({ email: emailFor(u), password: pwFor(p) });
    if (error) {
      const { data: left } = await sb.rpc("login_failed", { p_username: u });
      err.textContent = left > 0 ? `Wrong username or PIN. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong PINs. Locked for 15 minutes.";
      return;
    }
    S.session = data.session;
    sb.rpc("login_ok");
    await enter();
  } catch (e) { err.textContent = errMsg(e); }
  finally { btnBusy(btn, false); }
}

async function doSignup(f) {
  const u = f.u.value.trim(), p = f.p.value, p2 = f.p2.value, err = $("#authErr"), btn = $("button[type=submit]", f);
  err.textContent = "";
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(u)) return (err.textContent = "Username must be 3–20 letters, numbers, dot, dash or underscore");
  if (!/^\d{4}$/.test(p)) return (err.textContent = "PIN must be 4 digits");
  if (p !== p2) return (err.textContent = "PINs don't match");
  btnBusy(btn, true, "Creating…");
  try {
    const { error } = await sb.rpc("signup", { p_username: u, p_pin: p });
    if (error) { err.textContent = errMsg(error); return; }
    const { data, error: e2 } = await sb.auth.signInWithPassword({ email: emailFor(u), password: pwFor(p) });
    if (e2) { renderAuth("login", "Account created. Log in to continue."); return; }
    S.session = data.session;
    await enter();
  } catch (e) { err.textContent = errMsg(e); }
  finally { btnBusy(btn, false); }
}

function renderPending() {
  stopClock();
  document.body.innerHTML = `
  <div class="auth">
    <div class="hero"><img src="${esc(logo())}" alt=""><h1>Awaiting approval<span class="cur">_</span></h1></div>
    <div class="card">
      <div class="term">&gt; Account <b>${esc(S.profile.username)}</b> created.<br>&gt; A Mod or the Admin needs to approve it.<br>&gt; Status: <b>PENDING</b></div>
      <p class="muted small" style="margin-top:0">Let a Mod know you've signed up. Once approved, tap Check again.</p>
      <button class="btn primary block" id="recheck">Check again</button>
      <button class="btn ghost block" id="out" style="margin-top:8px">Log out</button>
    </div>
    <div id="toasts" class="toasts"></div>
  </div>`;
  $("#recheck").onclick = async () => {
    await loadProfile();
    if (S.profile?.approved) enter(); else toast("Still pending");
  };
  $("#out").onclick = logout;
}

async function logout() {
  await sb.auth.signOut();
  S.session = null; S.profile = null;
  renderAuth("login");
}

/* =========================================================
   SHELL
   ========================================================= */
async function enter() {
  await loadProfile();
  if (!S.profile) { await sb.auth.signOut(); renderAuth("login", "Account not found. It may have been deleted."); return; }
  if (!S.profile.approved) { renderPending(); return; }
  await loadSettings();
  buildShell();
  applyHomeIcon();
  render();
  processLogInbox();
}

function buildShell() {
  document.body.innerHTML = `
  <header class="topbar">
    <button class="icon-btn" id="menuBtn" aria-label="Menu">${ICON.menu}</button>
    <div class="topbar-title"><div class="t1" id="pageTitle"></div><div class="t2" id="appName"></div></div>
    <img class="topbar-logo" src="${esc(logo())}" alt="">
  </header>
  <div class="scrim" id="scrim"></div>
  <nav class="drawer" id="drawer" aria-label="Menu">
    <div class="drawer-head">
      <img src="${esc(logo())}" alt="">
      <div><div class="n" id="drawerName"></div><div class="u">${esc(S.profile.username)} · <span class="badge ${S.profile.role}">${S.profile.role}</span></div></div>
    </div>
    <div class="nav" id="nav"></div>
    <div class="drawer-foot">v${esc(CFG.version)} · game time UTC</div>
  </nav>
  <main id="main"></main>
  <div id="toasts" class="toasts"></div>`;
  $("#menuBtn").onclick = openDrawer;
  $("#scrim").onclick = closeDrawer;
  let sx = null;
  $("#drawer").addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
  $("#drawer").addEventListener("touchend", (e) => { if (sx !== null && sx - e.changedTouches[0].clientX > 60) closeDrawer(); sx = null; });
}

function renderNav() {
  const items = NAV.filter((n) => !(n.modOnly && !isMod()) && !(n.adminOnly && !isAdmin()) && !(n.notAdmin && isAdmin()) && !(n.companionOnly && !hasCompanion()) && !(n.imlOnly && !hasIml()) && !(n.snapshotOnly && !hasSnapshot()));
  $("#nav").innerHTML = items.map((n) => n.sec
    ? `<div class="nav-sec">${esc(n.sec)}</div>`
    : `<a href="#/${n.id}" class="${(S.route === "ip" || S.route === "add" ? "lookup" : S.route) === n.id ? "active" : ""}">${ICON[n.icon]}<span>${esc(n.label)}</span>
        ${n.id === "mod" && S.pendingCount ? `<span class="count">${S.pendingCount}</span>` : n.id === "review" && S.reviewCount ? `<span class="count">${S.reviewCount}</span>` : n.id === "messages" && S.msgCount ? `<span class="count">${S.msgCount}</span>` : n.soon ? `<span class="soon">SOON</span>` : ""}</a>`
  ).join("");
  $$("#nav a").forEach((a) => (a.onclick = closeDrawer));
  $("#drawerName").textContent = S.settings.app_name;
  $("#appName").textContent = S.settings.app_name;
}
function openDrawer() { $("#drawer").classList.add("open"); $("#scrim").classList.add("open"); }
function closeDrawer() { $("#drawer")?.classList.remove("open"); $("#scrim")?.classList.remove("open"); }

async function render() {
  if (!S.profile?.approved || !$("#main")) return;
  S.route = routeFromHash();
  stopClock();
  const item = S.route === "ip" ? { id: "ip", label: "Target" } : S.route === "add" ? { id: "add", label: "Add IP" } : NAV.find((n) => n.id === S.route);
  $("#pageTitle").textContent = item.label;
  loadPendingCount().then(renderNav);
  renderNav();
  const main = $("#main");
  main.innerHTML = `<div class="loading">Loading</div>`;
  window.scrollTo(0, 0);
  try {
    if (S.route === "home") await pageHome(main);
    else if (S.route === "settings") await pageSettings(main);
    else if (S.route === "companion") await pageCompanion(main);
    else if (S.route === "snapshot") await pageSnapshot(main);
    else if (S.route === "mod") await pageMod(main);
    else if (S.route === "review") await pageReview(main);
    else if (window.OLC_PAGES && window.OLC_PAGES[S.route]) await window.OLC_PAGES[S.route](main, S.arg);
    else pageSoon(main, item);
  } catch (e) {
    main.innerHTML = `<div class="card"><div class="card-h">Error</div><p>${esc(errMsg(e))}</p>
      <button class="btn" onclick="location.reload()">Reload</button></div>`;
  }
}

/* =========================================================
   HOME
   ========================================================= */
async function pageHome(main) {
  const now = new Date().toISOString();
  const [settingsR, pollR, checkR] = await Promise.all([
    sb.from("app_settings").select("*").eq("id", 1).maybeSingle(),
    sb.from("polls").select("*").eq("active", true).order("created_at", { ascending: false }).limit(1),
    sb.from("activity_checks").select("*").eq("closed", false).lte("starts_at", now).gt("ends_at", now)
      .order("starts_at", { ascending: false }).limit(1)
  ]);
  if (settingsR.data) S.settings = settingsR.data;
  let poll = (pollR.data || [])[0];
  if (poll && poll.ends_at && new Date(poll.ends_at) < new Date()) poll = null;
  let check = (checkR.data || [])[0];
  if (S.profile.skip_checks) { poll = null; check = null; }       // set by the Admin

  let votes = [], myResp = null;
  if (poll) votes = (await sb.from("poll_votes").select("user_id,choice").eq("poll_id", poll.id)).data || [];
  if (check) myResp = (await sb.from("activity_responses").select("check_id").eq("check_id", check.id).eq("user_id", S.profile.id).maybeSingle()).data;

  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  let dismissed = false; try { dismissed = localStorage.getItem("olc-install-dismissed") === "1"; } catch (e) {}

  main.innerHTML = `
    <div class="hero">
      <img src="${esc(logo())}" alt="OLC lizard logo">
      <h1>${esc(S.settings.app_name)}<span class="cur">_</span></h1>
      <div class="sub">Welcome back, <b>${esc(S.profile.username)}</b></div>
    </div>

    <div class="card">
      <div class="card-h">Message of the day</div>
      <div class="pre">${esc(S.settings.motd) || `<span class="muted">No message yet.</span>`}</div>
      ${S.settings.updated_by ? `<div class="tiny muted" style="margin-top:10px">— ${esc(S.settings.updated_by)}, ${fmtDateTime(S.settings.updated_at)}</div>` : ""}
    </div>

    ${check ? `
    <div class="card warn compact">
      <div class="card-h">Activity check<span class="r">ends in ${timeLeft(check.ends_at)}</span></div>
      ${myResp
        ? `<div class="row ok-line">${ICON.check}<span>You're confirmed active</span></div>`
        : `<div class="row"><div class="grow small">${check.note ? esc(check.note) : "Confirm you're still active in the game."}</div>
           <button class="btn sm primary" id="imActive">I'm active</button></div>`}
    </div>` : ""}

    ${poll ? pollCard(poll, votes) : ""}

    ${!standalone && !dismissed ? `
    <div class="card accent" id="installCard">
      <div class="card-h">Install the app<span class="r"><button class="icon-btn" id="dismissInstall" style="width:32px;height:32px" aria-label="Dismiss">${ICON.x}</button></span></div>
      <div class="row"><div class="grow small muted">Add ${esc(S.settings.app_name)} to your home screen so it opens like a real app.</div>
      <a class="btn sm primary" href="#/settings">How</a></div>
    </div>` : ""}

    <div class="card">
      <div class="card-h">Game clock</div>
      <div class="clock">
        <div><div class="k">Game time (UTC)</div><div class="v" id="gClock">--:--</div></div>
        <div><div class="k">Day resets in</div><div class="v" id="gReset">--</div></div>
      </div>
    </div>`;

  $("#dismissInstall") && ($("#dismissInstall").onclick = () => {
    try { localStorage.setItem("olc-install-dismissed", "1"); } catch (e) {}
    $("#installCard").remove();
  });
  $("#imActive") && ($("#imActive").onclick = async (e) => {
    btnBusy(e.currentTarget, true);
    const { error } = await sb.from("activity_responses").upsert({ check_id: check.id, user_id: S.profile.id }, { onConflict: "check_id,user_id", ignoreDuplicates: true });
    if (error) { toast(errMsg(error), true); btnBusy(e.currentTarget, false); return; }
    toast("Confirmed — thanks!");
    render();
  });
  if (poll) bindPoll(poll);
  startClock();
}

/* =========================================================
   COMPANION (accounts with Companion access only)
   ========================================================= */
async function pageCompanion(main) {
  const { data: rel } = await sb.from("companion_release").select("build,updated_at").eq("id", 1).maybeSingle();
  main.innerHTML = `
    <div class="card">
      <div class="card-h">HackEX2 Companion${rel ? `<span class="r">build ${esc(rel.build)}</span>` : ""}</div>
      <p class="small muted" style="margin-top:0">The Android Companion. On your Android phone: tap Download, open the file and tap Install (it updates the app if you already have it; your macros stay). Then sign in to the app with this username and PIN.</p>
      <button class="btn primary block" id="compDl" ${rel ? "" : "disabled"}>${rel ? "Download" : "No build uploaded yet"}</button>
      <div class="hint">After this, updates come through the app's own update card. ${rel ? `Uploaded ${fmtDateTime(rel.updated_at)}.` : ""}</div>
    </div>`;
  {
    $("#compDl").onclick = async (e) => {
      const btn = e.currentTarget;
      btnBusy(btn, true, "…");
      try {
        const { data: rel, error } = await sb.from("companion_release").select("build,path").eq("id", 1).maybeSingle();
        if (error || !rel) throw new Error(error ? errMsg(error) : "No build uploaded yet");
        const { data: link, error: e2 } = await sb.storage.from("companion").createSignedUrl(rel.path, 600, { download: `HackEX2-Companion-${rel.build}.apk` });
        if (e2 || !link) throw new Error(e2 ? errMsg(e2) : "Couldn't make a download link");
        location.href = link.signedUrl;
      } catch (err) { toast(err.message || String(err), true); }
      finally { btnBusy(btn, false); }
    };
  }
}

/* =========================================================
   SNAPSHOT (members the Admin has turned Snapshot on for)
   ========================================================= */
async function pageSnapshot(main) {
  const [{ data: me, error }, { data: rel }] = await Promise.all([
    sb.rpc("my_snapshot_key"),
    sb.from("snapshot_release").select("build,updated_at").eq("id", 1).maybeSingle()
  ]);
  if (error) throw error;
  if (!me || !me.enabled) {
    main.innerHTML = `<div class="card"><div class="card-h">Snapshot</div><p class="small muted" style="margin:0">Snapshot is off for your account. Ask the Admin if you'd like it.</p></div>`;
    return;
  }
  main.innerHTML = `
    <div class="card">
      <div class="card-h">Snapshot for Android${rel ? `<span class="r">build ${esc(rel.build)}</span>` : ""}</div>
      <p class="small muted" style="margin-top:0">A camera button that floats over Hack Ex 2 and hides when the game isn't open. Tap it on a target's main screen, Apps or wallet to update their profile here, or on your log or a visitor log to read it in (the log is only copied, never cleared in the game).</p>
      <button class="btn primary block" id="snapDl" ${rel ? "" : "disabled"}>${rel ? "Download" : "No build uploaded yet"}</button>
      <div class="hint">${rel ? `Uploaded ${fmtDateTime(rel.updated_at)}. ` : ""}On your Android phone: tap Download, open the file and tap Install. To update, download again and install over it.</div>
    </div>
    <div class="card">
      <div class="card-h">Your key</div>
      <p class="small muted" style="margin-top:0">Paste this into the app the first time you open it. Keep it to yourself: anything sent with it is saved under your name.</p>
      <div class="row" style="gap:8px;align-items:center">
        <code class="mono grow" id="snapKey" style="font-size:16px;letter-spacing:1px;overflow-wrap:anywhere">${esc(me.key)}</code>
        <button class="btn" id="snapCopy">Copy</button>
      </div>
      <div class="hint">${me.last_used ? `Last used ${fmtDateTime(me.last_used)}.` : "Not used yet."}</div>
      <button class="btn block" id="snapNew" style="margin-top:10px">Make a new key</button>
    </div>
    <div class="card">
      <div class="card-h">Setting it up</div>
      <ol class="small" style="margin:0;padding-left:20px;line-height:1.6">
        <li>Install the app and open it. Paste your key and tap Save key.</li>
        <li>Tap Open Accessibility settings, find Snapshot camera and turn it on.</li>
        <li>Open Hack Ex 2. The camera appears over the game. Drag it wherever you like.</li>
        <li>Open a target's main screen first, then their Apps or wallet. Tap the camera on each.</li>
        <li>A check means it was saved; an X means it wasn't. Hold the camera to see why.</li>
        <li>Logs you send are read in the next time you open OLC Database, just like pasting them.</li>
      </ol>
    </div>`;
  $("#snapCopy").onclick = async () => {
    try { await navigator.clipboard.writeText(me.key); toast("Key copied"); }
    catch (e) { toast("Couldn't copy. Hold the key to select it.", true); }
  };
  $("#snapNew").onclick = async () => {
    if (!(await confirmBox({ title: "Make a new key?", body: "Your old key stops working right away. Paste the new one into the app.", ok: "New key" }))) return;
    const { error: e2 } = await sb.rpc("new_snapshot_key");
    if (e2) return toast(errMsg(e2), true);
    toast("New key made"); render();
  };
  if (rel) $("#snapDl").onclick = async (e) => {
    const btn = e.currentTarget;
    btnBusy(btn, true, "…");
    try {
      const { data: r, error: e1 } = await sb.from("snapshot_release").select("build,path").eq("id", 1).maybeSingle();
      if (e1 || !r) throw new Error(e1 ? errMsg(e1) : "No build uploaded yet");
      const { data: link, error: e2 } = await sb.storage.from("snapshot").createSignedUrl(r.path, 600, { download: `Snapshot-${r.build}.apk` });
      if (e2 || !link) throw new Error(e2 ? errMsg(e2) : "Couldn't make a download link");
      location.href = link.signedUrl;
    } catch (err) { toast(err.message || String(err), true); }
    finally { btnBusy(btn, false); }
  };
}

function pollCard(poll, votes) {
  const total = votes.length;
  const mine = votes.find((v) => v.user_id === S.profile.id);
  return `
  <div class="card" id="pollCard">
    <div class="card-h">Poll<span class="r">${total} vote${total === 1 ? "" : "s"}${poll.ends_at ? ` · ends in ${timeLeft(poll.ends_at)}` : ""}</span></div>
    <div class="poll-q">${esc(poll.question)}</div>
    ${poll.options.map((o, i) => {
      const n = votes.filter((v) => v.choice === i).length;
      const pct = total ? Math.round((n / total) * 100) : 0;
      return `<button class="opt ${mine && mine.choice === i ? "mine" : ""}" data-choice="${i}">
        <div class="bar" style="width:${mine ? pct : 0}%"></div>
        <span>${esc(o)}</span>${mine ? `<span class="pct">${pct}% · ${n}</span>` : ""}</button>`;
    }).join("")}
    <div class="tiny muted">${mine ? "Tap another option to change your vote." : "Tap an option to vote. Results show after you vote."}</div>
  </div>`;
}
function bindPoll(poll) {
  $$("#pollCard [data-choice]").forEach((b) => (b.onclick = async () => {
    const { error } = await sb.from("poll_votes").upsert(
      { poll_id: poll.id, user_id: S.profile.id, choice: Number(b.dataset.choice), voted_at: new Date().toISOString() },
      { onConflict: "poll_id,user_id" });
    if (error) return toast(errMsg(error), true);
    render();
  }));
}

function startClock() {
  const tick = () => {
    const now = new Date();
    const c = $("#gClock"), r = $("#gReset");
    if (!c) return stopClock();
    c.textContent = now.toISOString().slice(11, 16);
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
    r.textContent = timeLeft(next);
  };
  tick();
  S.clockTimer = setInterval(tick, 15000);
}
function stopClock() { if (S.clockTimer) clearInterval(S.clockTimer); S.clockTimer = null; }

/* =========================================================
   SETTINGS
   ========================================================= */
async function pageSettings(main) {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  const cur = document.documentElement.dataset.theme;
  main.innerHTML = `
    <div class="card">
      <div class="card-h">Account</div>
      <div class="row"><div class="grow"><div class="who" style="font-size:17px;font-weight:700">${esc(S.profile.username)}</div>
        <div class="tiny muted">Member since ${fmtDate(S.profile.created_at)}</div></div>
        <span class="badge ${S.profile.role}">${S.profile.role}</span></div>
    </div>

    <div class="card">
      <div class="card-h">Theme</div>
      <div class="themes">${THEMES.map((t) => `
        <button class="theme-pick ${cur === t.id ? "on" : ""}" data-theme-id="${t.id}">
          <div class="sw" style="background:${t.c[0]}"><i style="width:40%;background:${t.c[1]}"></i><i style="width:25%;background:${t.c[2]};opacity:.7"></i></div>
          <b>${t.name}</b></button>`).join("")}</div>
    </div>

    <div class="card">
      <div class="card-h">Install on your phone</div>
      ${standalone ? `<div class="row" style="color:var(--accent)">${ICON.check}<b>Installed — you're using the app.</b></div>` : `
        <button class="btn primary block" id="installBtn" ${S.installPrompt ? "" : "hidden"}>${ICON.download} Install app</button>
        <div class="small" ${S.installPrompt ? "hidden" : ""} id="installHow">
          ${ios ? `<b>iPhone (Safari):</b><ol style="margin:6px 0 0;padding-left:20px;line-height:1.8">
              <li>Tap the <b>Share</b> button (square with arrow).</li>
              <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
              <li>Tap <b>Add</b>.</li></ol>`
            : `<b>Android (Chrome):</b><ol style="margin:6px 0 0;padding-left:20px;line-height:1.8">
              <li>Tap the <b>⋮</b> menu at the top right.</li>
              <li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>
              <li>Tap <b>Install</b>.</li></ol>`}
        </div>`}
    </div>

    <div class="card">
      <div class="card-h">Home screen icon<span class="r">iPhone only</span></div>
      <div class="ic-note">${ios ? "Pick the icon your iPhone shows, then add the app to your Home Screen again." : "iPhone only. Android uses the crew's phone icon, set by the Mods."}</div>
      <div class="ic-opts">
        ${[["logo", logo(), "Copy the app's logo", "Whatever logo the app shows now"],
           ["custom", S.profile.home_icon === "custom" && S.profile.home_icon_at ? myHomeIcon() : "", "Upload your own", "Square PNG or JPG, at least 180×180 (512×512 is best). Cropped to a square."],
           ["", phoneIcon(180), "Default", "The crew's phone icon"]].map(([k, img, t, d]) => `
          <button class="ic-opt ${(S.profile.home_icon || "") === k ? "on" : ""}" data-hicon="${k}">
            ${img ? `<img src="${esc(img)}" alt="">` : `<span class="ph">＋</span>`}
            <span class="grow"><b>${t}</b><span>${d}</span></span>${(S.profile.home_icon || "") === k ? `<span class="chk">${ICON.check}</span>` : ""}</button>`).join("")}
      </div>
      <input type="file" accept="image/*" id="homeIconFile" hidden>
      <hr class="sep">
      <div class="small"><b>To use it on iPhone:</b>
        <ol style="margin:6px 0 0;padding-left:20px;line-height:1.8">
          <li>Remove ${esc(S.settings.app_name)} from your Home Screen (press and hold → Remove App).</li>
          <li>Open this site in <b>Safari</b> and log in.</li>
          <li>Tap <b>Share</b> → <b>Add to Home Screen</b> → <b>Add</b>.</li></ol></div>
      <div class="hint">Your phone keeps the icon it had when you added the app.</div>
    </div>

    <div class="card" id="discordCard">
      <div class="card-h">Discord</div>
      <div data-dc><div class="tiny muted">Loading…</div></div>
    </div>

    <div class="card">
      <div class="card-h">Change PIN</div>
      <form id="pinForm">
        <label class="f"><span>Current PIN</span><input class="input pin" name="o" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="current-password" placeholder="••••"></label>
        <label class="f"><span>New PIN</span><input class="input pin" name="n" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="new-password" placeholder="••••"></label>
        <label class="f"><span>Confirm new PIN</span><input class="input pin" name="n2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="new-password" placeholder="••••"></label>
        <div class="err" id="pinErr"></div>
        <button class="btn block" type="submit">Update PIN</button>
      </form>
    </div>

    <button class="btn danger block" id="logoutBtn">Log out</button>
    <div class="tiny muted" style="text-align:center;margin-top:16px">${esc(S.settings.app_name)} v${esc(CFG.version)}</div>`;

  $$("[data-theme-id]").forEach((b) => (b.onclick = async () => {
    applyTheme(b.dataset.themeId);
    $$(".theme-pick").forEach((x) => x.classList.toggle("on", x === b));
    S.profile.theme = b.dataset.themeId;
    await sb.rpc("set_theme", { p_theme: b.dataset.themeId });
  }));
  const setHome = async (choice) => {
    const { error } = await sb.rpc("set_home_icon", { p_choice: choice || null });
    if (error) return toast(/function|schema/i.test(errMsg(error)) ? "Needs the latest database update (ask the Admin)" : errMsg(error), true);
    await loadProfile(); applyHomeIcon(); toast("Home screen icon saved. Re-add the app to see it."); render();
  };
  $$("[data-hicon]").forEach((b) => (b.onclick = () => {
    if (b.dataset.hicon === "custom") $("#homeIconFile").click();
    else setHome(b.dataset.hicon);
  }));
  $("#homeIconFile").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      toast("Uploading…");
      const img = await imgFrom(f);
      if (Math.min(img.naturalWidth, img.naturalHeight) < 180) throw new Error("Image is too small (at least 180×180)");
      const blob = await iconBlob(img, 512);
      const { error } = await sb.storage.from("home-icons").upload(S.profile.id + ".png", blob, { upsert: true, contentType: "image/png", cacheControl: "60" });
      if (error) throw error;
      await setHome("custom");
    } catch (err) { toast(/bucket|policy|row-level/i.test(errMsg(err)) ? "Needs the latest database update (ask the Admin)" : errMsg(err), true); }
  };
  $("#installBtn") && ($("#installBtn").onclick = async () => {
    if (!S.installPrompt) return;
    S.installPrompt.prompt();
    await S.installPrompt.userChoice;
    S.installPrompt = null;
    render();
  });
  mountDiscord($("#discordCard [data-dc]"));
  $("#pinForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, err = $("#pinErr");
    err.textContent = "";
    if (![f.o.value, f.n.value].every((v) => /^\d{4}$/.test(v))) return (err.textContent = "PINs must be 4 digits");
    if (f.n.value !== f.n2.value) return (err.textContent = "New PINs don't match");
    const btn = $("button", f);
    btnBusy(btn, true);
    const { error } = await sb.rpc("change_my_pin", { p_old: f.o.value, p_new: f.n.value });
    btnBusy(btn, false);
    if (error) return (err.textContent = errMsg(error));
    f.reset();
    toast("PIN updated");
  };
  $("#logoutBtn").onclick = async () => {
    if (await confirmBox({ title: "Log out?", body: "You'll need your username and PIN to log back in.", ok: "Log out", danger: true })) logout();
  };
}

/* Settings › Discord: link this account to Discord with a one-time code */
async function mountDiscord(box) {
  const { data: link, error } = await sb.rpc("discord_my_link");
  if (!box.isConnected) return;
  if (error) { box.innerHTML = `<div class="tiny muted">${esc(errMsg(error))}</div>`; return; }
  if (link) {
    box.innerHTML = `<div class="row"><div class="grow"><b>Linked to ${esc(link.name || "Discord")}</b>
        <div class="tiny muted">Since ${fmtDate(link.linked_at)}</div></div>
      <button class="btn sm ghost" data-unlink>Unlink</button></div>`;
    $("[data-unlink]", box).onclick = async () => {
      if (!(await confirmBox({ title: "Unlink Discord?", body: "The bot's commands stop working for you until you link again.", ok: "Unlink", danger: true }))) return;
      const { error: e } = await sb.rpc("discord_unlink_me");
      if (e) return toast(errMsg(e), true);
      toast("Discord unlinked"); mountDiscord(box);
    };
    return;
  }
  box.innerHTML = `<div class="small" style="margin-bottom:10px">Link your account to use the bot's commands in Discord.</div>
    <button class="btn block" data-code>Link Discord</button>`;
  $("[data-code]", box).onclick = async (ev) => {
    btnBusy(ev.currentTarget, true);
    const { data: c, error: e } = await sb.rpc("discord_new_code");
    if (!box.isConnected) return;
    if (e) { btnBusy($("[data-code]", box), false); return toast(errMsg(e), true); }
    box.innerHTML = `<div class="mono" style="font-size:30px;font-weight:700;letter-spacing:6px;text-align:center">${esc(c.code)}</div>
      <div class="small" style="margin:8px 0 10px">In Discord, send <b>/link</b> and type this code in the box that opens. It works once, for 10 minutes. Don't share it.</div>
      <button class="btn block ghost" data-check>I've entered it</button>`;
    $("[data-check]", box).onclick = async () => {
      const { data: now } = await sb.rpc("discord_my_link");
      if (now) { toast("Discord linked"); mountDiscord(box); } else toast("Not linked yet", true);
    };
  };
}

/* =========================================================
   MOD TOOLS
   ========================================================= */
async function pageMod(main) {
  const now = new Date().toISOString();
  const [profR, pollR, checkR] = await Promise.all([
    sb.from("profiles").select("*").order("created_at"),
    sb.from("polls").select("*").eq("active", true).order("created_at", { ascending: false }).limit(1),
    sb.from("activity_checks").select("*").order("starts_at", { ascending: false }).limit(1)
  ]);
  const people = profR.data || [];
  const snapOn = new Set(isAdmin() ? ((await sb.rpc("snapshot_members_on")).data || []) : []);
  people.forEach((p) => { p.snapshot = snapOn.has(p.id); });
  const pending = people.filter((p) => !p.approved);
  const members = people.filter((p) => p.approved);
  const poll = (pollR.data || [])[0];
  const check = (checkR.data || [])[0];
  const checkLive = check && !check.closed && check.ends_at > now;

  let votes = [], responses = [];
  if (poll) votes = (await sb.from("poll_votes").select("choice").eq("poll_id", poll.id)).data || [];
  if (check) responses = (await sb.from("activity_responses").select("user_id").eq("check_id", check.id)).data || [];
  const responded = new Set(responses.map((r) => r.user_id));
  const expected = members.filter((m) => !m.skip_checks && new Date(m.created_at) < new Date(check?.ends_at || 0));
  const missing = expected.filter((m) => !responded.has(m.id));

  const canManage = (p) => p.id !== S.profile.id && (isAdmin() || p.role === "member");

  main.innerHTML = `
    <div class="card ${pending.length ? "warn" : ""}">
      <div class="card-h">Waiting for approval<span class="r">${pending.length}</span></div>
      ${pending.length ? `<ul class="list">${pending.map((p) => `
        <li><div class="grow"><div class="who">${esc(p.username)}</div><div class="tiny muted">Signed up ${fmtDateTime(p.created_at)}</div></div>
          <button class="btn sm danger" data-reject="${p.id}" data-name="${esc(p.username)}">Reject</button>
          <button class="btn sm primary" data-approve="${p.id}">Approve</button></li>`).join("")}</ul>`
        : `<div class="empty">No one is waiting.</div>`}
    </div>

    <div class="card">
      <div class="card-h">Members<span class="r">${members.length}</span></div>
      <ul class="list">${members.map((p) => `
        <li><div class="grow"><div class="who">${esc(p.username)}${p.id === S.profile.id ? ` <span class="muted tiny">(you)</span>` : ""}</div>
          <div class="tiny muted">Joined ${fmtDate(p.created_at)}${p.skip_checks ? ` · <span class="badge">skips checks</span>` : ""}${isAdmin() && (p.companion || p.role === "admin") ? ` · <span class="badge">companion</span>` : ""}${isAdmin() && p.iml && p.role !== "admin" ? ` · <span class="badge">IML</span>` : ""}${isAdmin() && p.snapshot && p.role !== "admin" ? ` · <span class="badge">Snapshot</span>` : ""}</div></div>
          <span class="badge ${p.role}">${p.role}</span>
          ${canManage(p) ? `<button class="icon-btn" data-manage="${p.id}" aria-label="Manage ${esc(p.username)}">${ICON.dots}</button>` : `<span style="width:44px"></span>`}
        </li>`).join("")}</ul>
    </div>

    ${isAdmin() ? `<div class="card danger-zone">
      <div class="card-h">Scrambled IPs<span class="r">Admin only</span></div>
      <p class="small muted" style="margin-top:0">Deletes every saved IP marked scrambled, with its software levels. Wallet links and logs stay. Can't be undone.</p>
      <button class="btn danger block" id="delScr">Delete all scrambled IPs</button>
    </div>` : ""}

    <div class="card">
      <div class="card-h">Home screen</div>
      <form id="homeForm">
        <label class="f"><span>App name</span><input class="input" name="name" maxlength="40" value="${esc(S.settings.app_name)}"></label>
        <label class="f"><span>Message of the day</span><textarea class="input" name="motd" maxlength="1000">${esc(S.settings.motd)}</textarea></label>
        <button class="btn primary block" type="submit">Save name &amp; message</button>
      </form>
      <hr class="sep">
      <div class="f"><span class="tiny mono muted" style="letter-spacing:.1em;text-transform:uppercase;font-weight:600">Logo</span>
        <div class="row" style="margin-top:8px">
          <img id="logoPrev" src="${esc(logo())}" alt="" style="width:64px;height:64px;border-radius:14px;border:1px solid var(--line-2);object-fit:cover">
          <div class="grow row wrap" style="gap:8px">
            <label class="btn sm primary">Change logo<input type="file" accept="image/*" id="logoFile" hidden></label>
            ${S.settings.logo_url ? `<button type="button" class="btn sm ghost" id="logoReset">Use lizard</button>` : ""}
          </div>
        </div>
        <div class="hint">Cropped to a square. Changes the logo inside the app for everyone.</div>
      </div>
      <hr class="sep">
      <div class="f"><span class="tiny mono muted" style="letter-spacing:.1em;text-transform:uppercase;font-weight:600">Phone icon</span>
        <div class="row" style="margin-top:8px">
          <img id="phonePrev" src="${esc(phoneIcon(192))}" alt="" style="width:64px;height:64px;border-radius:14px;border:1px solid var(--line-2);object-fit:cover">
          <div class="grow row wrap" style="gap:8px">
            <label class="btn sm primary">Upload phone icon<input type="file" accept="image/*" id="phoneFile" hidden></label>
            <button type="button" class="btn sm ghost" id="phoneFromLogo">Use app logo</button>
          </div>
        </div>
        <div class="hint">The home screen icon. Square, at least 512×512 is best; phones round the corners. It's the default for everyone: Android phones update on their own (usually within a day), iPhones when the app is added again.${S.settings.phone_icon_at ? ` Last changed ${fmtDateTime(S.settings.phone_icon_at)}.` : ""}</div>
      </div>
    </div>

    ${isAdmin() ? `<div class="card">
      <div class="card-h">Companion<span class="r">Admin only</span></div>
      <p class="small muted" style="margin-top:0">Give or remove Companion access, and reset someone's phone, from the ⋯ next to their name. Builds older than this minimum have to update before they can run macros (0 = no minimum).</p>
      <form id="compMinForm" class="row" style="gap:8px">
        <input class="input mono grow" name="b" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" value="${esc(S.settings.companion_min_build ?? 0)}">
        <button class="btn primary" type="submit">Save</button>
      </form>
    </div>` : ""}

    ${isAdmin() ? `<div class="card">
      <div class="card-h">Activity check<span class="r">Admin only</span></div>
      <p class="small muted" style="margin-top:0">Used by Companion's Capture profile. A level up, a rep increase or a software change sets an IP Active. A capture with none of those, when nothing has changed for this many days, sets it Inactive (never for IPs marked "removes spam"). Companion's Type IP: Activity check types profiles not checked in this many days.</p>
      <form id="actDaysForm" class="row" style="gap:8px">
        <input class="input mono grow" name="d" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" value="${esc(S.settings.activity_days ?? "")}" placeholder="${S.settings.activity_days == null ? "Run the v1.29 SQL file" : "7"}">
        <button class="btn primary" type="submit">Save days</button>
      </form>
    </div>` : ""}

    ${isAdmin() ? `<div class="card">
      <div class="card-h">Log Leads<span class="r">Admin only</span></div>
      <p class="small muted" style="margin-top:0">A visited IP goes back into a member's Log Leads and Process Leads when, after their last visit, it hacks someone in a pasted log, or a crewmate's own log shows a steal of at least this amount. One amount for everyone; members never see it.</p>
      <form id="leadAmtForm" class="row" style="gap:8px">
        <input class="input mono grow" name="amt" inputmode="numeric" pattern="[0-9,]*" maxlength="15" autocomplete="off" placeholder="Loading…">
        <button class="btn primary" type="submit">Save</button>
      </form>
    </div>` : ""}

    <div class="card">
      <div class="card-h">Poll</div>
      ${poll ? `
        <div class="poll-q">${esc(poll.question)}</div>
        ${poll.options.map((o, i) => {
          const n = votes.filter((v) => v.choice === i).length, pct = votes.length ? Math.round((n / votes.length) * 100) : 0;
          return `<div class="opt"><div class="bar" style="width:${pct}%"></div><span>${esc(o)}</span><span class="pct">${pct}% · ${n}</span></div>`;
        }).join("")}
        <div class="row" style="margin-top:6px"><div class="grow tiny muted">${votes.length} vote${votes.length === 1 ? "" : "s"}${poll.ends_at ? ` · ends ${fmtDateTime(poll.ends_at)}` : " · no end time"}</div>
        <button class="btn sm danger" id="endPoll">End poll</button></div>`
      : `
        <form id="pollForm">
          <label class="f"><span>Question</span><input class="input" name="q" maxlength="200" required></label>
          <div id="optList">
            <div class="opt-row"><input class="input" name="o" maxlength="80" placeholder="Option 1" required></div>
            <div class="opt-row"><input class="input" name="o" maxlength="80" placeholder="Option 2" required></div>
          </div>
          <button class="btn sm ghost" type="button" id="addOpt" style="margin-bottom:12px">${ICON.plus} Add option</button>
          <label class="f"><span>Runs for</span><select class="input" name="dur">
            <option value="0">Until I end it</option><option value="24">1 day</option><option value="72">3 days</option><option value="168">7 days</option></select></label>
          <button class="btn primary block" type="submit">Start poll</button>
        </form>`}
    </div>

    <div class="card">
      <div class="card-h">Activity check</div>
      ${check ? `
        <div class="row" style="margin-bottom:10px"><div class="grow">
          <b>${checkLive ? "Running" : "Finished"}</b> <span class="muted small">· ${checkLive ? `ends in ${timeLeft(check.ends_at)}` : `ended ${fmtDateTime(check.closed ? check.ends_at : check.ends_at)}`}</span>
          ${check.note ? `<div class="small muted pre">${esc(check.note)}</div>` : ""}</div>
          <span class="badge">${responded.size}/${expected.length}</span></div>
        <div class="small" style="margin-bottom:6px"><b>${checkLive ? "Not confirmed yet" : "Did not confirm"}</b> (${missing.length})</div>
        ${missing.length ? `<div class="mono small" style="line-height:1.8">${missing.map((m) => esc(m.username)).join(", ")}</div>` : `<div class="empty">Everyone confirmed.</div>`}
        <hr class="sep">
        <div class="row">${checkLive ? `<button class="btn sm danger" id="endCheck">End now</button>` : ""}
          <span class="grow"></span>${!checkLive ? `<button class="btn sm primary" id="newCheck">${ICON.plus} New check</button>` : ""}</div>`
      : `<div class="empty">No activity checks yet.</div><button class="btn primary block" id="newCheck">${ICON.plus} Start activity check</button>`}
      <form id="checkForm" hidden style="margin-top:14px">
        <label class="f"><span>Note (optional)</span><input class="input" name="note" maxlength="200" placeholder="Tap below if you're still playing"></label>
        <label class="f"><span>Runs for</span><select class="input" name="dur">
          <option value="24">1 day</option><option value="48">2 days</option><option value="72" selected>3 days</option><option value="168">7 days</option><option value="336">14 days</option></select></label>
        <button class="btn primary block" type="submit">Start check</button>
      </form>
    </div>`;

  // approvals
  $$("[data-approve]").forEach((b) => (b.onclick = async () => {
    btnBusy(b, true, "…");
    const { error } = await sb.rpc("approve_user", { p_id: b.dataset.approve });
    if (error) { btnBusy(b, false); return toast(errMsg(error), true); }
    toast("Approved"); render();
  }));
  $$("[data-reject]").forEach((b) => (b.onclick = async () => {
    if (!(await confirmBox({ title: `Reject ${b.dataset.name}?`, body: "This deletes the sign-up. They can register again later.", ok: "Reject", danger: true }))) return;
    const { error } = await sb.rpc("delete_user", { p_id: b.dataset.reject });
    if (error) return toast(errMsg(error), true);
    toast("Sign-up removed"); render();
  }));

  // member actions
  $$("[data-manage]").forEach((b) => (b.onclick = () => {
    const p = members.find((m) => m.id === b.dataset.manage);
    modal(`<h3>${esc(p.username)}</h3><p><span class="badge ${p.role}">${p.role}</span></p>
      <button class="sheet-btn" data-act="pin">Reset PIN</button>
      ${isAdmin() ? `<button class="sheet-btn" data-act="role">${p.role === "mod" ? "Remove Mod (make Member)" : "Make Mod"}</button>
        <button class="sheet-btn" data-act="skip">${p.skip_checks ? "Include in activity checks &amp; polls" : "Skip activity checks &amp; polls"}</button>
        ${p.role === "admin" ? "" : `<button class="sheet-btn" data-act="comp">${p.companion ? "Turn off Companion access" : "Give Companion access"}</button>`}
        ${p.role === "admin" ? "" : `<button class="sheet-btn" data-act="iml">${p.iml ? "Turn off IP Master List" : "Give IP Master List access"}</button>`}
        ${p.role === "admin" ? "" : `<button class="sheet-btn" data-act="snap">${p.snapshot ? "Turn off Snapshot" : "Give Snapshot access"}</button>`}
        ${p.companion || p.role === "admin" ? `<button class="sheet-btn" data-act="phone">Reset Companion phone${p.companion_device ? "" : " (none set yet)"}</button>` : ""}` : ""}
      <button class="sheet-btn danger" data-act="del">Delete account</button>
      <button class="btn block" data-act="close" style="margin-top:10px">Cancel</button>`,
      (w, close) => {
        $("[data-act=close]", w).onclick = close;
        $("[data-act=pin]", w).onclick = async () => {
          close();
          const pin = await pinBox(`New PIN for ${p.username}`, "Tell them their new 4-digit PIN. They can change it in Settings.");
          if (!pin) return;
          const { error } = await sb.rpc("reset_pin", { p_id: p.id, p_pin: pin });
          error ? toast(errMsg(error), true) : toast(`PIN reset for ${p.username}`);
        };
        $("[data-act=role]", w) && ($("[data-act=role]", w).onclick = async () => {
          close();
          const to = p.role === "mod" ? "member" : "mod";
          if (!(await confirmBox({ title: to === "mod" ? `Make ${p.username} a Mod?` : `Remove Mod from ${p.username}?`,
            body: to === "mod" ? "Mods can approve members, reset PINs, review flags, and edit the home screen." : "They'll become a regular Member.", ok: "Confirm" }))) return;
          const { error } = await sb.rpc("set_role", { p_id: p.id, p_role: to });
          if (error) return toast(errMsg(error), true);
          toast("Role updated"); render();
        });
        $("[data-act=skip]", w) && ($("[data-act=skip]", w).onclick = async () => {
          close();
          const on = !p.skip_checks;
          if (!(await confirmBox({ title: on ? `${p.username} skips checks and polls?` : `Include ${p.username} again?`,
            body: on ? "They won't get activity checks or polls, and won't be counted in them. Any answer they gave to a running check or poll is removed."
                     : "They'll get activity checks and polls again.", ok: "Confirm" }))) return;
          const { error } = await sb.rpc("set_skip_checks", { p_id: p.id, p_on: on });
          if (error) return toast(/set_skip_checks|function/i.test(errMsg(error)) ? "Needs the latest database update" : errMsg(error), true);
          toast(on ? "Skips activity checks & polls" : "Included again"); render();
        });
        $("[data-act=comp]", w) && ($("[data-act=comp]", w).onclick = async () => {
          close();
          const on = !p.companion;
          if (!(await confirmBox({ title: on ? `Give ${p.username} Companion access?` : `Turn off Companion for ${p.username}?`,
            body: on ? "They can sign in to the Companion app with their OLC username and PIN. Their first phone becomes their phone."
                     : "The Companion app locks for them the next time it checks. Their OLC Database access stays the same.", ok: "Confirm" }))) return;
          const { error } = await sb.rpc("set_companion", { p_id: p.id, p_on: on });
          if (error) return toast(errMsg(error), true);
          toast(on ? "Companion access on" : "Companion access off"); render();
        });
        $("[data-act=snap]", w) && ($("[data-act=snap]", w).onclick = async () => {
          close();
          const on = !p.snapshot;
          if (!(await confirmBox({ title: on ? `Give ${p.username} Snapshot?` : `Turn off Snapshot for ${p.username}?`,
            body: on ? "Snapshot appears in their menu with their key and the Android download."
                     : "Their key stops working right away and Snapshot leaves their menu. What they already sent stays.", ok: "Confirm" }))) return;
          const { error } = await sb.rpc("set_snapshot", { p_id: p.id, p_on: on });
          if (error) return toast(errMsg(error), true);
          toast(on ? "Snapshot on" : "Snapshot off"); render();
        });
        $("[data-act=iml]", w) && ($("[data-act=iml]", w).onclick = async () => {
          close();
          const on = !p.iml;
          if (!(await confirmBox({ title: on ? `Give ${p.username} the IP Master List?` : `Turn off the IP Master List for ${p.username}?`,
            body: on ? "They can see the shared IP Master List under You, paste IPs into it and check them off."
                     : "It disappears from their menu. IPs they added stay on the list.", ok: "Confirm" }))) return;
          const { error } = await sb.rpc("set_iml", { p_id: p.id, p_on: on });
          if (error) return toast(errMsg(error), true);
          toast(on ? "IP Master List on" : "IP Master List off"); render();
        });
        $("[data-act=phone]", w) && ($("[data-act=phone]", w).onclick = async () => {
          close();
          if (!(await confirmBox({ title: `Reset ${p.username}'s Companion phone?`,
            body: "The next phone they sign in on becomes their phone. Their old phone locks.", ok: "Reset phone" }))) return;
          const { error } = await sb.rpc("reset_companion_phone", { p_id: p.id });
          if (error) return toast(errMsg(error), true);
          toast("Phone reset"); render();
        });
        $("[data-act=del]", w).onclick = async () => {
          close();
          if (!(await confirmBox({ title: `Delete ${p.username}?`,
            body: "Their personal data (crypto, spam, siphon) is deleted. IPs, wallets and software they added stay. This can't be undone.",
            ok: "Delete account", danger: true }))) return;
          const { error } = await sb.rpc("delete_user", { p_id: p.id });
          if (error) return toast(errMsg(error), true);
          toast("Account deleted"); render();
        };
      });
  }));

  if ($("#compMinForm")) {
    const f = $("#compMinForm");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = f.b.value.trim();
      if (!/^\d{1,6}$/.test(v)) return toast("Enter a build number, or 0", true);
      const { error } = await sb.rpc("set_companion_min_build", { p_build: Number(v) });
      if (error) return toast(errMsg(error), true);
      S.settings.companion_min_build = Number(v); f.b.blur();
      toast(Number(v) ? `Builds older than ${v} must update` : "No minimum build");
    };
  }

  if ($("#actDaysForm")) {
    const f = $("#actDaysForm");
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = f.d.value.trim();
      if (!/^\d{1,3}$/.test(v) || Number(v) < 1) return toast("Enter a number of days, like 7", true);
      const { error } = await sb.from("app_settings").update({ activity_days: Number(v) }).eq("id", 1);
      if (error) return toast(/activity_days/.test(error.message || "") ? "Run the v1.29 SQL file first" : errMsg(error), true);
      S.settings.activity_days = Number(v); f.d.blur();
      toast(`Activity check: ${v} day${v === "1" ? "" : "s"}`);
    };
  }

  // home screen
  if ($("#leadAmtForm")) {
    const f = $("#leadAmtForm");
    sb.rpc("get_lead_return_amount").then(({ data, error }) => {
      f.amt.placeholder = error ? "Run the v1.14 SQL file" : "e.g. 1,000";
      if (!error && data != null) f.amt.value = Number(data).toLocaleString("en-US");
    });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = f.amt.value.replace(/[,\s]/g, "");
      if (!/^\d{1,9}$/.test(v) || Number(v) < 1) return toast("Enter an amount, like 1,000", true);
      const { error } = await sb.rpc("set_lead_return_amount", { p_amount: Number(v) });
      if (error) return toast(errMsg(error), true);
      f.amt.value = Number(v).toLocaleString("en-US"); f.amt.blur();
      toast("Return amount saved");
    };
  }
  $("#delScr") && sb.from("targets").select("ip", { count: "exact", head: true }).eq("scrambled", true).then(({ count }) => {
    const b = $("#delScr");
    if (!b) return;
    b.textContent = count ? `Delete all ${count} scrambled IPs` : "No scrambled IPs";
    b.disabled = !count;
    b.onclick = async () => {
      if (!(await confirmBox({ title: `Delete ${count} scrambled IPs?`, body: "They're removed for everyone, with their software levels. This can't be undone.", ok: `Delete ${count}`, danger: true }))) return;
      btnBusy(b, true, "Deleting…");
      const { error } = await sb.from("targets").delete().eq("scrambled", true);
      if (error) { btnBusy(b, false); return toast(errMsg(error), true); }
      toast(`Deleted ${count} scrambled IPs`); render();
    };
  }, () => {});
  $("#homeForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target, btn = $("button", f);
    const name = f.name.value.trim() || "OLC Database";
    btnBusy(btn, true, "Saving…");
    const { error } = await sb.from("app_settings").update({ app_name: name, motd: f.motd.value.trim() }).eq("id", 1);
    btnBusy(btn, false);
    if (error) return toast(errMsg(error), true);
    await loadSettings(); renderNav(); toast("Home screen saved");
  };

  // logo
  $("#logoFile").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      toast("Uploading logo…");
      const blob = await squareImage(file, 512);
      const { error } = await sb.storage.from("branding").upload("logo.png", blob, { upsert: true, contentType: "image/png", cacheControl: "60" });
      if (error) throw error;
      const url = sb.storage.from("branding").getPublicUrl("logo.png").data.publicUrl + "?v=" + Date.now();
      const { error: e2 } = await sb.from("app_settings").update({ logo_url: url }).eq("id", 1);
      if (e2) throw e2;
      await loadSettings(); refreshLogos(); toast("Logo updated"); render();
    } catch (err) { toast(errMsg(err), true); }
  };
  const phoneUp = async (source) => {
    try {
      toast("Making phone icons…");
      await uploadPhoneIcon(source);
      await loadSettings(); applyHomeIcon(); toast("Phone icon updated"); render();
    } catch (err) { toast(/column|schema|policy|row-level/i.test(errMsg(err)) ? "Needs the latest database update (v1.18 SQL)" : errMsg(err), true); }
  };
  $("#phoneFile").onchange = (e) => { const f = e.target.files[0]; if (f) phoneUp(f); };
  $("#phoneFromLogo").onclick = async () => {
    if (!(await confirmBox({ title: "Use the app logo as the phone icon?", body: "Changes the home screen icon for everyone.", ok: "Use logo" }))) return;
    phoneUp(logo());
  };
  $("#logoReset") && ($("#logoReset").onclick = async () => {
    if (!(await confirmBox({ title: "Go back to the lizard logo?", ok: "Use lizard" }))) return;
    const { error } = await sb.from("app_settings").update({ logo_url: null }).eq("id", 1);
    if (error) return toast(errMsg(error), true);
    await loadSettings(); refreshLogos(); render();
  });

  // poll
  $("#addOpt") && ($("#addOpt").onclick = () => {
    const n = $$("#optList .opt-row").length;
    if (n >= 8) return toast("Up to 8 options");
    const row = document.createElement("div");
    row.className = "opt-row";
    row.innerHTML = `<input class="input" name="o" maxlength="80" placeholder="Option ${n + 1}"><button class="icon-btn" type="button" aria-label="Remove">${ICON.x}</button>`;
    $("button", row).onclick = () => row.remove();
    $("#optList").appendChild(row);
  });
  $("#pollForm") && ($("#pollForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const opts = $$("input[name=o]", f).map((i) => i.value.trim()).filter(Boolean);
    if (opts.length < 2) return toast("Add at least 2 options", true);
    const hrs = Number(f.dur.value);
    await sb.from("polls").update({ active: false }).eq("active", true);
    const { error } = await sb.from("polls").insert({ question: f.q.value.trim(), options: opts,
      ends_at: hrs ? new Date(Date.now() + hrs * 3600e3).toISOString() : null });
    if (error) return toast(errMsg(error), true);
    toast("Poll started"); render();
  });
  $("#endPoll") && ($("#endPoll").onclick = async () => {
    if (!(await confirmBox({ title: "End this poll?", body: "It will disappear from the home screen.", ok: "End poll", danger: true }))) return;
    const { error } = await sb.from("polls").update({ active: false }).eq("id", poll.id);
    if (error) return toast(errMsg(error), true);
    toast("Poll ended"); render();
  });

  // activity check
  $("#newCheck") && ($("#newCheck").onclick = () => { $("#checkForm").hidden = false; $("#newCheck").hidden = true; });
  $("#checkForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const { error } = await sb.from("activity_checks").insert({ note: f.note.value.trim() || null,
      ends_at: new Date(Date.now() + Number(f.dur.value) * 3600e3).toISOString() });
    if (error) return toast(errMsg(error), true);
    toast("Activity check started"); render();
  };
  $("#endCheck") && ($("#endCheck").onclick = async () => {
    if (!(await confirmBox({ title: "End the activity check now?", body: "The list of members who didn't confirm will be final.", ok: "End now", danger: true }))) return;
    const { error } = await sb.from("activity_checks").update({ closed: true, ends_at: new Date().toISOString() }).eq("id", check.id);
    if (error) return toast(errMsg(error), true);
    render();
  });
  // Crew member list (names only), used by Contributions
  if (window.OLC_CONTRIB_ROSTER) await window.OLC_CONTRIB_ROSTER(main);
}

/* =========================================================
   MOD REVIEW — flagged IPs and 100/hr spam reports
   ========================================================= */
async function pageReview(main) {
  const [flagR, pspamR] = await Promise.all([
    sb.from("flags").select("*").eq("resolved", false).order("created_at", { ascending: false }).limit(200),
    openSpamReports(100)
  ]);
  const flags = flagR.data || [], pspam = pspamR.data || [];
  main.innerHTML = `
    <div class="card ${flags.length ? "warn" : ""}">
      <div class="card-h">Review queue<span class="r">${flags.length}</span></div>
      ${flags.length ? `<ul class="list">${flags.map((f) => `
        <li style="align-items:flex-start"><div class="grow">
          <a class="mono" href="#/ip/${encodeURIComponent(f.ip)}">${esc(f.ip)}</a>
          <span class="badge ${f.kind === "incorrect" ? "pending" : "mod"}">${f.kind === "incorrect" ? "incorrect" : "spam removed"}</span>
          ${f.note ? `<div class="small pre" style="margin-top:4px">${esc(f.note)}</div>` : ""}
          <div class="tiny muted">Flagged by ${esc(f.flagged_by || "—")}, ${fmtDateTime(f.created_at)}</div>
          <div class="row wrap" style="gap:6px;margin-top:8px">
            <button class="btn sm" data-copyip="${esc(f.ip)}">${ICON.copy} Copy</button>
            ${f.kind === "spam_removed" ? `<button class="btn sm primary" data-flag="${f.id}" data-do="active" data-ip="${esc(f.ip)}">Set Active</button>
              <button class="btn sm" data-flag="${f.id}" data-do="keep" data-ip="${esc(f.ip)}">Keep Inactive</button>`
            : `<a class="btn sm" href="#/ip/${encodeURIComponent(f.ip)}">Open IP</a>
              <button class="btn sm primary" data-flag="${f.id}" data-do="resolve">Mark fixed</button>`}
          </div></div></li>`).join("")}</ul>`
        : `<div class="empty">Nothing to review.</div>`}
    </div>

    <div class="card">
      <div class="card-h">Possible spam (100/hr)<span class="r">${(pspam || []).length}</span></div>
      ${(pspam || []).length ? `<ul class="list">${pspam.map((p) => `
        <li><div class="grow"><a class="mono" href="#/ip/${encodeURIComponent(p.ip)}">${esc(p.ip)}</a>
          <div class="tiny muted">${p.per_hour ?? "—"}/hr · reported by ${esc(p.reported_by || "—")}, ${fmtDateTime(p.updated_at)}</div>
          <div class="row" style="gap:6px;margin-top:8px">
            <button class="btn sm" data-copyip="${esc(p.ip)}">${ICON.copy} Copy</button>
            <a class="btn sm primary" href="#/add/${encodeURIComponent(p.ip)}">Add to spam list</a>
            <button class="btn sm" data-pspam="${esc(p.ip)}">Dismiss</button></div></div></li>`).join("")}</ul>`
        : `<div class="empty">No 100/hr IPs reported.</div>`}
    </div>

    ${isAdmin() ? `<div class="card">
      <div class="card-h">Add to spam list in bulk<span class="r">Admin</span></div>
      <p class="small muted" style="margin-top:0">Adds every IP with a profile that matches, has an FW saved, and isn't Active, scrambled or a crew device. They're set Inactive and their 100/hr report is closed.</p>
      <div class="row" style="gap:10px">
        <label class="f grow" style="margin:0"><span>Level at least</span><input class="input mono" data-blv inputmode="numeric" pattern="[0-9]*" maxlength="4" value="25"></label>
        <label class="f grow" style="margin:0"><span>Rep less than</span><input class="input mono" data-brep inputmode="numeric" pattern="[0-9,]*" maxlength="12" value="200"></label>
      </div>
      <div class="seg" style="margin:12px 0 10px">
        <button data-bscope="reports" class="on">Mod Review reports</button><button data-bscope="all">Every saved IP</button>
      </div>
      <button class="btn block" data-bprev>Preview</button>
      <div data-bout style="margin-top:10px"></div>
    </div>` : ""}`;

  // Admin: bulk add to the spam list
  let bscope = "reports";
  $$("[data-bscope]").forEach((b) => (b.onclick = () => {
    bscope = b.dataset.bscope;
    $$("[data-bscope]").forEach((x) => x.classList.toggle("on", x === b));
    $("[data-bout]").innerHTML = "";
  }));
  const bulk = async (dry) => {
    const lv = Number(($("[data-blv]").value || "").trim()), rep = Number(($("[data-brep]").value || "").replace(/[,\s]/g, ""));
    if (!(lv >= 25)) { toast("The spam list is for level 25 and up", true); return null; }
    if (!(rep > 0)) { toast("Enter a reputation amount", true); return null; }
    const { data, error } = await sb.rpc("admin_bulk_pool", { p_min_level: lv, p_max_rep: rep, p_scope: bscope, p_dry_run: dry });
    if (error) { toast(/admin_bulk_pool|Could not find the function/i.test(error.message || "") ? "Run the v1.28 SQL file first" : errMsg(error), true); return null; }
    return { ...data, lv, rep };
  };
  $("[data-bprev]") && ($("[data-bprev]").onclick = async (e) => {
    btnBusy(e.currentTarget, true, "Checking…");
    const r = await bulk(true);
    btnBusy(e.currentTarget, false);
    if (!r) return;
    const out = $("[data-bout]");
    out.innerHTML = r.count
      ? `<div class="small"><b>${r.count.toLocaleString()}</b> IP${r.count === 1 ? "" : "s"} match: level ${r.lv}+ and rep under ${r.rep.toLocaleString()}${bscope === "reports" ? ", from Mod Review reports" : ""}.</div>
         <div class="tiny mono muted" style="margin:6px 0 10px;line-height:1.6">${r.ips.map(esc).join(" · ")}${r.count > r.ips.length ? ` · +${r.count - r.ips.length} more` : ""}</div>
         <button class="btn primary block" data-brun>Add ${r.count.toLocaleString()} to spam list</button>`
      : `<div class="empty">No IPs match.</div>`;
    $("[data-brun]", out) && ($("[data-brun]", out).onclick = async (ev) => {
      if (!(await confirmBox({ title: `Add ${r.count} to the spam list?`, body: "They're set Inactive and their Mod Review reports are closed.", ok: "Add" }))) return;
      btnBusy(ev.currentTarget, true, "Adding…");
      const done = await bulk(false);
      if (!done) { btnBusy(ev.currentTarget, false); return; }
      toast(`Added ${done.count} to the spam list`);
      render();
    });
  });

  // possible spam
  $$("[data-pspam]").forEach((b) => (b.onclick = async () => {
    const { error } = await sb.from("possible_spam").update({ dismissed: true }).eq("ip", b.dataset.pspam);
    if (error) return toast(errMsg(error), true);
    toast("Dismissed"); render();
  }));

  $$("[data-copyip]").forEach((b) => (b.onclick = () => window.OLC_GAME.copy(b.dataset.copyip)));

  // review queue
  $$("[data-flag]").forEach((b) => (b.onclick = async () => {
    btnBusy(b, true, "…");
    if (b.dataset.do === "active") {
      let { error } = await sb.from("targets").upsert({ ip: b.dataset.ip, status: "active", removes_spam: true }, { onConflict: "ip" });
      if (error && /removes_spam/.test(error.message || "")) ({ error } = await sb.from("targets").upsert({ ip: b.dataset.ip, status: "active" }, { onConflict: "ip" }));
      if (error) { btnBusy(b, false); return toast(errMsg(error), true); }
    }
    // Keep Inactive: the report was wrong, so the "removes spam" mark it set comes off
    if (b.dataset.do === "keep") await sb.from("targets").update({ removes_spam: false }).eq("ip", b.dataset.ip).then(() => {}, () => {});
    const { error } = await sb.from("flags").update({ resolved: true }).eq("id", Number(b.dataset.flag));
    if (error) { btnBusy(b, false); return toast(errMsg(error), true); }
    toast("Resolved"); render();
  }));
}

function squareImage(file, size) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image"))), "image/png");
    };
    img.onerror = () => reject(new Error("Couldn't read that image"));
    img.src = URL.createObjectURL(file);
  });
}
function refreshLogos() { $$(".topbar-logo, .drawer-head img").forEach((i) => (i.src = logo())); }

/* ---------- phone icons ----------
   Phone icon (Mods): branding/phone-*.png, the default home screen icon.
   iPhone members can pick their own in Settings (the app logo, or home-icons/<id>.png).
   iPhones take the icon from the page when "Add to Home Screen" is tapped. */
const PHONE_FILES = { 512: "phone-512.png", 192: "phone-192.png", 180: "phone-180.png", mask: "phone-maskable.png" };
const storeUrl = (bucket, file, v) => `${CFG.supabaseUrl}/storage/v1/object/public/${bucket}/${file}${v ? "?v=" + new Date(v).getTime() : ""}`;
const phoneIcon = (size = 180) => S.settings.phone_icon_at
  ? storeUrl("branding", PHONE_FILES[size], S.settings.phone_icon_at)
  : (size === 180 ? "apple-touch-icon-v2.png" : `icon-${size}-v2.png`);
function myHomeIcon() {
  const c = S.profile?.home_icon;
  if (c === "logo") return logo();
  if (c === "custom" && S.profile.home_icon_at) return storeUrl("home-icons", S.profile.id + ".png", S.profile.home_icon_at);
  return phoneIcon(180);
}
function applyHomeIcon() {
  let l = document.querySelector('link[rel="apple-touch-icon"]');
  if (!l) { l = document.createElement("link"); l.rel = "apple-touch-icon"; document.head.appendChild(l); }
  l.href = myHomeIcon();
}
function loadImg(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't read that image"));
    img.src = src;
  });
}
// square crop -> PNG; pad (0..1) shrinks it inside a black square (Android round icons)
function iconBlob(img, size, pad = 0) {
  return new Promise((resolve, reject) => {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, size, size);
    const inner = Math.round(size * (1 - pad)), off = Math.round((size - inner) / 2);
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, off, off, inner, inner);
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't read that image"))), "image/png");
  });
}
async function imgFrom(fileOrUrl) {
  if (typeof fileOrUrl === "string") {
    const res = await fetch(fileOrUrl, { cache: "no-store" });
    if (!res.ok) throw new Error("Couldn't load the app logo");
    fileOrUrl = await res.blob();
  }
  const url = URL.createObjectURL(fileOrUrl);
  try { return await loadImg(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
async function uploadPhoneIcon(source) {
  const img = await imgFrom(source);
  if (Math.min(img.naturalWidth, img.naturalHeight) < 180) throw new Error("Image is too small (at least 180×180)");
  const files = [[PHONE_FILES[512], await iconBlob(img, 512)], [PHONE_FILES[192], await iconBlob(img, 192)],
    [PHONE_FILES[180], await iconBlob(img, 180)], [PHONE_FILES.mask, await iconBlob(img, 512, 0.16)]];
  for (const [name, blob] of files) {
    const { error } = await sb.storage.from("branding").upload(name, blob, { upsert: true, contentType: "image/png", cacheControl: "300" });
    if (error) throw error;
  }
  const { error } = await sb.from("app_settings").update({ phone_icon_at: new Date().toISOString() }).eq("id", 1);
  if (error) throw error;
}

/* =========================================================
   COMING SOON
   ========================================================= */
/* A page whose code didn't load (bad connection or an old saved copy) */
function pageSoon(main, item) {
  main.innerHTML = `
    <div class="card soon-page">
      ${ICON.build}
      <h2 style="margin:10px 0 4px">${esc(item.label)} didn't load</h2>
      <div class="muted small">Part of the app didn't download, usually from a weak connection. Reload to get a fresh copy.</div>
      <button class="btn primary block" id="reloadFresh" style="margin-top:14px">Reload</button>
      <div class="hint">Nothing you saved is lost.</div>
    </div>`;
  $("#reloadFresh").onclick = async () => {
    btnBusy($("#reloadFresh"), true, "Reloading…");
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    try { const regs = await navigator.serviceWorker?.getRegistrations?.(); for (const r of regs || []) await r.update().catch(() => {}); } catch (e) {}
    location.reload();
  };
}

/* ---------- shared with page modules (game.js) ---------- */
window.OLC = { sb, S, CFG, $, $$, esc, toast, modal, confirmBox, btnBusy, errMsg,
  fmtDate, fmtDateTime, isMod, isAdmin, render, go };

/* =========================================================
   BOOT
   ========================================================= */
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  S.installPrompt = e;
  if (S.route === "settings") render();
});
window.addEventListener("hashchange", render);

if ("serviceWorker" in navigator) {
  // When an updated version takes over, reload once so the new files are used.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  });
}

async function boot() {
  try { applyTheme(localStorage.getItem("olc-theme") || "green"); } catch (e) { applyTheme("green"); }
  await loadSettings().catch(() => {});
  const { data } = await sb.auth.getSession();
  S.session = data.session;
  if (!S.session) return renderAuth("login");
  noteAppOpen();
  await enter();
}

/* Logs uploaded from Companion (Save my log / Save victim log) wait in log_inbox until
   the member opens OLC Database; then they're read in here exactly like a paste. Each
   upload is claimed first so two open tabs never read the same one twice. */
let inboxBusy = false;
async function processLogInbox() {
  if (inboxBusy || !S.profile) return;
  inboxBusy = true;
  try {
    const { data: rows, error } = await sb.from("log_inbox").select("id,kind,created_at")
      .eq("user_id", S.profile.id).is("processed_at", null).order("id").limit(20);
    if (error || !rows || !rows.length) return;
    let mine = { visits: 0, stolen: 0, attacks: 0 }, vic = { ips: 0, linked: 0 }, done = 0, failed = 0;
    for (const row of rows) {
      const { data: claimed } = await sb.from("log_inbox").update({ processed_at: new Date().toISOString() })
        .eq("id", row.id).is("processed_at", null).select("text").maybeSingle();
      if (!claimed) continue;
      try {
        const now = new Date(row.created_at);
        let result;
        if (row.kind === "mine") {
          const r = await window.OLC_LOGS.saveMyLogText(claimed.text, now);
          mine.visits += r.visits; mine.stolen += r.stolen; mine.attacks += r.attacks;
          result = `${r.visits} visits, +${r.stolen}, ${r.attacks} hits, ${r.skipped || 0} already saved`;
        } else {
          const r = await window.OLC_VICTIM.saveVictimText(claimed.text, now);
          if (r.leadErr) throw r.leadErr;
          vic.ips += r.ips; vic.linked += r.linked;
          result = `${r.ips} IPs, ${r.linked} wallets linked, ${r.software} software`;
        }
        await sb.from("log_inbox").update({ result }).eq("id", row.id);
        done++;
      } catch (e) {
        failed++;
        // Let it try again next time the site opens.
        await sb.from("log_inbox").update({ processed_at: null, result: "error: " + errMsg(e) }).eq("id", row.id);
      }
    }
    if (done) {
      const parts = [];
      if (mine.visits || mine.attacks) parts.push(`My log: ${mine.visits} visit${mine.visits === 1 ? "" : "s"} · +${Math.round(mine.stolen).toLocaleString("en-US")}`);
      if (vic.ips || vic.linked) parts.push(`Victim logs: ${vic.ips} IP${vic.ips === 1 ? "" : "s"}`);
      toast(`Logs read in: ${parts.join(" · ") || `${done} log${done === 1 ? "" : "s"} read in (nothing new)`}`);
    }
    if (failed) toast(`${failed} uploaded log${failed === 1 ? "" : "s"} couldn't be read in. It'll try again next time.`, true);
  } catch (e) {
  } finally { inboxBusy = false; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") processLogInbox(); });

sb.auth.onAuthStateChange((event, session) => {
  S.session = session;
  if (event === "SIGNED_OUT") { S.profile = null; renderAuth("login"); }
});

// Security log: quietly note the app being opened (for the admin's Watchtower).
// Runs in the background, never waits, never shows anything; the server only
// keeps a new entry when the IP changed or an hour has passed.
function noteAppOpen() {
  if (!S.session) return;
  try { sb.rpc("log_app_open").then(() => {}, () => {}); } catch (e) {}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") noteAppOpen(); });

boot().catch((e) => {
  document.body.innerHTML = `<div class="auth"><div class="card"><div class="card-h">Can't connect</div>
    <p>${esc(errMsg(e))}</p><button class="btn primary block" onclick="location.reload()">Try again</button></div></div>`;
});
})();
