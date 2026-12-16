/* =========================================================
   OLC Database — crew data pages (stage 3)
   Lookup · Software · Target detail · Inactive spam list
   All values here are in-game Hack Ex 2 data entered by crew members.
   ========================================================= */
(() => {
"use strict";
const O = () => window.OLC;              // helpers from app.js (ready before any page renders)
const PAGES = (window.OLC_PAGES = window.OLC_PAGES || {});

/* ---------- the 10 tracked in-game programs (Keygen is never tracked) ---------- */
const PROGRAMS = [
  { key: "antivirus", name: "Antivirus" },
  { key: "spam", name: "Spam" },
  { key: "rootkit", name: "Rootkit" },
  { key: "firewall", name: "Firewall" },
  { key: "bypasser", name: "Bypasser" },
  { key: "password_cracker", name: "Password Cracker" },
  { key: "password_encryptor", name: "Password Encryptor" },
  { key: "proxy", name: "Proxy" },
  { key: "trace", name: "Trace" },
  { key: "siphon", name: "Siphon" }
];

/* ---------- small icons used on these pages ---------- */
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const IC = {
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 012-2h8"/>'),
  chev: svg('<path d="M9 6l6 6-6 6"/>'),
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  paste: svg('<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>'),
  keys: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>'),
  check: svg('<path d="M5 12l5 5 9-10"/>')
};

/* ---------- formatting helpers ---------- */
const isFullIp = (s) => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s || "").trim());
  return !!m && m.slice(1).every((n) => Number(n) <= 255);
};
// The game shows a wallet in full only on its owner's Wallet screen; logs show it cut down
// to the first 6 and last 4 (hxff7c...d522). Wallets are saved that short way so they match.
const shortWallet = (w) => {
  const t = String(w || "").trim().replace(/\s+/g, "").replace(/…/g, "...");
  return /^[a-z0-9]{12,}$/i.test(t) ? `${t.slice(0, 6)}...${t.slice(-4)}` : t;
};
const tidyIp = (s) => String(s || "").replace(/\s+/g, "").replace(/,/g, ".");
const tidyTerm = (s) => String(s || "").trim().replace(/[^A-Za-z0-9._-]/g, "");
const dash = (v) => (v === null || v === undefined || v === "" ? "—" : v);
const ipHref = (ip) => `#/ip/${encodeURIComponent(ip)}`;
function ipText(ip) {
  const e = O().esc;
  return isFullIp(ip) ? `<a class="mono" href="${ipHref(ip)}">${e(ip)}</a>` : `<span class="mono">${e(ip)}</span>`;
}
function badges(t) {
  const e = O().esc;
  if (!t) return `<span class="badge">not saved</span>`;
  let h = `<span class="badge st-${e(t.status)}">${e(t.status)}</span>`;
  if (t.scrambled) h += ` <span class="badge st-scr">scrambled</span>`;
  if (t.scanned_only) h += ` <span class="badge">scanned only</span>`;
  if (t.in_pool) h += ` <span class="badge st-pool">spam list</span>`;
  if (t.removes_spam) h += ` <span class="badge st-scr">removes spam</span>`;
  return h;
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); O().toast(`Copied ${text}`); return; } catch (e) {}
  const ta = document.createElement("textarea");
  ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(ta); ta.select();
  try { document.execCommand("copy"); O().toast(`Copied ${text}`); } catch (e) { O().toast("Couldn't copy", true); }
  ta.remove();
}

/* ---------- software-screen paste reader ----------
   Finds each known program name, then the "LVL n" line that follows it.
   Ignores descriptions, +/- change numbers, repeated names and Keygen.
   Class bonuses like "LVL 7(+3)" are dropped: only the base level (7) is kept.
   Programs missing from the paste are simply not returned.
   opts.keygen: also return Keygen (My Device only; never stored for targets). */
function readSoftwarePaste(text, opts = {}) {
  const byName = new Map(PROGRAMS.map((p) => [p.name.toLowerCase(), p.key]));
  byName.set("keygen", opts.keygen ? "keygen" : null);
  const levels = {};
  let current;                                 // undefined = no program yet
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim().replace(/\s+/g, " ").toLowerCase();
    if (!line) continue;
    if (byName.has(line)) { current = byName.get(line); continue; }
    const inline = /^([a-z ]+?)\s*[:\-]?\s+lv?l?\.?\s*(\d{1,4})(?:\s*\(?\s*[+-]\s*\d{1,4}\s*\)?)?$/.exec(line);
    if (inline && byName.has(inline[1])) {
      const k = byName.get(inline[1]);
      if (k && !(k in levels)) levels[k] = Number(inline[2]);
      current = undefined;
      continue;
    }
    const lvl = /^lv?l?\.?\s*(\d{1,4})(?:\s*\(?\s*[+-]\s*\d{1,4}\s*\)?)?$/.exec(line);
    if (lvl) {
      if (current && !(current in levels)) levels[current] = Number(lvl[1]);
      current = undefined;
    }
  }
  return levels;
}
/* ---------- enemy Device Home / Wallet / Apps paste reader ----------
   Works on any of the three screens, one at a time or all pasted together.
   Device Home: name (line above LVL, skipping "_", "badge" and the [TAG]),
     crew tag ([XR]), player level, reputation, IP, Firewall and Encryptor.
   Wallet: "NAME's wallet" and the line after WALLET ADDRESS.
   Apps: "NAME's installed software" and the software levels.
   Device model, network and crypto amounts are not kept. */
/* Keeps a player's IPs together with the newest on top: a scrambled IP goes right
   under the IP it moved to (Move to new IP link, else same account name), oldest last. */
function newestFirst(list) {
  if (!list || list.length < 2) return list;
  const by = new Map(list.map((t) => [t.ip, t]));
  const live = new Map();       // account name -> a non-scrambled IP in this list
  list.forEach((t) => { const n = (t.account_name || "").toLowerCase(); if (n && !t.scrambled && !live.has(n)) live.set(n, t.ip); });
  const head = (t) => {          // the newest IP of this player that's in the list, and how many moves back t is
    let cur = t, depth = 0;
    const seen = new Set([t.ip]);
    while (cur.scrambled) {
      let nxt = cur.replaced_by && by.get(cur.replaced_by);
      if (!nxt) { const n = (cur.account_name || "").toLowerCase(); nxt = n && live.has(n) ? by.get(live.get(n)) : null; }
      if (!nxt || seen.has(nxt.ip)) break;
      seen.add(nxt.ip); cur = nxt; depth++;
    }
    return { key: cur.ip, depth };
  };
  const groups = new Map();
  list.forEach((t, i) => {
    const h = head(t);
    if (!groups.has(h.key)) groups.set(h.key, { at: i, rows: [] });
    const g = groups.get(h.key); g.at = Math.min(g.at, i);
    g.rows.push({ t, depth: h.depth, i });
  });
  return [...groups.values()].sort((a, b) => a.at - b.at)
    .flatMap((g) => g.rows.sort((a, b) => a.depth - b.depth || (a.t.updated_at < b.t.updated_at ? 1 : -1) || a.i - b.i).map((r) => r.t));
}

// Hack Ex 2 reboot loadouts (guide #reboot). R1-R5 each pair a device with its network.
const LOADOUTS = [
  { key: "ghost", name: "Ghost", net: "Ghost Link" },
  { key: "vector", name: "Vector", net: "Contra Band" },
  { key: "scythe", name: "Scythe", net: "Harvest Node" },
  { key: "cipher", name: "Cipher", net: "Void Net" },
  { key: "apex", name: "Apex", net: "Null Route" }
];
const romanToInt = (s) => {
  const v = { I: 1, V: 5, X: 10, L: 50, C: 100 }, u = String(s).toUpperCase();
  let t = 0;
  for (let i = 0; i < u.length; i++) { const c = v[u[i]], n = v[u[i + 1]] || 0; t += c < n ? -c : c; }
  return t;
};

function readTargetPaste(text) {
  const lines = String(text || "").split(/\r?\n/).map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
  const low = lines.map((l) => l.toLowerCase());
  const out = { names: [], screens: [] };
  const addName = (n, where) => { n = String(n || "").trim(); if (n && n.length <= 40) out.names.push({ name: n, where }); };

  // Device Home, either layout:
  //   old: "LVL 26" then (past "//") "REP 8,077"
  //   new: "LVL", the reboot tag "R1" (optional), "62", then "REP", "133,322"
  for (let i = 0; i < low.length; i++) {
    let lvl = null, rep = null, rb = null;
    const one = /^lvl\.?\s*(?:r(\d{1,3})\s+)?(\d{1,4})$/.exec(low[i]);
    if (one) {
      let j = i + 1; while (j < low.length && /^\/\/\s*$/.test(low[j])) j++;
      const r = /^rep\.?\s*([\d,]{1,15})$/.exec(low[j] || "");
      if (r) { lvl = one[2]; rep = r[1]; rb = one[1] || null; }
    } else if (/^lvl\.?$/.test(low[i])) {
      let j = i + 1;
      while (j < low.length && /^(r\d{1,3}|\/\/)$/.test(low[j])) { if (/^r\d/.test(low[j])) rb = low[j].slice(1); j++; }  // reboot tag
      const n = /^(\d{1,4})$/.exec(low[j] || "");
      let k = j + 1; while (k < low.length && /^\/\/\s*$/.test(low[k])) k++;
      const r = /^rep\.?\s*([\d,]{1,15})?$/.exec(low[k] || "");
      const rn = r && (r[1] || (/^([\d,]{1,15})$/.exec(low[k + 1] || "") || [])[1]);
      if (n && rn) { lvl = n[1]; rep = rn; }
    }
    if (lvl == null) continue;
    out.screens.push("device");
    out.player_level = Number(lvl);
    out.reputation = Number(rep.replace(/,/g, ""));
    if (rb) out.reboot_num = Number(rb);
    // Name and crew: "> GhostDrop _ [GSEX]" on one line or split over several.
    // Whatever is inside [ ] is the crew tag, never part of the name.
    for (let k = i - 1; k >= 0 && k >= i - 6; k--) {
      let l = lines[k];
      if (/^enemy device home:?$/i.test(l)) break;
      const t = /\[([^\[\]]{1,12})\]/.exec(l);
      if (t) { if (!out.crew_tag) out.crew_tag = t[1].trim(); l = l.replace(/\[[^\[\]]*\]/g, " "); }
      l = l.replace(/^\s*>\s*/, "").replace(/(^|\s)_+(\s|$)/g, " ").replace(/\s+/g, " ").trim();
      if (!l || /^(badge|\/\/)$/i.test(l)) continue;
      addName(l, "Device"); break;
    }
    break;
  }
  // Device Home system info: IP, Firewall, Encryptor
  const ipAt = low.indexOf("ip");
  if (ipAt >= 0 && isFullIp(tidyIp(lines[ipAt + 1] || ""))) out.ip = tidyIp(lines[ipAt + 1]);
  const lvAfter = (label) => {
    const i = low.indexOf(label);
    const m = i >= 0 && /^lv?l?\.?\s*(\d{1,4})$/.exec(low[i + 1] || "");
    return m ? Number(m[1]) : null;
  };
  if (out.screens.includes("device")) {
    const fw = lvAfter("firewall"), en = lvAfter("encryptor");
    out.device_sw = {};
    if (fw != null) out.device_sw.firewall = fw;
    if (en != null) out.device_sw.password_encryptor = en;
  }
  // Reboot loadout from SYSTEM INFO: "DEVICE Scythe V", "NETWORK Harvest Node VIII"
  const sysVal = (label) => {
    for (let i = 0; i < lines.length; i++) {
      const m = new RegExp("^" + label + "\\b\\s*:?\\s*(.*)$", "i").exec(lines[i]);
      if (!m) continue;
      let v = m[1].trim();
      if (!v && lines[i + 1]) v = lines[i + 1].trim();
      if (v && !/^home\b/i.test(v)) return v;
    }
    return null;
  };
  const loadoutOf = (text, byNet) => {
    if (!text) return {};
    const parts = text.split(/\s+/);
    let lvl = null;
    if (parts.length > 1 && /^[IVXLC]+$/i.test(parts[parts.length - 1])) lvl = romanToInt(parts.pop());
    const name = parts.join(" ").toLowerCase();
    const hit = LOADOUTS.find((l) => (byNet ? l.net : l.name).toLowerCase() === name);
    return hit ? { key: hit.key, level: lvl } : {};
  };
  const dv = loadoutOf(sysVal("device"), false), nv = loadoutOf(sysVal("network"), true);
  if (dv.key) { out.reboot_device = dv.key; if (dv.level) out.device_level = dv.level; }
  if (nv.key) { out.reboot_network = nv.key; if (nv.level) out.network_level = nv.level; }

  // Wallet
  const wAt = low.indexOf("wallet address");
  if (wAt >= 0 && /^[a-z0-9]{6,80}$/i.test(lines[wAt + 1] || "")) { out.wallet = shortWallet(lines[wAt + 1]); out.screens.push("wallet"); }
  lines.forEach((l) => {
    let m = /^(.+?)['’]s wallet$/i.exec(l);
    if (m) { addName(m[1], "Wallet"); if (!out.screens.includes("wallet")) out.screens.push("wallet"); }
    m = /^(.+?)['’]s installed software$/i.exec(l);
    if (m) addName(m[1], "Apps");
  });
  // Apps (software screen)
  const sw = readSoftwarePaste(lines.filter((l, i) => !(i > 0 && /^(firewall|encryptor)$/.test(low[i - 1]) && low.indexOf("ip") >= 0 && i > low.indexOf("ip"))).join("\n"));
  const appsOnly = {};
  // software levels from the Apps screen win over Device Home ones
  if (/installed software/i.test(text) || Object.keys(sw).length > 2 || !out.screens.includes("device")) {
    Object.assign(appsOnly, sw);
    if (Object.keys(appsOnly).length) out.screens.push("apps");
  }
  out.software = { ...(out.device_sw || {}), ...appsOnly };
  delete out.device_sw;
  // one name, or a warning if they differ
  const uniq = [...new Set(out.names.map((n) => n.name.toLowerCase()))];
  out.name = out.names.length ? out.names[0].name : null;
  out.nameClash = uniq.length > 1;
  return out;
}
window.OLC_GAME_TEST = { readSoftwarePaste, readTargetPaste, isFullIp };

/* ---------- crew devices: never targets ----------
   Members' current device IPs and wallet IDs are hidden. The database hides them
   from lists; these helpers catch direct lookups and show only "Crew member —
   not a target" (never whose). Your own device shows "This is your device". */
let ownDevice;                                   // undefined = not loaded yet
async function myDevice(force) {
  if (ownDevice !== undefined && !force) return ownDevice;
  const uid = O().S.profile?.id;
  const { data, error } = await O().sb.from("member_devices").select("*").eq("user_id", uid).maybeSingle();
  ownDevice = error ? null : data || null;
  return ownDevice;
}
const setMyDevice = (d) => (ownDevice = d || null);
async function crewSet(keys) {
  const list = [...new Set((keys || []).map((k) => String(k || "").trim()).filter(Boolean))];
  const out = new Set();
  for (let i = 0; i < list.length; i += 500) {
    const { data, error } = await O().sb.rpc("crew_check", { p_keys: list.slice(i, i + 500) });
    if (error) return out;                       // database update not run yet
    (data || []).forEach((r) => out.add(typeof r === "string" ? r : r.crew_check));
  }
  return out;
}
/* "self", "crew" or null */
async function crewInfo(key) {
  key = String(key || "").trim();
  if (!key) return null;
  const me = await myDevice();
  if (me && (me.ip === key || me.wallet === key)) return "self";
  return (await crewSet([key])).has(key) ? "crew" : null;
}
/* drop rows whose IP (or wallet) belongs to a crew device, mine included */
async function dropCrew(rows, keysOf) {
  if (!rows || !rows.length) return rows || [];
  const crew = await crewSet(rows.flatMap(keysOf));
  return crew.size ? rows.filter((r) => !keysOf(r).some((k) => crew.has(k))) : rows;
}
const CREW_MSG = "Crew member — not a target";
function crewCard(kind) {
  return kind === "self"
    ? `<div class="card accent"><div class="card-h">This is your device</div>
        <p class="small muted" style="margin:0">Your own IP and wallet are never targets. Manage them in <a href="#/device">My Device</a>.</p></div>`
    : `<div class="card warn"><div class="card-h">${CREW_MSG}</div>
        <p class="small muted" style="margin:0">This belongs to a crew member's device. It's left out of every list and can't be saved or spammed.</p></div>`;
}

/* ---------- data actions ---------- */
/* A saved software level that goes up or down means the player is playing
   again, so the IP becomes Active. Filling in an empty level, or clearing
   one, doesn't count. If the save sets a status itself, that one is used.
   Returns true when the IP was switched to Active. */
async function upsertTarget(row) {
  const { sb } = O();
  let activated = false;
  const swKeys = PROGRAMS.map((p) => p.key).filter((k) => row[k] !== undefined && row[k] !== null);
  if (swKeys.length && !("status" in row)) {
    const { data: old } = await sb.from("targets").select(["status", ...swKeys].join(",")).eq("ip", row.ip).maybeSingle();
    if (old && old.status !== "active" && swKeys.some((k) => old[k] !== null && old[k] !== undefined && Number(old[k]) !== Number(row[k]))) {
      row = { ...row, status: "active" };
      activated = true;
    }
  }
  const { error } = await sb.from("targets").upsert(row, { onConflict: "ip" });
  if (error) throw (/hide crew/i.test(error.message || "") ? new Error(CREW_MSG) : error);
  return activated;
}
const activeNote = (on) => (on ? " · software changed, set to Active" : "");

async function askScrambled(ip) {
  const ok = await O().confirmBox({
    title: `Mark ${ip} as scrambled?`,
    body: "The player changed their in-game IP. It stays searchable with a Scrambled tag and is never blocked. Only a Mod can undo this.",
    ok: "Mark scrambled", danger: true
  });
  if (!ok) return false;
  try { await upsertTarget({ ip, scrambled: true }); O().toast("Marked scrambled"); return true; }
  catch (e) { O().toast(O().errMsg(e), true); return false; }
}

function askIncorrect(ip) {
  const { modal, esc, $, sb, toast, errMsg } = O();
  return new Promise((done) => {
    modal(`<h3>Flag ${esc(ip)} as incorrect?</h3>
      <p>A Mod will review it. Add a note about what looks wrong.</p>
      <textarea class="input" maxlength="300" placeholder="e.g. Firewall is 12 now, not 4"></textarea>
      <div class="btns" style="margin-top:12px"><button class="btn" data-no>Cancel</button><button class="btn danger" data-yes>Send flag</button></div>`,
    (w, close) => {
      $("[data-no]", w).onclick = () => { close(); done(false); };
      $("[data-yes]", w).onclick = async () => {
        const note = $("textarea", w).value.trim() || null;
        const { error } = await sb.from("flags").insert({ ip, kind: "incorrect", note });
        close();
        if (error) { toast(errMsg(error), true); return done(false); }
        toast("Flag sent to Mods"); done(true);
      };
    });
  });
}

/* ---------- keypad: steps through the 10 programs ----------
   Enter saves the typed number and moves on; Enter with nothing typed skips.
   Clear removes a level. Done (or reaching the end) saves everything. */
function keypadDialog(ip, target, startAt = 0) {
  const { modal, $, $$, toast, errMsg } = O();
  return new Promise((done) => {
    const changes = {};
    let i = startAt, typed = "";
    const shown = (k) => (k in changes ? changes[k] : target ? target[k] : null);
    modal(`<div class="kp">
        <div class="row"><div class="grow"><div class="tiny muted mono" data-step></div><h3 data-name style="margin:2px 0 0"></h3></div>
          <button class="btn sm primary" data-act="done">Done</button></div>
        <div class="kp-display"><span data-typed></span><span class="kp-cur" data-cur></span></div>
        <div class="kp-keys">
          ${[1,2,3,4,5,6,7,8,9].map((n) => `<button data-d="${n}">${n}</button>`).join("")}
          <button class="kp-alt" data-act="clear">Clear</button><button data-d="0">0</button><button class="kp-alt" data-act="del">⌫</button>
        </div>
        <div class="kp-nav"><button class="btn" data-act="prev">${IC.back} Back</button><button class="btn primary" data-act="next">Enter ${IC.chev}</button></div>
        <div class="kp-dots" data-dots></div>
      </div>`,
    (w, close) => {
      const paint = () => {
        const p = PROGRAMS[i], v = shown(p.key);
        $("[data-step]", w).textContent = `${ip} · ${i + 1} of ${PROGRAMS.length}`;
        $("[data-name]", w).textContent = p.name;
        $("[data-typed]", w).textContent = typed || (v === null || v === undefined ? "—" : String(v));
        $("[data-typed]", w).classList.toggle("dim", !typed);
        $("[data-cur]", w).textContent = typed ? `was ${dash(v)}` : (p.key in changes ? "changed" : "saved");
        $("[data-dots]", w).innerHTML = PROGRAMS.map((q, n) =>
          `<i class="${n === i ? "on" : ""} ${q.key in changes ? "set" : ""}"></i>`).join("");
      };
      const finish = async () => {
        document.removeEventListener("keydown", onKey);
        close();
        if (!Object.keys(changes).length) return done(false);
        try { const a = await upsertTarget({ ip, ...changes }); toast("Software saved" + activeNote(a)); done(true); }
        catch (e) { toast(errMsg(e), true); done(false); }
      };
      const next = () => {
        if (typed) changes[PROGRAMS[i].key] = Number(typed);
        typed = "";
        if (i === PROGRAMS.length - 1) return finish();
        i++; paint();
      };
      const act = (a) => {
        if (a === "next") next();
        else if (a === "prev") { typed = ""; if (i > 0) i--; paint(); }
        else if (a === "del") { typed = typed.slice(0, -1); paint(); }
        else if (a === "clear") { typed = ""; changes[PROGRAMS[i].key] = null; next(); }
        else if (a === "done") { if (typed) changes[PROGRAMS[i].key] = Number(typed); finish(); }
      };
      const digit = (d) => { if (typed.length < 4) { typed = (typed + d).replace(/^0+(?=\d)/, ""); paint(); } };
      $$("[data-d]", w).forEach((b) => (b.onclick = () => digit(b.dataset.d)));
      $$("[data-act]", w).forEach((b) => (b.onclick = () => act(b.dataset.act)));
      const onKey = (e) => {
        if (/^\d$/.test(e.key)) digit(e.key);
        else if (e.key === "Enter") { e.preventDefault(); act("next"); }
        else if (e.key === "Backspace") act("del");
        else if (e.key === "Escape") act("done");
      };
      document.addEventListener("keydown", onKey);
      paint();
    }, { sticky: true });
  });
}

/* ---------- paste dialog with live preview ----------
   Reads Device Home, Wallet and Apps (any or all). Saves only what changed.
   A paste whose IP is a different one is not saved here. */
function pasteDialog(ip, target) {
  const { modal, $, esc, toast, errMsg, sb } = O();
  return new Promise((done) => {
    modal(`<h3>Paste device / wallet / apps</h3>
      <p>Copy the player's Device Home, Wallet or Apps screen in the game and paste it here. One at a time or all together.</p>
      <textarea class="input mono" rows="6" placeholder="Paste the Device Home, Wallet or Apps screen…"></textarea>
      <div data-prev style="margin-top:12px"></div>
      <div class="btns" style="margin-top:12px"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes disabled>Save</button></div>`,
    (w, close) => {
      const ta = $("textarea", w);
      let row = {}, wallet = null;
      const t0 = target || {};
      const preview = () => {
        const r = readTargetPaste(ta.value);
        const sw = r.software, n = Object.keys(sw).length;
        const other = r.ip && r.ip !== ip;
        row = {}; wallet = null;
        const info = [];
        const set = (k, v, label) => { if (v == null || v === "") return; info.push(`${label}${t0[k] != null && String(t0[k]) !== String(v) ? ` <span class="muted">(was ${esc(String(t0[k]))})</span>` : ""}`); if (String(t0[k] ?? "") !== String(v)) row[k] = v; };
        set("account_name", r.name, `name <b>${esc(r.name || "")}</b>`);
        set("crew_tag", r.crew_tag, `tag <span class="mono">[${esc(r.crew_tag || "")}]</span>`);
        set("player_level", r.player_level, `LVL ${r.player_level}`);
        set("reputation", r.reputation, `rep ${r.reputation != null ? r.reputation.toLocaleString() : ""}`);
        PROGRAMS.forEach((p) => { if (p.key in sw && (t0[p.key] == null || Number(t0[p.key]) !== sw[p.key])) row[p.key] = sw[p.key]; });
        if (r.reboot_num != null) set("reboot_num", r.reboot_num, `reboot R${r.reboot_num}`);
        if (r.reboot_device) {
          set("reboot_device", r.reboot_device, `${LOADOUTS.find((l) => l.key === r.reboot_device).name} device`);
          if (t0.reboot_type !== r.reboot_device) row.reboot_type = r.reboot_device;
        }
        if (r.reboot_network) set("reboot_network", r.reboot_network, "reboot network");
        if (r.device_level != null) set("device_level", r.device_level, `device lv ${r.device_level}`);
        if (r.network_level != null) set("network_level", r.network_level, `network lv ${r.network_level}`);
        if (r.wallet) { wallet = r.wallet; info.push("wallet ID"); }
        const any = Object.keys(row).length || wallet;
        $("[data-yes]", w).disabled = !any || other;
        $("[data-prev]", w).innerHTML = !ta.value.trim() ? "" : `
          ${other ? `<div class="err" style="margin-bottom:10px">This paste is for <span class="mono">${esc(r.ip)}</span>, not this IP. <a href="${ipHref(r.ip)}" data-go>Open it instead</a> or use Add IP.</div>` : ""}
          ${r.nameClash ? `<div class="err" style="margin-bottom:10px">Names don't match: ${r.names.map((x) => `${esc(x.name)} (${x.where})`).join(", ")}. Check these are the same player.</div>` : ""}
          ${!other && t0.account_name && r.name && t0.account_name.toLowerCase() !== r.name.toLowerCase() ? `<div class="hint" style="margin-bottom:10px">Saved name is <b>${esc(t0.account_name)}</b>. Saving changes it to <b>${esc(r.name)}</b>.</div>` : ""}
          ${info.length ? `<div class="small" style="margin-bottom:10px">${info.join(" · ")}</div>` : ""}
          ${n ? `<div class="tiny mono muted" style="margin-bottom:6px">SOFTWARE: FOUND ${n} OF ${PROGRAMS.length}</div>
          <div class="sw-grid">${PROGRAMS.map((p) => {
            const has = p.key in sw, old = t0[p.key];
            return `<div class="sw-tile ${has ? "" : "miss"}"><span>${esc(p.name)}</span>
              <b>${has ? sw[p.key] : dash(old)}</b><em>${has ? (old != null && old !== sw[p.key] ? `was ${old}` : old == null ? "new" : "same") : "kept"}</em></div>`;
          }).join("")}</div>` : ""}
          ${!info.length && !n ? `<div class="muted small">Nothing found yet. Copy the whole screen from the game.</div>` : ""}
          ${!other && (info.length || n) && !any ? `<div class="muted small" style="margin-top:8px">Everything already matches. Nothing to save.</div>` : ""}`;
        const go = $("[data-go]", w); if (go) go.onclick = () => { close(); done(false); };
      };
      ta.addEventListener("input", preview);
      setTimeout(() => ta.focus(), 60);
      $("[data-no]", w).onclick = () => { close(); done(false); };
      $("[data-yes]", w).onclick = async () => {
        close();
        try {
          const parts = [];
          let a = false;
          if (Object.keys(row).length) {
            a = await upsertTarget({ ip, ...row });
            const nsw = PROGRAMS.filter((p) => p.key in row).length;
            if (nsw) parts.push(`${nsw} level${nsw === 1 ? "" : "s"}`);
            if (Object.keys(row).length > nsw) parts.push("player info");
          }
          if (wallet) {
            const { error } = await sb.rpc("link_wallet", { p_wallet: wallet, p_ip: ip });
            if (error) throw error;
            parts.push("wallet");
          }
          toast(`Saved ${parts.join(", ")}` + activeNote(a)); done(true);
        } catch (e) { toast(errMsg(e), true); done(true); }
      };
    });
  });
}

/* ---------- small number prompt (player level) ---------- */
function numberDialog(title, value, digits = 4) {
  const { modal, esc, $ } = O();
  return new Promise((done) => {
    modal(`<h3>${esc(title)}</h3>
      <input class="input" inputmode="numeric" pattern="[0-9]*" maxlength="${digits + Math.floor((digits - 1) / 3)}" value="${esc(value ?? "")}">
      <div class="err"></div>
      <div class="btns"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Save</button></div>`,
    (w, close) => {
      const inp = $("input", w);
      setTimeout(() => { inp.focus(); inp.select(); }, 60);
      $("[data-no]", w).onclick = () => { close(); done(undefined); };
      $("[data-yes]", w).onclick = () => {
        const v = inp.value.trim().replace(/[,\s]/g, "");
        if (v && !new RegExp(`^\\d{1,${digits}}$`).test(v)) { $(".err", w).textContent = "Numbers only"; return; }
        close(); done(v === "" ? null : Number(v));
      };
    });
  });
}

/* ---------- small text prompt (account / crew name) ----------
   Returns the trimmed text, null to clear it, or undefined if cancelled. */
function textDialog(title, value, placeholder = "") {
  const { modal, esc, $ } = O();
  return new Promise((done) => {
    modal(`<h3>${esc(title)}</h3>
      <form><input class="input" maxlength="40" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${esc(placeholder)}" value="${esc(value ?? "")}">
      <div class="hint">Leave empty to remove it.</div>
      <div class="btns" style="margin-top:12px"><button class="btn" type="button" data-no>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`,
    (w, close) => {
      const inp = $("input", w);
      setTimeout(() => { inp.focus(); inp.select(); }, 60);
      $("[data-no]", w).onclick = () => { close(); done(undefined); };
      $("form", w).onsubmit = (e) => {
        e.preventDefault();
        const v = inp.value.trim().replace(/\s+/g, " ");
        close(); done(v === "" ? null : v);
      };
    });
  });
}

const fmtRep = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("en-US"));
function crewHtml(t) {
  const e = O().esc;
  if (!t || (!t.crew_name && !t.crew_tag)) return "";
  return `${t.crew_name ? e(t.crew_name) : ""}${t.crew_tag ? `${t.crew_name ? " " : ""}<span class="tag">[${e(t.crew_tag)}]</span>` : ""}`;
}

/* ---------- "You" line: my own Crypto visits to this IP (or its wallets) ----------
   Always filtered to my user id, so even the Admin only sees their own. */
async function myVisits(ip, wallets) {
  const { sb, S } = O();
  const uid = S.profile?.id;
  if (!uid) return null;
  const sel = "id,stolen,at";
  const reqs = [sb.from("visits").select(sel).eq("user_id", uid).eq("ip", ip).limit(5000)];
  if (wallets.length) reqs.push(sb.from("visits").select(sel).eq("user_id", uid).in("wallet", wallets).limit(5000));
  const res = await Promise.all(reqs);
  if (res.some((r) => r.error)) return null;
  const byId = new Map();
  res.forEach((r) => (r.data || []).forEach((v) => byId.set(v.id, v)));
  const list = [...byId.values()].sort((a, b) => new Date(b.at) - new Date(a.at));
  const hit = list.find((v) => Number(v.stolen) > 0);
  return {
    count: list.length,
    total: list.reduce((n, v) => n + (Number(v.stolen) || 0), 0),
    last: list[0]?.at || null,
    lastHit: hit ? { amt: Number(hit.stolen), at: hit.at } : null
  };
}
const agoShort = (d) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
function youLine(m) {
  if (!m) return "";
  const { fmtDate } = O();
  const n = (v) => Math.round(v).toLocaleString("en-US");
  const shortDate = (d) => new Date(d).toLocaleDateString([], { month: "short", day: "numeric" });
  if (!m.count) return `<div class="you-line"><span class="k">You</span><span class="v muted">Not visited yet</span></div>`;
  return `<div class="you-line"><span class="k">You</span><span class="v">
    <span>Last visit <b>${agoShort(m.last)}</b>${m.lastHit ? ` · stole <b class="gain">${n(m.lastHit.amt)}</b> on ${shortDate(m.lastHit.at)}` : " · nothing stolen yet"}</span>
    <span class="muted">${n(m.count)} visit${m.count === 1 ? "" : "s"} · <b class="gain">${n(m.total)}</b> total</span></span></div>`;
}

/* =========================================================
   TARGET PAGE  (#/ip/<ip>)
   ========================================================= */
// Reboot summary for a target: "Reboot 6 · device Scythe (lv 5) · network Harvest Node (lv 8)"
function rebootCard(t) {
  if (!t || (t.reboot_num == null && !t.reboot_device && !t.reboot_type)) return "";
  const { esc } = O();
  const name = (k, net) => { const l = LOADOUTS.find((x) => x.key === k); return l ? (net ? l.net : l.name) : k; };
  const rows = [];
  if (t.reboot_num != null) rows.push(["Reboot", `R${t.reboot_num}`]);
  if (t.reboot_type) rows.push(["Type", name(t.reboot_type)]);
  if (t.reboot_device) rows.push(["Device", `${name(t.reboot_device)}${t.device_level ? ` · lv ${t.device_level}` : ""}`]);
  if (t.reboot_network) rows.push(["Network", `${name(t.reboot_network, true)}${t.network_level ? ` · lv ${t.network_level}` : ""}`]);
  return `<div class="card compact"><div class="card-h">Reboot</div>${rows.map(([k, v]) => `<div class="row small" style="justify-content:space-between;padding:4px 0"><span class="muted">${esc(k)}</span><span class="mono">${esc(v)}</span></div>`).join("")}</div>`;
}

PAGES.ip = async function pageTarget(main, ip) {
  const { sb, esc, $, $$, toast, errMsg, isMod, render, fmtDateTime } = O();
  ip = tidyIp(ip);
  if (!isFullIp(ip)) { main.innerHTML = `<div class="card"><div class="card-h">Target</div><p>That isn't a full IP.</p></div>`; return; }
  const who = await crewInfo(ip);
  if (who) { main.innerHTML = `<a class="back-link" href="javascript:history.back()">${IC.back} Back</a>${crewCard(who)}`; return; }

  const [tR, curR, prevR] = await Promise.all([
    sb.from("targets").select("*").eq("ip", ip).maybeSingle(),
    sb.from("wallets").select("*").eq("ip", ip),
    sb.from("wallets").select("*").contains("previous_ips", [ip])
  ]);
  const t = tR.data, cur = curR.data || [], prev = prevR.data || [];
  const mine = await myVisits(ip, cur.map((w) => w.wallet));
  const known = t ? PROGRAMS.filter((p) => t[p.key] !== null && t[p.key] !== undefined).length : 0;
  const mod = isMod();
  const canSetStatus = true;
  let moreOpen = false;
  try { moreOpen = sessionStorage.getItem("olc-ip-more") === "1"; } catch (e) {}

  main.innerHTML = `
    <a class="back-link" href="javascript:history.back()">${IC.back} Back</a>

    <div class="card accent">
      <div class="row">
        <div class="grow"><div class="tiny mono muted">IP</div><div class="ip-big mono">${esc(ip)}</div></div>
        <button class="icon-btn" data-copy aria-label="Copy IP">${IC.copy}</button>
      </div>
      <div style="margin:8px 0 14px">${badges(t)}</div>
      ${t?.scrambled ? `<div class="newip-box" data-newipbox>
        <div class="row"><span class="grow small"><b>Scrambled.</b> <span data-newipline class="muted">Looking for their new IP…</span></span></div>
        <button class="btn sm primary block" data-moveip style="margin-top:10px">Add their new IP</button>
        <div class="hint" style="margin-top:6px">Copies this profile (name, crew, level, rep, software) to the new IP and moves the wallet. Only the IP changes.</div>
      </div>` : ""}
      <div class="who-box">
        <button class="who-row" data-edit-name><span class="k">Account</span><span class="v ${t?.account_name ? "" : "muted"}">${t?.account_name ? esc(t.account_name) : "Add name"}</span>${IC.chev}</button>
        <button class="who-row" data-edit-crew><span class="k">Crew</span><span class="v ${t?.crew_name || t?.crew_tag ? "" : "muted"}">${t?.crew_name ? esc(t.crew_name) + (t.crew_tag ? ` <span class="mono muted">[${esc(t.crew_tag)}]</span>` : "") : t?.crew_tag ? `<span class="mono">[${esc(t.crew_tag)}]</span>` : "Add crew"}</span>${IC.chev}</button>
      </div>
      <div class="stats">
        <button class="stat" data-edit-level><div class="k">Player level</div><div class="v">${dash(t?.player_level)}</div></button>
        <div class="stat"><div class="k">Firewall</div><div class="v">${dash(t?.firewall)}</div></div>
        <div class="stat"><div class="k">Software</div><div class="v">${known}/10</div></div>
      </div>
      ${youLine(mine)}
    </div>
    ${rebootCard(t)}

    ${!t ? `<div class="card"><div class="card-h">Not saved yet</div>
      <p class="small muted" style="margin-top:0">This IP isn't in the crew database. Save it to start tracking.</p>
      <button class="btn primary block" data-add>${IC.plus} Save this IP</button></div>` : ""}

    ${t ? `<div class="card">
      <div class="card-h">Status</div>
      ${canSetStatus ? `<div class="seg" style="margin:0;grid-template-columns:1fr 1fr 1fr">
          ${["unknown", "active", "inactive"].map((s) => `<button data-status="${s}" class="${t.status === s ? "on" : ""}">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}</div>
`
        : `<div class="row"><span class="badge st-${esc(t.status)}">${esc(t.status)}</span><span class="small muted grow">Only Mods can change a known status. Wrong? Flag it below.</span></div>`}
    </div>` : ""}

    ${t ? `<div class="card">
      <details class="fold" data-more ${moreOpen ? "open" : ""}><summary>Crew tag &amp; reputation</summary>
        <div class="who-box" style="margin:12px 0 0">
          <button class="who-row" data-edit-tag><span class="k">Tag</span><span class="v mono ${t.crew_tag ? "" : "muted"}">${t.crew_tag ? esc(t.crew_tag) : "Add crew tag"}</span>${IC.chev}</button>
          <button class="who-row" data-edit-rep><span class="k">Rep</span><span class="v mono ${t.reputation != null ? "" : "muted"}">${t.reputation != null ? fmtRep(t.reputation) : "Add reputation"}</span>${IC.chev}</button>
        </div>
      </details>
    </div>` : ""}

    <div class="card">
      <div class="card-h">Software<span class="r">${known} of 10</span></div>
      <div class="sw-grid">${PROGRAMS.map((p, n) => `
        <button class="sw-tile ${t && t[p.key] != null ? "" : "miss"}" data-kp="${n}">
          <span>${esc(p.name)}</span><b>${dash(t?.[p.key])}</b></button>`).join("")}</div>
      <div class="row" style="margin-top:12px;gap:8px">
        <button class="btn grow" data-keypad>${IC.keys} Enter levels</button>
        <button class="btn primary grow" data-paste>${IC.paste} Paste</button>
      </div>
    </div>

    <div class="card">
      <div class="card-h">Wallet IDs</div>
      ${cur.length ? `<ul class="list">${cur.map((w) => `<li><span class="mono grow">${esc(w.wallet)}</span>
          <button class="icon-btn" data-copyw="${esc(w.wallet)}" aria-label="Copy wallet">${IC.copy}</button></li>`).join("")}</ul>`
        : `<div class="empty">No wallet linked to this IP yet.</div>`}
      ${prev.length ? `<div class="tiny mono muted" style="margin-top:12px">USED THIS IP BEFORE</div>
        <ul class="list">${prev.map((w) => `<li><span class="mono grow">${esc(w.wallet)}</span>
          <span class="small muted">now ${w.ip ? ipText(w.ip) : "hidden"}</span></li>`).join("")}</ul>` : ""}
    </div>

    ${t ? `<div class="card">
      <div class="card-h">Inactive spam list</div>
      ${t.removes_spam
        ? `<div class="row"><span class="grow small"><b style="color:var(--danger)">Removes spam.</b> It can't go on the spam list${t.removes_spam_by ? `. Marked by <b>${esc(t.removes_spam_by)}</b>${t.removes_spam_at ? `, ${fmtDateTime(t.removes_spam_at)}` : ""}` : ""}.</span>
           ${mod ? `<button class="btn sm" data-rsmark="off">Clear mark</button>` : ""}</div>`
        : t.in_pool
        ? `<div class="row"><span class="grow small">On the list${t.pool_added_by ? `, added by <b>${esc(t.pool_added_by)}</b>` : ""}.</span>
           ${mod ? `<button class="btn sm danger" data-pool="off">Remove</button>` : ""}</div>`
        : `<div class="row"><span class="grow small muted">Not on the list.</span><button class="btn sm primary" data-pool="on">Add to list</button></div>
           <div class="hint">Only Inactive, not scrambled, level 25+ IPs can be on it.</div>`}
      ${!t.removes_spam && mod ? `<button class="btn sm ghost" data-rsmark="on" style="margin-top:8px">Mark removes spam</button>` : ""}
    </div>` : ""}

    <div class="card">
      <div class="card-h">Report a problem</div>
      <div class="row" style="gap:8px">
        ${t?.scrambled ? "" : `<button class="btn grow" data-scr>Mark scrambled</button>`}
        <button class="btn danger grow" data-inc>Flag incorrect</button>
      </div>
      ${t?.scrambled ? `<div class="hint">Marked scrambled${t.scrambled_by ? ` by ${esc(t.scrambled_by)}` : ""}${t.scrambled_at ? `, ${fmtDateTime(t.scrambled_at)}` : ""}.</div>` : ""}
      ${t?.scrambled && mod ? `<button class="btn sm ghost" data-unscr style="margin-top:8px">Undo scrambled</button>` : ""}
    </div>

    ${t ? `<div class="modlog">
      <div class="tiny mono muted">LAST MODIFIED</div>
      ${PROGRAMS.filter((p) => t.sw_meta && t.sw_meta[p.key]).map((p) =>
        `<div>${esc(p.name)} — ${esc(t.sw_meta[p.key].by)}, ${fmtDateTime(t.sw_meta[p.key].at)}</div>`).join("") || `<div>No software entered yet.</div>`}
      <div>Added by ${esc(t.created_by || "—")}, ${fmtDateTime(t.created_at)} · updated by ${esc(t.updated_by || "—")}, ${fmtDateTime(t.updated_at)}</div>
      ${t.last_checked_at || t.last_change_at ? `<div>Activity check: last checked ${t.last_checked_at ? fmtDateTime(t.last_checked_at) : "never"} · last change seen ${t.last_change_at ? fmtDateTime(t.last_change_at) : "—"}</div>` : ""}
    </div>` : ""}
    ${t && mod ? `<div class="row" style="gap:8px;margin-top:14px">
        <button class="btn danger grow" data-delip>Delete this IP</button>
        ${O().isAdmin() ? `<button class="btn danger grow" data-purge>Delete everywhere</button>` : ""}</div>
      <div class="hint" style="text-align:center">${O().isAdmin()
        ? "Delete this IP: the saved IP and its software levels (Mods and Admin). Delete everywhere: also unlinks wallets and removes its leads, reports and flags (Admin only). Can't be undone."
        : "Mods and Admin only. Removes the saved IP and its software levels. Can't be undone."}</div>` : ""}`;

  const refresh = () => render();
  $("[data-copy]", main).onclick = () => copy(ip);
  $$("[data-copyw]", main).forEach((b) => (b.onclick = () => copy(b.dataset.copyw)));
  $("[data-add]", main) && ($("[data-add]", main).onclick = () => addIp(ip));
  $("[data-edit-level]", main).onclick = async () => {
    const v = await numberDialog("Player level", t?.player_level);
    if (v === undefined) return;
    try { await upsertTarget({ ip, player_level: v }); toast("Level saved"); refresh(); } catch (e) { toast(errMsg(e), true); }
  };
  const editText = async (field, title, ph) => {
    const v = await textDialog(title, t?.[field], ph);
    if (v === undefined) return;
    try { await upsertTarget({ ip, [field]: v }); toast(v ? "Saved" : "Removed"); refresh(); }
    catch (e) { toast(/column|schema/i.test(errMsg(e)) ? "Needs the latest database update (ask the Admin)" : errMsg(e), true); }
  };
  $("[data-edit-name]", main).onclick = () => editText("account_name", "Account name", "In-game account name");
  $("[data-edit-crew]", main).onclick = () => editText("crew_name", "Crew name", "Crew they belong to");
  $("[data-more]", main) && $("[data-more]", main).addEventListener("toggle", (e) => { try { sessionStorage.setItem("olc-ip-more", e.target.open ? "1" : "0"); } catch (x) {} });
  $("[data-edit-tag]", main) && ($("[data-edit-tag]", main).onclick = () => editText("crew_tag", "Crew tag", "Short tag, e.g. SS"));
  $("[data-edit-rep]", main) && ($("[data-edit-rep]", main).onclick = async () => {
    const v = await numberDialog("Reputation", t?.reputation, 12);
    if (v === undefined) return;
    try { await upsertTarget({ ip, reputation: v }); toast(v === null ? "Reputation removed" : "Reputation saved"); refresh(); }
    catch (e) { toast(/column|schema/i.test(errMsg(e)) ? "Needs the latest database update (ask the Admin)" : errMsg(e), true); }
  });
  $$("[data-status]", main).forEach((b) => (b.onclick = async () => {
    try { await upsertTarget({ ip, status: b.dataset.status }); toast("Status saved"); refresh(); } catch (e) { toast(errMsg(e), true); }
  }));
  $$("[data-kp]", main).forEach((b) => (b.onclick = async () => { if (await keypadDialog(ip, t, Number(b.dataset.kp))) refresh(); }));
  $("[data-keypad]", main).onclick = async () => { if (await keypadDialog(ip, t, 0)) refresh(); };
  $("[data-paste]", main).onclick = async () => { if (await pasteDialog(ip, t)) refresh(); };
  $$("[data-pool]", main).forEach((b) => (b.onclick = async () => {
    const on = b.dataset.pool === "on";
    // Spam list rules: Inactive, not scrambled, player level 25+ (the database keeps them too)
    if (on) {
      if (t?.removes_spam) return toast("This IP removes spam, so it can't go on the spam list", true);
      if (t?.scrambled) return toast("Scrambled IPs can't go on the spam list", true);
      if (t?.status === "active") return toast("Active IPs can't go on the spam list", true);
      if (!(Number(t?.player_level) >= 25)) return toast("The spam list is for level 25 and up. Save the player level first.", true);
    }
    try {
      await upsertTarget(on ? { ip, in_pool: true, status: "inactive" } : { ip, in_pool: false });
      toast(on ? "Added to spam list" : "Removed from spam list"); refresh();
    } catch (e) { toast(errMsg(e), true); }
  }));
  $$("[data-rsmark]", main).forEach((b) => (b.onclick = async () => {
    const on = b.dataset.rsmark === "on";
    if (on && !(await O().confirmBox({ title: "Mark as removing spam?", body: "It comes off the spam list and can't be added back until a Mod clears the mark.", ok: "Mark" }))) return;
    try {
      await upsertTarget({ ip, removes_spam: on });
      toast(on ? "Marked: removes spam" : "Mark cleared"); refresh();
    } catch (e) { toast(/removes_spam/.test(e.message || "") ? "Run the v1.29 SQL file first" : errMsg(e), true); }
  }));
  $("[data-scr]", main) && ($("[data-scr]", main).onclick = async () => { if (await askScrambled(ip)) refresh(); });
  // Scrambled: show the player's newest IP, and move the profile to a new one
  if (t?.scrambled) {
    sb.rpc("scrambled_new_ip", { p_ips: [ip] }).then(({ data, error }) => {
      const line = $("[data-newipline]", main);
      if (!line) return;
      const r = !error && (data || [])[0];
      const VIA = { link: "moved here", wallet: "matched by wallet", name: "matched by account name (best guess)" };
      line.classList.toggle("muted", !r);
      line.innerHTML = r
        ? `New IP: <a class="mono" href="${ipHref(r.new_ip)}">${esc(r.new_ip)}</a> <span class="tiny muted">· ${VIA[r.via] || ""}</span>`
        : error ? "Run the v1.34 SQL file to find their new IP." : "No new IP known yet.";
    });
    $("[data-moveip]", main).onclick = async () => {
      const v = await textDialog(`New IP for ${t.account_name || ip}`, "", "123.45.67.89");
      if (v === undefined || v === null) return;
      const nip = tidyIp(v);
      if (!isFullIp(nip)) return toast("Enter a full IP like 123.45.67.89", true);
      const { data, error } = await sb.rpc("move_to_new_ip", { p_old: ip, p_new: nip });
      if (error) return toast(/move_to_new_ip|Could not find the function/i.test(error.message || "") ? "Run the v1.34 SQL file first" : errMsg(error), true);
      toast(data?.existed ? `Moved to ${nip} (its saved info was kept, blanks filled in)` : `Moved to ${nip}`);
      O().go("ip/" + encodeURIComponent(nip));
    };
  }
  $("[data-unscr]", main) && ($("[data-unscr]", main).onclick = async () => {
    try { await upsertTarget({ ip, scrambled: false }); toast("Scrambled removed"); refresh(); } catch (e) { toast(errMsg(e), true); }
  });
  $("[data-inc]", main).onclick = () => askIncorrect(ip);
  $("[data-purge]", main) && ($("[data-purge]", main).onclick = async () => {
    const { data: n, error: e1 } = await sb.rpc("purge_ip", { p_ip: ip, p_dry_run: true });
    if (e1) return toast(/function|schema/i.test(errMsg(e1)) ? "Run the v1.20.4 SQL file first" : errMsg(e1), true);
    const parts = [
      n.saved_ip && "the saved IP and its software levels",
      (n.wallets_linked || n.wallets_prev) && `${n.wallets_linked + n.wallets_prev} wallet link${n.wallets_linked + n.wallets_prev === 1 ? "" : "s"}`,
      (n.leads || n.lead_lines) && `its Log Lead (${n.lead_lines} log line${n.lead_lines === 1 ? "" : "s"})`,
      n.process_finds && `${n.process_finds} Process Lead find${n.process_finds === 1 ? "" : "s"}`,
      n.spam_report && "its possible-spam report",
      n.flags && `${n.flags} flag${n.flags === 1 ? "" : "s"}`
    ].filter(Boolean);
    if (!(await O().confirmBox({ title: `Delete ${ip} everywhere?`,
      body: `Removes ${parts.join(", ") || "nothing (it isn't anywhere)"}. Wallet IDs stay, just unlinked. Members' own crypto history and slots aren't touched. This can't be undone.`,
      ok: "Delete everywhere", danger: true }))) return;
    const { error } = await sb.rpc("purge_ip", { p_ip: ip, p_dry_run: false });
    if (error) return toast(errMsg(error), true);
    toast(`${ip} deleted everywhere`);
    history.length > 1 ? history.back() : O().go("lookup");
  });
  $("[data-delip]", main) && ($("[data-delip]", main).onclick = async () => {
    if (!(await O().confirmBox({ title: `Delete ${ip}?`,
      body: "Removes this saved IP, its status, account and crew names, and software levels for everyone. Wallet links and logs stay. This can't be undone.",
      ok: "Delete", danger: true }))) return;
    const { error } = await sb.from("targets").delete().eq("ip", ip);
    if (error) return toast(errMsg(error), true);
    toast(`${ip} deleted`);
    history.length > 1 ? history.back() : O().go("lookup");
  });
};

/* ---------- account · crew line for list rows ---------- */
function whoLine(t) {
  const e = O().esc;
  const crew = crewHtml(t);
  if (!t || (!t.account_name && !crew)) return "";
  return `<div class="who-line">${t.account_name ? `<b>${e(t.account_name)}</b>` : ""}${t.account_name && crew ? " · " : ""}${crew ? `<span>${crew}</span>` : ""}</div>`;
}

/* ---------- reusable list row for an IP ---------- */
function targetRow(t, extra = "") {
  const { esc } = O();
  return `<li class="tap" data-goto="${esc(t.ip)}">
    <div class="grow"><div class="mono ip-row">${esc(t.ip)}</div>
      ${whoLine(t)}<div class="tiny muted">LV ${dash(t.player_level)} · FW ${dash(t.firewall)}${t.reputation != null ? ` · REP ${fmtRep(t.reputation)}` : ""}</div>${t.scrambled ? `<div class="tiny" data-newip="${esc(t.ip)}"></div>` : ""}${extra}</div>
    <div class="row-badges">${badges(t)}</div>
    <button class="icon-btn row-copy" data-rowcopy="${esc(t.ip)}" aria-label="Copy IP">${IC.copy}</button>${IC.chev}</li>`;
}
function bindRows(root) {
  O().$$("[data-goto]", root).forEach((li) => (li.onclick = () => O().go("ip/" + encodeURIComponent(li.dataset.goto))));
  O().$$("[data-rowcopy]", root).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); copy(b.dataset.rowcopy); }));
  fillNewIps(root);
}
/* Scrambled rows: "→ new IP" for the player's newest IP (v1.34; quietly nothing before it) */
async function fillNewIps(root) {
  const { $$, esc, sb } = O();
  const spots = $$("[data-newip]", root).filter((el) => !el.dataset.done);
  if (!spots.length) return;
  spots.forEach((el) => (el.dataset.done = "1"));
  const { data, error } = await sb.rpc("scrambled_new_ip", { p_ips: [...new Set(spots.map((el) => el.dataset.newip))] });
  if (error) return;
  const map = new Map((data || []).map((r) => [r.ip, r]));
  spots.forEach((el) => {
    const r = map.get(el.dataset.newip);
    if (!r) return;
    el.innerHTML = `<span class="newip-arrow">→ new IP</span> <a class="mono" href="${ipHref(r.new_ip)}">${esc(r.new_ip)}</a>${r.via === "name" ? ` <span class="muted">(by name)</span>` : ""}`;
    const a = el.querySelector("a");
    if (a) a.onclick = (e) => e.stopPropagation();
  });
}

/* "Show scrambled" option shared by Lookup, Software and the reputation filter.
   Saved to the profile (profiles.show_scrambled). Off = scrambled IPs are left out. */
function showScrambled() { return !!O().S.profile?.show_scrambled; }
function scrambledChip(on) {
  return `<button type="button" class="chip ${on ? "on" : ""}" data-showscr aria-pressed="${on ? "true" : "false"}">Show scrambled</button>`;
}
async function setShowScrambled(on) {
  const { S, sb, errMsg, toast } = O();
  const prev = !!S.profile.show_scrambled;
  S.profile.show_scrambled = on;
  const { error } = await sb.rpc("set_show_scrambled", { p_on: on });
  if (error) { S.profile.show_scrambled = prev; toast(errMsg(error), true); return false; }
  return true;
}

/* =========================================================
   SOFTWARE PAGE
   ========================================================= */
PAGES.software = async function pageSoftware(main) {
  const { sb, esc, $, toast, errMsg } = O();
  const last = (() => { try { return JSON.parse(sessionStorage.getItem("olc-sw-search") || "{}"); } catch (e) { return {}; } })();

  main.innerHTML = `
    <div class="card">
      <div class="card-h">Find software</div>
      <form data-search>
        <div class="row" style="gap:8px;align-items:flex-end">
          <label class="f grow" style="margin:0"><span>Program</span><select class="input" name="prog">
            <option value="all">All programs</option>
            ${PROGRAMS.map((p) => `<option value="${p.key}" ${last.prog === p.key ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
          </select></label>
          <label class="f" style="margin:0;width:92px"><span>Level</span><input class="input" name="lvl" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${esc(last.lvl || "")}" placeholder="5"></label>
        </div>
        <button class="btn primary block" type="submit" style="margin-top:12px">${IC.search} Search</button>
      </form>
      <div class="row" style="gap:8px;align-items:center;margin-top:10px"><div class="hint grow" style="margin:0">All programs ranks IPs by how many of their 10 programs are at that level.${showScrambled() ? "" : " Scrambled IPs are left out."}</div>${scrambledChip(showScrambled())}</div>
      <div data-results style="margin-top:12px"></div>
    </div>

    <div class="card">
      <div class="card-h">Open or add an IP</div>
      <form data-open class="row" style="gap:8px">
        <input class="input mono grow" name="ip" inputmode="decimal" autocomplete="off" placeholder="123.45.67.89">
        <button class="btn primary" type="submit">Open</button>
      </form>
      <button class="btn block ghost" data-add style="margin-top:10px">${IC.plus} Add IP</button>
    </div>

    <div class="card">
      <div class="card-h">Recently updated</div>
      <ul class="list" data-recent><li class="empty">Loading…</li></ul>
    </div>`;

  const results = $("[data-results]", main);
  const search = async (prog, lvl) => {
    sessionStorage.setItem("olc-sw-search", JSON.stringify({ prog, lvl }));
    results.innerHTML = `<div class="empty">Searching…</div>`;
    const n = Number(lvl);
    // scrambled IPs can't be found in the game; scanned-only IPs have nothing but an IP/FW yet
    let q = sb.from("targets").select("*").eq("scanned_only", false);
    if (!showScrambled()) q = q.eq("scrambled", false);
    q = prog === "all" ? q.or(PROGRAMS.map((p) => `${p.key}.eq.${n}`).join(",")) : q.eq(prog, n);
    const { data, error } = await q.limit(300);
    if (error) { results.innerHTML = `<div class="err">${esc(errMsg(error))}</div>`; return; }
    let rows = (await dropCrew(data || [], (t) => [t.ip])).map((t) => ({ t, hits: PROGRAMS.filter((p) => t[p.key] === n) }));
    rows.sort((a, b) => (a.t.scrambled - b.t.scrambled) || (b.hits.length - a.hits.length) ||
      ((a.t.status === "inactive" ? 0 : 1) - (b.t.status === "inactive" ? 0 : 1)));
    if (!rows.length) { results.innerHTML = `<div class="empty">No IPs with ${prog === "all" ? "any program" : esc(PROGRAMS.find((p) => p.key === prog).name)} at level ${n}.</div>`; return; }
    rows = rows.slice(0, 60);
    results.innerHTML = `<div class="tiny mono muted" style="margin-bottom:4px">${rows.length} RESULT${rows.length === 1 ? "" : "S"}</div>
      <ul class="list">${rows.map(({ t, hits }) => targetRow(t, prog === "all"
        ? `<div class="tiny"><b class="hit">${hits.length}/10 at LV ${n}</b> <span class="hits">· ${hits.map((h) => esc(h.name)).join(", ")}</span></div>` : "")).join("")}</ul>`;
    bindRows(results);
  };
  $("[data-search]", main).onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    if (!/^\d{1,4}$/.test(f.lvl.value.trim())) return toast("Enter a level number", true);
    search(f.prog.value, f.lvl.value.trim());
  };
  $("[data-showscr]", main).onclick = async (e) => {
    if (!(await setShowScrambled(!showScrambled()))) return;
    e.currentTarget.classList.toggle("on", showScrambled());
    e.currentTarget.setAttribute("aria-pressed", showScrambled() ? "true" : "false");
    const f = $("[data-search]", main);
    if (/^\d{1,4}$/.test(f.lvl.value.trim())) search(f.prog.value, f.lvl.value.trim());
  };
  if (last.prog && last.lvl) search(last.prog, last.lvl);

  $("[data-open]", main).onsubmit = (e) => {
    e.preventDefault();
    const ip = tidyIp(e.target.ip.value);
    if (!isFullIp(ip)) return toast("Enter a full IP like 123.45.67.89", true);
    O().go("ip/" + encodeURIComponent(ip));
  };
  $("[data-add]", main).onclick = () => addIp();

  let recentQ = sb.from("targets").select("*").eq("scanned_only", false);
  if (!showScrambled()) recentQ = recentQ.eq("scrambled", false);
  const recent = await dropCrew((await recentQ.order("updated_at", { ascending: false }).limit(15)).data || [], (t) => [t.ip]);
  const ul = $("[data-recent]", main);
  if (!ul) return;
  ul.innerHTML = (recent || []).length ? recent.map((t) => targetRow(t)).join("") : `<li class="empty">Nothing saved yet.</li>`;
  bindRows(ul);
};

/* =========================================================
   LOOKUP PAGE — wallet IDs and IPs
   ========================================================= */
function walletCard(w, tmap) {
  const { esc, fmtDateTime } = O();
  const t = w.ip ? tmap[w.ip] : null;
  const prev = w.previous_ips || [];
  return `<div class="card wallet">
    <div class="row">
      <div class="grow"><div class="tiny mono muted">WALLET ID</div><div class="mono wallet-id">${esc(w.wallet)}</div></div>
      <button class="icon-btn" data-copy="${esc(w.wallet)}" aria-label="Copy wallet">${IC.copy}</button>
    </div>
    <div class="kv"><span>Current IP</span><div>${w.ip ? ipText(w.ip) : `<span class="muted">hidden (proxied)</span>`}</div></div>
    ${w.ip && isFullIp(w.ip) ? `<div class="kv"><span>Status</span><div>${badges(t)}</div></div>
      <div class="kv"><span>Level · FW</span><div class="mono">LV ${dash(t?.player_level)} · FW ${dash(t?.firewall)}</div></div>` : ""}
    ${prev.length ? `<details><summary>Previous IPs (${prev.length})</summary>
      <ul class="list">${prev.map((p) => `<li>${ipText(p)}</li>`).join("")}</ul></details>` : ""}
    ${w.ip && isFullIp(w.ip) ? `<div class="row" style="gap:8px;margin-top:12px">
      ${t?.scrambled ? "" : `<button class="btn sm" data-scr="${esc(w.ip)}">Mark IP scrambled</button>`}
      <a class="btn sm primary" href="${ipHref(w.ip)}">Open IP ${IC.chev}</a></div>` : ""}
    <div class="tiny muted" style="margin-top:10px">Updated by ${esc(w.updated_by || "—")}, ${fmtDateTime(w.updated_at)}</div>
    ${O().isMod() ? `<div class="row" style="margin-top:10px"><button class="btn sm danger" data-delw="${esc(w.wallet)}">Delete wallet</button></div>` : ""}
  </div>`;
}

PAGES.lookup = async function pageLookup(main) {
  const { sb, esc, $, $$, render } = O();
  const saved = sessionStorage.getItem("olc-lookup") || "";
  let repF = { on: false, dir: "gt", amt: null };
  try { repF = { ...repF, ...JSON.parse(sessionStorage.getItem("olc-lookup-rep") || "{}") }; } catch (e) {}
  /* software filter: any number of "app <, >, = number" rules (all must match), plus sort and copy */
  const SW_APPS = [["firewall", "Firewall"], ["bypasser", "Bypasser"], ["password_cracker", "Password Cracker"],
    ["password_encryptor", "Password Encryptor"], ["antivirus", "Antivirus"], ["proxy", "Proxy"], ["trace", "Trace"],
    ["spam", "Spam"], ["siphon", "Siphon"], ["rootkit", "Rootkit"]];
  const SW_NAME = Object.fromEntries(SW_APPS);
  const SW_OP = { lt: "<", gt: ">", eq: "=" };
  let swF = { filters: [], sort: "firewall", dir: "asc" };
  try {
    const j = JSON.parse(sessionStorage.getItem("olc-lookup-sw") || "{}");
    swF = {
      filters: (Array.isArray(j.filters) ? j.filters : []).filter((f) => SW_NAME[f.col] && SW_OP[f.op] && Number.isInteger(f.v)),
      sort: j.sort === "player_level" ? "player_level" : "firewall",
      dir: j.dir === "desc" ? "desc" : "asc"
    };
  } catch (e) {}
  const swChips = () => swF.filters.map((f, i) =>
    `<button type="button" class="chip on" data-swrm="${i}">${esc(SW_NAME[f.col])} ${SW_OP[f.op]} ${f.v} ×</button>`).join("");
  const swTitle = () => `Software filter${swF.filters.length ? ` <span class="tiny mono muted">· ${swF.filters.length} active</span>` : ""}`;
  main.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
      <form class="searchbar" data-form style="margin-bottom:0;flex:0 1 250px;min-width:0">
        ${IC.search}<input class="input" type="search" name="q" placeholder="Wallet, IP, name, crew, tag or reboot" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(saved)}">
      </form>
      <button class="btn sm ${showScrambled() ? "primary" : ""}" type="button" data-showscr aria-pressed="${showScrambled() ? "true" : "false"}" style="flex:none">Scrambled</button>
      <button class="btn" type="button" data-clear style="flex:none">Clear</button>
    </div>
    <div class="card compact">
      <details class="fold" data-repfold ${repF.on ? "open" : ""}><summary>Reputation filter${repF.on ? ` <span class="tiny mono muted">· ${repF.dir === "gt" ? "more" : "less"} than ${fmtRep(repF.amt)}</span>` : ""}</summary>
        <form data-repform style="margin-top:12px">
          <div class="seg" style="margin-bottom:10px"><button type="button" data-dir="gt" class="${repF.dir === "gt" ? "on" : ""}">More than</button><button type="button" data-dir="lt" class="${repF.dir === "lt" ? "on" : ""}">Less than</button></div>
          <div class="row" style="gap:8px">
            <input class="input mono grow" name="amt" inputmode="numeric" pattern="[0-9,]*" maxlength="15" autocomplete="off" placeholder="e.g. 10,000" value="${repF.amt != null ? fmtRep(repF.amt) : ""}">
            <button class="btn primary" type="submit">Show</button>
          </div>
          ${repF.on ? `<button type="button" class="btn sm ghost" data-repclear style="margin-top:8px">Clear filter</button>` : ""}
        </form>
      </details>
    </div>
    <div class="card compact">
      <details class="fold" data-swfold ${swF.filters.length ? "open" : ""}><summary data-swtitle>${swTitle()}</summary>
        <div class="chips" data-swchips style="margin-top:12px">${swChips()}</div>
        <form data-swform style="margin-top:12px">
          <div class="row" style="gap:8px;margin-bottom:8px">
            <select class="input sm-select grow" name="col" aria-label="Software">${SW_APPS.map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select>
            <select class="input sm-select" name="op" aria-label="Compare"><option value="lt">less than</option><option value="gt">more than</option><option value="eq">equal to</option></select>
            <input class="input mono" name="v" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="30" aria-label="Level" style="width:76px;flex:none">
          </div>
          <button class="btn block" type="submit">${IC.plus} Add filter</button>
        </form>
        <div class="tiny muted" style="margin:14px 0 6px">Sort by</div>
        <select class="input sm-select" data-swsort aria-label="Sort by" style="width:100%;margin-bottom:8px"><option value="firewall" ${swF.sort === "firewall" ? "selected" : ""}>Firewall</option><option value="player_level" ${swF.sort === "player_level" ? "selected" : ""}>Player level</option></select>
        <div class="seg" style="margin-bottom:12px"><button type="button" data-swdir="asc" class="${swF.dir === "asc" ? "on" : ""}">Least to greatest</button><button type="button" data-swdir="desc" class="${swF.dir === "desc" ? "on" : ""}">Greatest to least</button></div>
        <div class="tiny muted" style="margin-bottom:6px">Copy list: the IPs from the top of the list below</div>
        <form class="row" data-swcopy style="gap:8px">
          <input class="input mono grow" name="n" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="How many, e.g. 25" aria-label="How many IPs to copy">
          <button class="btn primary" type="submit">Copy list</button>
        </form>
      </details>
    </div>
    <button class="btn block ghost" data-add style="margin-bottom:14px">${IC.plus} Add IP</button>
    <div data-rep></div>
    <div data-sw></div>
    <div data-out></div>`;
  const out = $("[data-out]", main), input = $("input", main), repOut = $("[data-rep]", main), swOut = $("[data-sw]", main);

  const show = async (raw) => {
    let term = tidyTerm(raw);
    if (/^[a-z0-9]{20,}$/i.test(term)) term = shortWallet(term);   // a full wallet address: logs only have the short form
    sessionStorage.setItem("olc-lookup", term);
    out.innerHTML = `<div class="loading" style="min-height:120px">Searching</div>`;
    let wallets = [], ips = [], named = [];
    if (!term) {
      wallets = (await sb.from("wallets").select("*").order("updated_at", { ascending: false }).limit(12)).data || [];
    } else {
      const looksIp = /^[\dxX.]+$/.test(term);
      const reqs = [sb.from("wallets").select("*").or(`wallet.ilike.*${term}*,ip.ilike.*${term}*`).limit(25)];
      if (isFullIp(term)) reqs.push(sb.from("wallets").select("*").contains("previous_ips", [term]).limit(25));
      if (looksIp) reqs.push(sb.from("targets").select("*").ilike("ip", `%${term}%`).limit(25));
      const nameTerm = String(raw || "").trim().replace(/[^A-Za-z0-9 ._-]/g, "").replace(/\s+/g, " ");
      const nameReq = !looksIp && nameTerm.length >= 2
        ? sb.from("targets").select("*").or(`account_name.ilike."*${nameTerm}*",crew_name.ilike."*${nameTerm}*",crew_tag.ilike."*${nameTerm}*"`).order("crew_name").limit(60)
        : null;
      const rbHit = !looksIp && LOADOUTS.find((l) => [l.key, l.name, l.net].some((x) => x.toLowerCase() === term.toLowerCase()));
      const rbReq = rbHit ? sb.from("targets").select("*").or(`reboot_type.eq.${rbHit.key},reboot_device.eq.${rbHit.key},reboot_network.eq.${rbHit.key}`).limit(60) : null;
      const [res, nameRes, rbRes] = await Promise.all([Promise.all(reqs), nameReq || Promise.resolve(null), rbReq || Promise.resolve(null)]);
      const seen = new Set();
      res.slice(0, isFullIp(term) ? 2 : 1).forEach((r) => (r.data || []).forEach((w) => { if (!seen.has(w.wallet)) { seen.add(w.wallet); wallets.push(w); } }));
      if (looksIp) ips = res[res.length - 1].data || [];
      if (nameRes && !nameRes.error) named = nameRes.data || [];
      if (rbRes && !rbRes.error) named = [...new Map([...named, ...(rbRes.data || [])].map((t) => [t.ip, t])).values()];
    }
    if (term.length >= 6) {
      const who = await crewInfo(term);
      if (who) { if (tidyTerm(input.value) === term) out.innerHTML = crewCard(who); return; }
    }
    wallets = await dropCrew(wallets, (w) => [w.wallet, w.ip].filter(Boolean));
    ips = await dropCrew(ips, (t) => [t.ip]);
    named = await dropCrew(named, (t) => [t.ip]);
    const hideScr = !showScrambled();
    if (hideScr) { ips = ips.filter((t) => !t.scrambled); named = named.filter((t) => !t.scrambled); }
    ips = newestFirst(ips); named = newestFirst(named);
    const full = [...new Set(wallets.map((w) => w.ip).filter(isFullIp))];
    const tmap = {};
    if (full.length) ((await sb.from("targets").select("*").in("ip", full)).data || []).forEach((t) => (tmap[t.ip] = t));
    if (hideScr) wallets = wallets.filter((w) => !(w.ip && tmap[w.ip]?.scrambled));

    out.innerHTML = `
      ${!term ? `<div class="page-title">Recently updated wallets</div>` : ""}
      ${wallets.map((w) => walletCard(w, tmap)).join("")}
      ${ips.length ? `<div class="card"><div class="card-h">IPs<span class="r">${ips.length}</span></div>
        <ul class="list">${ips.map((t) => targetRow(t)).join("")}</ul></div>` : ""}
      ${named.length ? `<div class="card"><div class="card-h">Account, crew &amp; tag matches<span class="r">${named.length}</span></div>
        <ul class="list">${named.map((t) => targetRow(t)).join("")}</ul></div>` : ""}
      ${term && !wallets.length && !ips.length && !named.length ? `<div class="card"><div class="empty">Nothing found for <span class="mono">${esc(term)}</span>.</div>
        ${isFullIp(term) ? `<button class="btn primary block" data-addthis>${IC.plus} Add ${esc(term)}</button>` : ""}</div>` : ""}
      ${!term && !wallets.length ? `<div class="card"><div class="empty">No wallets yet. They fill in as crew members paste logs (stage 4).</div></div>` : ""}`;
    $$("[data-copy]", out).forEach((b) => (b.onclick = () => copy(b.dataset.copy)));
    $$("[data-scr]", out).forEach((b) => (b.onclick = async () => { if (await askScrambled(b.dataset.scr)) show(input.value); }));
    $$("[data-delw]", out).forEach((b) => (b.onclick = async () => {
      const w = b.dataset.delw;
      if (!(await O().confirmBox({ title: `Delete wallet ${w}?`,
        body: "Removes this wallet ID and its current and previous IP links for everyone. Saved IPs, leads and members' own crypto history stay. If it shows up in someone's log again, it will be added back. This can't be undone.",
        ok: "Delete wallet", danger: true }))) return;
      const { error } = await sb.from("wallets").delete().eq("wallet", w);
      if (error) return O().toast(O().errMsg(error), true);
      O().toast(`Wallet ${w} deleted`);
      show(input.value);
    }));
    bindRows(out);
    const addThis = $("[data-addthis]", out);
    if (addThis) addThis.onclick = () => addIp(term);
  };

  /* reputation filter: IPs above / below an amount, highest rep first */
  const REP_LIMIT = 200;
  const showRep = async () => {
    if (!repF.on) { repOut.innerHTML = ""; return; }
    repOut.innerHTML = `<div class="card"><div class="empty">Loading…</div></div>`;
    let q = sb.from("targets").select("*").not("reputation", "is", null);
    q = repF.dir === "gt" ? q.gt("reputation", repF.amt) : q.lt("reputation", repF.amt);
    if (!showScrambled()) q = q.eq("scrambled", false);
    const { data, error } = await q.order("reputation", { ascending: false }).limit(REP_LIMIT);
    if (error) { repOut.innerHTML = `<div class="card"><div class="empty">${esc(error.message)}</div></div>`; return; }
    const rows = await dropCrew(data || [], (t) => [t.ip]);
    repOut.innerHTML = `<div class="card"><div class="card-h">Rep ${repF.dir === "gt" ? "more" : "less"} than ${fmtRep(repF.amt)}<span class="r">${rows.length}${(data || []).length >= REP_LIMIT ? "+" : ""}</span></div>
      ${rows.length ? `<ul class="list">${rows.map((t) => targetRow(t)).join("")}</ul>
        ${(data || []).length >= REP_LIMIT ? `<div class="hint">Showing the top ${REP_LIMIT}. Raise the amount to narrow it down.</div>` : ""}`
        : `<div class="empty">No saved IPs with reputation ${repF.dir === "gt" ? "above" : "below"} ${fmtRep(repF.amt)}.</div>`}</div>`;
    bindRows(repOut);
  };
  const saveRep = () => { try { sessionStorage.setItem("olc-lookup-rep", JSON.stringify(repF)); } catch (e) {} };
  const rf = $("[data-repform]", main);
  $$("[data-dir]", main).forEach((b) => (b.onclick = () => {
    repF.dir = b.dataset.dir;
    $$("[data-dir]", main).forEach((x) => x.classList.toggle("on", x === b));
  }));
  rf.onsubmit = (e) => {
    e.preventDefault();
    const v = rf.amt.value.replace(/[,\s]/g, "");
    if (!/^\d{1,12}$/.test(v)) { O().toast("Enter an amount, like 10,000", true); return; }
    repF = { ...repF, on: true, amt: Number(v) };
    saveRep(); rf.amt.blur(); render();
  };
  $("[data-repclear]", main) && ($("[data-repclear]", main).onclick = () => { repF = { ...repF, on: false }; saveRep(); render(); });
  showRep();

  /* software filter: every rule must match; sorted as chosen; top 200 shown, up to 1,000 can be copied */
  const SW_SHOW = 200, SW_FETCH = 1000;
  let swRows = [], swRun = 0;
  const saveSw = () => { try { sessionStorage.setItem("olc-lookup-sw", JSON.stringify(swF)); } catch (e) {} };
  const showSw = async () => {
    const run = ++swRun;
    if (!swF.filters.length) { swRows = []; swOut.innerHTML = ""; return; }
    swOut.innerHTML = `<div class="card"><div class="empty">Loading…</div></div>`;
    let q = sb.from("targets").select("*");
    swF.filters.forEach((f) => { q = f.op === "lt" ? q.lt(f.col, f.v) : f.op === "gt" ? q.gt(f.col, f.v) : q.eq(f.col, f.v); });
    if (!showScrambled()) q = q.eq("scrambled", false);
    const { data, error } = await q.order(swF.sort, { ascending: swF.dir === "asc", nullsFirst: false }).order("ip").limit(SW_FETCH);
    if (run !== swRun) return;   // the filters changed while this was loading
    if (error) { swOut.innerHTML = `<div class="card"><div class="empty">${esc(error.message)}</div></div>`; return; }
    swRows = await dropCrew(data || [], (t) => [t.ip]);
    if (run !== swRun) return;
    const apps = [...new Set(swF.filters.map((f) => f.col))].filter((c) => c !== "firewall");
    const more = (t) => (apps.length ? `<div class="tiny muted">${apps.map((c) => `${SW_NAME[c]} ${dash(t[c])}`).join(" · ")}</div>` : "");
    const shown = swRows.slice(0, SW_SHOW);
    swOut.innerHTML = `<div class="card"><div class="card-h">${esc(swF.filters.map((f) => `${SW_NAME[f.col]} ${SW_OP[f.op]} ${f.v}`).join(" and "))}<span class="r">${swRows.length}${(data || []).length >= SW_FETCH ? "+" : ""}</span></div>
      ${shown.length ? `<ul class="list">${shown.map((t) => targetRow(t, more(t))).join("")}</ul>
        ${swRows.length > SW_SHOW || (data || []).length >= SW_FETCH ? `<div class="hint">Showing the top ${Math.min(SW_SHOW, swRows.length)}. Copy list can take up to ${Math.min(swRows.length, SW_FETCH).toLocaleString("en-US")}. Add a filter to narrow it down.</div>` : ""}`
        : `<div class="empty">No saved IPs match${showScrambled() ? "" : " (scrambled IPs are left out)"}.</div>`}</div>`;
    bindRows(swOut);
  };
  const swRefresh = () => {
    $("[data-swchips]", main).innerHTML = swChips();
    $("[data-swtitle]", main).innerHTML = swTitle();
    $$("[data-swrm]", main).forEach((b) => (b.onclick = () => { swF.filters.splice(Number(b.dataset.swrm), 1); saveSw(); swRefresh(); showSw(); }));
  };
  const sf = $("[data-swform]", main);
  sf.onsubmit = (e) => {
    e.preventDefault();
    const v = sf.v.value.trim();
    if (!/^\d{1,4}$/.test(v)) { O().toast("Enter a level, like 30", true); return; }
    swF.filters.push({ col: sf.col.value, op: sf.op.value, v: Number(v) });
    sf.v.value = ""; sf.v.blur();
    saveSw(); swRefresh(); showSw();
  };
  $("[data-swsort]", main).onchange = (e) => { swF.sort = e.target.value === "player_level" ? "player_level" : "firewall"; saveSw(); showSw(); };
  $$("[data-swdir]", main).forEach((b) => (b.onclick = () => {
    swF.dir = b.dataset.swdir;
    $$("[data-swdir]", main).forEach((x) => x.classList.toggle("on", x === b));
    saveSw(); showSw();
  }));
  $("[data-swcopy]", main).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.currentTarget, n = Number(f.n.value.trim());
    if (!swF.filters.length || !swRows.length) { O().toast("Add a filter first. There are no IPs to copy", true); return; }
    if (!Number.isInteger(n) || n < 1) { O().toast("Type how many IPs to copy", true); return; }
    const ips = swRows.slice(0, n).map((t) => t.ip), text = ips.join("\n");
    const said = `Copied ${ips.length} IP${ips.length === 1 ? "" : "s"}${n > ips.length ? ` (only ${ips.length} match)` : ""}`;
    try { await navigator.clipboard.writeText(text); O().toast(said); return; } catch (err) {}
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); O().toast(said); } catch (err) { O().toast("Couldn't copy", true); }
    ta.remove();
  };
  swRefresh();
  showSw();

  let timer;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => show(input.value), 350); });
  $("[data-form]", main).onsubmit = (e) => { e.preventDefault(); clearTimeout(timer); input.blur(); show(input.value); };
  $("[data-clear]", main).onclick = () => { clearTimeout(timer); input.value = ""; show(""); input.focus(); };
  $("[data-add]", main).onclick = () => addIp();
  $("[data-showscr]", main).onclick = async (e) => {
    const b = e.currentTarget;
    if (!(await setShowScrambled(!showScrambled()))) return;
    b.classList.toggle("primary", showScrambled());
    b.setAttribute("aria-pressed", showScrambled() ? "true" : "false");
    show(input.value);
    showRep();
    showSw();
  };
  show(saved);
};

/* =========================================================
   SPAM PAGE — shared inactive spam list (slots arrive in stage 5)
   ========================================================= */
PAGES.spam = async function pageSpam(main) {
  const { sb, esc, $, $$, toast, errMsg, render } = O();
  const prefs = (() => { try { return JSON.parse(localStorage.getItem("olc-spam-filter") || "{}"); } catch (e) { return {}; } })();
  const f = { hideScr: prefs.hideScr !== false, lv25: !!prefs.lv25, inactiveOnly: prefs.inactiveOnly !== false };

  const { data, error } = await sb.from("targets").select("*").eq("in_pool", true).limit(1000);
  if (error) throw error;
  const all = (await dropCrew(data || [], (t) => [t.ip])).sort((a, b) =>
    ((a.firewall ?? 1e9) - (b.firewall ?? 1e9)) || ((b.player_level ?? 0) - (a.player_level ?? 0)));

  main.innerHTML = `
    <div data-slots><div class="loading" style="min-height:120px">Loading your slots</div></div>
    <div class="card">
      <div class="card-h">Add to inactive spam list</div>
      <form data-add>
        <label class="f"><span>IP</span><input class="input mono" name="ip" inputmode="decimal" autocomplete="off" placeholder="123.45.67.89"></label>
        <div class="row" style="gap:10px">
          <label class="f grow"><span>Firewall (FW)</span><input class="input" name="fw" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="4"></label>
          <label class="f grow"><span>Account level</span><input class="input" name="lv" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="30"></label>
        </div>
        <div class="err"></div>
        <button class="btn primary block" type="submit">${IC.plus} Add to list</button>
      </form>
    </div>

    <div class="card">
      <div class="card-h">Inactive spam list<span class="r" data-count></span></div>
      <div class="chips">
        <button class="chip ${f.inactiveOnly ? "on" : ""}" data-f="inactiveOnly">Inactive only</button>
        <button class="chip ${f.lv25 ? "on" : ""}" data-f="lv25">Level 25+</button>
        <button class="chip ${f.hideScr ? "on" : ""}" data-f="hideScr">Hide scrambled</button>
      </div>
      <div class="tiny muted" style="margin:8px 0 4px">Lowest firewall first.</div>
      <ul class="list" data-list></ul>
    </div>

`;

  const draw = () => {
    const rows = all.filter((t) => (!f.hideScr || !t.scrambled) && (!f.lv25 || (t.player_level ?? 0) >= 25)
      && (!f.inactiveOnly || t.status === "inactive"));
    $("[data-count]", main).textContent = `${rows.length} of ${all.length}`;
    $("[data-list]", main).innerHTML = rows.length
      ? rows.map((t) => `<li class="tap" data-goto="${esc(t.ip)}">
          <div class="fw-pill mono"><small>FW</small>${dash(t.firewall)}</div>
          <div class="grow"><div class="mono ip-row">${esc(t.ip)}</div>
            ${whoLine(t)}<div class="tiny muted">LV ${dash(t.player_level)}${t.reputation != null ? ` · REP ${fmtRep(t.reputation)}` : ""}${t.pool_added_by ? ` · added by ${esc(t.pool_added_by)}` : ""}</div></div>
          ${t.status !== "inactive" || t.scrambled ? `<div class="row-badges">${badges({ ...t, in_pool: false })}</div>` : ""}
          <button class="icon-btn" data-copy="${esc(t.ip)}" aria-label="Copy IP">${IC.copy}</button></li>`).join("")
      : `<li class="empty">No IPs match these filters.</li>`;
    $$("[data-copy]", main).forEach((b) => (b.onclick = (e) => { e.stopPropagation(); copy(b.dataset.copy); }));
    bindRows($("[data-list]", main));
  };
  $$("[data-f]", main).forEach((b) => (b.onclick = () => {
    f[b.dataset.f] = !f[b.dataset.f];
    b.classList.toggle("on", f[b.dataset.f]);
    try { localStorage.setItem("olc-spam-filter", JSON.stringify(f)); } catch (e) {}
    draw();
  }));
  draw();
  if (window.OLC_SLOTS) window.OLC_SLOTS.mountSpamSlots($("[data-slots]", main)).catch((e) => toast(errMsg(e), true));

  $("[data-add]", main).onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, err = $(".err", form);
    const ip = tidyIp(form.ip.value), fw = form.fw.value.trim(), lv = form.lv.value.trim();
    err.textContent = "";
    if (!isFullIp(ip)) return (err.textContent = "Enter a full IP like 123.45.67.89");
    if (!/^\d{1,4}$/.test(fw) || !/^\d{1,4}$/.test(lv)) return (err.textContent = "Firewall and account level must be numbers");
    if (Number(lv) < 25) return (err.textContent = "The spam list is for level 25 and up");
    if (await crewInfo(ip)) return (err.textContent = CREW_MSG);
    try {
      await upsertTarget({ ip, status: "inactive", firewall: Number(fw), player_level: Number(lv), in_pool: true });
      const { data: t } = await sb.from("targets").select("*").eq("ip", ip).maybeSingle();
      toast(t && !t.in_pool
        ? (t.removes_spam ? "Not added: this IP removes spam" : t.scrambled ? "Not added: this IP is scrambled" : t.status === "active" ? "Not added: this IP is marked Active. Flag it if that's wrong." : "Not added: it doesn't meet the spam list rules")
        : "Added to spam list", t && !t.in_pool);
      render();
    } catch (ex) { err.textContent = errMsg(ex); }
  };
};

/* =========================================================
   ADD IP — one full screen  (#/add or #/add/<ip>)
   IP, wallet ID, status, player level and all 10 software
   levels, with a Paste option. If the IP is already saved, its
   known values are filled in and only changes are saved.
   ========================================================= */
const addIp = (ip) => O().go("add" + (ip ? "/" + encodeURIComponent(ip) : ""));

PAGES.add = async function pageAdd(main, prefill) {
  const { sb, esc, $, $$, toast, errMsg, isMod, btnBusy } = O();
  prefill = isFullIp(tidyIp(prefill)) ? tidyIp(prefill) : "";
  const numIn = (name, ph = "") =>
    `<input class="input mono" name="${name}" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="${ph}">`;

  main.innerHTML = `
    <a class="back-link" href="javascript:history.back()">${IC.back} Back</a>
    <form data-form autocomplete="off">
      <div class="card accent">
        <div class="card-h">Add IP</div>
        <button type="button" class="btn block" data-tpaste style="margin-bottom:12px">${IC.paste} Paste device / wallet / apps</button>
        <div data-tpastebox hidden style="margin-bottom:14px">
          <textarea class="input mono" rows="5" placeholder="Paste the Device Home, Wallet or Apps screen. One at a time or all together."></textarea>
          <div class="small" data-tpastemsg style="margin-top:8px"></div>
        </div>
        <label class="f"><span>IP</span><input class="input mono" name="ip" inputmode="decimal" placeholder="123.45.67.89" value="${esc(prefill)}"></label>
        <div data-known></div>
        <label class="f"><span>Account name (optional)</span><input class="input" name="account_name" maxlength="40" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="In-game account name"></label>
        <div class="crew-pair">
          <label class="f"><span>Crew (optional)</span><input class="input" name="crew_name" maxlength="40" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Crew they belong to"></label>
          <label class="f"><span>Tag</span><input class="input mono" name="crew_tag" maxlength="12" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="SS"></label>
        </div>
        <label class="f"><span>Reputation (optional)</span><input class="input mono" name="reputation" inputmode="numeric" pattern="[0-9,]*" maxlength="15" autocomplete="off" placeholder="e.g. 14250"></label>
        <label class="f"><span>Wallet ID (optional)</span><input class="input mono" name="wallet" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="e.g. wasd...518c"></label>
        <div class="f"><span class="flabel">Status</span>
          <div class="seg" style="margin:0;grid-template-columns:1fr 1fr 1fr">
            <button type="button" data-st="unknown">Unknown</button><button type="button" data-st="active">Active</button><button type="button" data-st="inactive" class="on">Inactive</button></div>
          <div class="hint" data-st-hint></div></div>
        <label class="f" style="margin-top:12px"><span>Player level</span>${numIn("player_level", "e.g. 32")}</label>
        <label class="f"><span>Reboot number (optional)</span>${numIn("reboot_num", "e.g. 6")}</label>
        <label class="f"><span>Reboot type</span><select class="input" name="reboot_type"><option value="">—</option>${LOADOUTS.map((l) => `<option value="${l.key}">${l.name}</option>`).join("")}</select></label>
        <div data-rb-deep hidden>
          <label class="f"><span>Reboot device</span><select class="input" name="reboot_device"><option value="">—</option>${LOADOUTS.map((l) => `<option value="${l.key}">${l.name}</option>`).join("")}</select></label>
          <label class="f"><span>Device level</span>${numIn("device_level", "e.g. 5")}</label>
          <label class="f"><span>Reboot network</span><select class="input" name="reboot_network"><option value="">—</option>${LOADOUTS.map((l) => `<option value="${l.key}">${l.net}</option>`).join("")}</select></label>
          <label class="f"><span>Network level</span>${numIn("network_level", "e.g. 8")}</label>
        </div>
        <button type="button" class="pool-toggle" data-pool aria-pressed="false"><span class="box">${IC.check}</span>
          <span class="grow"><b>Add to inactive spam list</b><span class="tiny muted" data-pool-note>Shared with the crew. Saves the IP as Inactive.</span></span></button>
      </div>

      <div class="card">
        <div class="card-h">Software<span class="r" data-swcount>0 of 10</span></div>
        <button type="button" class="btn block" data-paste style="margin-bottom:12px">${IC.paste} Paste software screen</button>
        <div data-pastebox hidden style="margin-bottom:12px">
          <textarea class="input mono" rows="5" placeholder="Antivirus&#10;Scans and removes viruses…&#10;LVL 34&#10;…"></textarea>
          <div class="tiny mono muted" data-pastemsg style="margin-top:6px"></div>
        </div>
        <div class="sw-form">${PROGRAMS.map((p) => `
          <label class="f" style="margin:0"><span>${esc(p.name)}</span>${numIn(p.key, "—")}</label>`).join("")}</div>
        <div class="hint">Leave a box empty if you don't know it.</div>
      </div>

      <div class="err" data-err></div>
      <button class="btn primary block" type="submit">${IC.plus} Save IP</button>
    </form>`;

  const f = $("[data-form]", main), errBox = $("[data-err]", main);
  let status = "inactive", existing = null, loadedFor = null, toPool = false, report = null, crew = null;
  const poolBtn = $("[data-pool]", main), poolNote = $("[data-pool-note]", main);
  const POOL_NOTE = "Shared with the crew. Saves the IP as Inactive.";

  const setStatus = (s) => {
    status = s;
    $$("[data-st]", main).forEach((b) => b.classList.toggle("on", b.dataset.st === s));
    if (s !== "inactive" && toPool && !existing?.in_pool) setPool(false);
  };
  const setPool = (on) => {
    toPool = on;
    poolBtn.classList.toggle("on", on);
    poolBtn.setAttribute("aria-pressed", on ? "true" : "false");
    if (on && status !== "inactive") setStatus("inactive");
  };
  const paintPool = () => {
    if (existing?.in_pool) {
      poolBtn.disabled = true; setPool(true);
      poolNote.textContent = "Already on the inactive spam list.";
    } else {
      poolBtn.disabled = false;
      poolNote.textContent = report
        ? `Reported at ${report.per_hour ?? "100+"}/hr by ${report.reported_by || "a member"}. Marked for the spam list as Inactive.`
        : POOL_NOTE;
    }
  };
  poolBtn.onclick = () => { if (!poolBtn.disabled) setPool(!toPool); };
  const statusLocked = () => false;
  $$("[data-st]", main).forEach((b) => (b.onclick = () => { if (!statusLocked()) setStatus(b.dataset.st); }));

  const countSw = () => {
    const n = PROGRAMS.filter((p) => f[p.key].value.trim() !== "").length;
    $("[data-swcount]", main).textContent = `${n} of 10`;
  };
  PROGRAMS.forEach((p) => f[p.key].addEventListener("input", countSw));

  // If the IP is already saved, fill in what's known
  const checkIp = async () => {
    const ip = tidyIp(f.ip.value);
    const box = $("[data-known]", main);
    if (!isFullIp(ip)) { box.innerHTML = ""; existing = null; loadedFor = null; return; }
    if (ip === loadedFor) return;
    loadedFor = ip;
    crew = await crewInfo(ip);
    if (tidyIp(f.ip.value) !== ip) return;
    $("button[type=submit]", f).disabled = !!crew;
    if (crew) { existing = null; report = null; box.innerHTML = crewCard(crew); return; }
    const [tR, wR, pR] = await Promise.all([
      sb.from("targets").select("*").eq("ip", ip).maybeSingle(),
      sb.from("wallets").select("wallet").eq("ip", ip).limit(3),
      sb.from("possible_spam").select("per_hour,reported_by").eq("ip", ip).eq("dismissed", false).maybeSingle()
    ]);
    if (tidyIp(f.ip.value) !== ip) return;
    existing = tR.data || null;
    report = (pR && !pR.error && pR.data) || null;
    const ws = (wR.data || []).map((w) => w.wallet);
    if (existing) {
      ["player_level", "account_name", "crew_name", "crew_tag", "reputation", "reboot_num", "reboot_type", "reboot_device", "reboot_network", "device_level", "network_level", ...PROGRAMS.map((p) => p.key)].forEach((k) => {
        if (f[k].value.trim() === "" && existing[k] != null) f[k].value = existing[k];
      });
      rbDeep();
      setStatus(existing.status || "unknown");
      if (!f.wallet.value.trim() && ws.length) f.wallet.value = ws[0];
      countSw();
    }
    // Reported at 100/hr: mark it for the spam list and Inactive
    if (report && !existing?.in_pool) { setPool(true); setStatus("inactive"); }
    else if (!report && !existing?.in_pool && toPool && poolBtn.dataset.auto) setPool(false);
    poolBtn.dataset.auto = report ? "1" : "";
    paintPool();
    box.innerHTML = existing
      ? `<div class="term small" style="margin:-4px 0 12px">&gt; Already saved. Known values are filled in; only changes are saved. <a href="${ipHref(ip)}">Open IP</a></div>`
      : "";
    $("[data-st-hint]", main).textContent = statusLocked() ? "Only a Mod can change a known status. Flag it on the IP page if it's wrong." : "";
  };
  // Reboot 6 and up asks for device and network
  const rbDeep = () => { const n = Number(f.reboot_num.value); $("[data-rb-deep]", main).hidden = !(n >= 6); };
  f.reboot_num.addEventListener("input", rbDeep);
  f.ip.addEventListener("input", () => checkIp());
  if (prefill) checkIp(); else setTimeout(() => f.ip.focus(), 60);

  // Paste Device Home / Wallet / Apps: fills everything it finds
  const tbox = $("[data-tpastebox]", main), tta = $("textarea", tbox), tmsg = $("[data-tpastemsg]", main);
  $("[data-tpaste]", main).onclick = () => { tbox.hidden = !tbox.hidden; if (!tbox.hidden) tta.focus(); };
  tta.addEventListener("input", () => {
    if (!tta.value.trim()) { tmsg.innerHTML = ""; return; }
    const r = readTargetPaste(tta.value);
    const got = [];
    if (r.ip) { f.ip.value = r.ip; got.push(`IP <span class="mono">${esc(r.ip)}</span>`); }
    if (r.name) { f.account_name.value = r.name; got.push(`name <b>${esc(r.name)}</b>`); }
    if (r.crew_tag) { f.crew_tag.value = r.crew_tag; got.push(`tag <span class="mono">[${esc(r.crew_tag)}]</span>`); }
    if (r.player_level != null) { f.player_level.value = r.player_level; got.push(`LVL ${r.player_level}`); }
    if (r.reputation != null) { f.reputation.value = r.reputation; got.push(`rep ${r.reputation.toLocaleString()}`); }
    if (r.wallet) { f.wallet.value = r.wallet; got.push("wallet ID"); }
    if (r.reboot_num != null) { f.reboot_num.value = r.reboot_num; got.push(`reboot R${r.reboot_num}`); }
    if (r.reboot_device) {
      f.reboot_device.value = r.reboot_device; f.reboot_type.value = r.reboot_device;
      got.push(`${LOADOUTS.find((l) => l.key === r.reboot_device).name} device`);
    }
    if (r.reboot_network) { f.reboot_network.value = r.reboot_network; got.push("reboot network"); }
    if (r.device_level != null) f.device_level.value = r.device_level;
    if (r.network_level != null) f.network_level.value = r.network_level;
    rbDeep();
    const swN = Object.keys(r.software).length;
    Object.entries(r.software).forEach(([k, v]) => (f[k].value = v));
    if (swN) got.push(`${swN} software level${swN === 1 ? "" : "s"}`);
    countSw();
    const scr = { device: "Device Home", wallet: "Wallet", apps: "Apps" };
    tmsg.innerHTML = !got.length
      ? `<span class="muted">Nothing found yet. Copy the whole screen from the game.</span>`
      : `<div class="tiny mono muted">READ ${r.screens.map((x) => scr[x]).join(" + ").toUpperCase() || "PASTE"}</div>
         <div>${got.join(" · ")}</div>
         ${r.nameClash ? `<div class="err" style="margin-top:6px">Names don't match: ${r.names.map((n) => `${esc(n.name)} (${n.where})`).join(", ")}. Check these are the same player.</div>` : ""}
         ${!r.ip && !isFullIp(tidyIp(f.ip.value)) ? `<div class="hint" style="margin-top:6px">No IP in this paste. Paste the Device Home too, or type the IP.</div>` : ""}`;
    checkIp();
  });

  // Paste the software screen: fills the boxes
  const pbox = $("[data-pastebox]", main), pta = $("textarea", pbox);
  $("[data-paste]", main).onclick = () => { pbox.hidden = !pbox.hidden; if (!pbox.hidden) pta.focus(); };
  pta.addEventListener("input", () => {
    const found = readSoftwarePaste(pta.value);
    Object.entries(found).forEach(([k, v]) => (f[k].value = v));
    const n = Object.keys(found).length;
    $("[data-pastemsg]", main).textContent = pta.value.trim() ? `FILLED IN ${n} OF ${PROGRAMS.length}` : "";
    countSw();
  });

  f.onsubmit = async (e) => {
    e.preventDefault();
    errBox.textContent = "";
    const ip = tidyIp(f.ip.value);
    if (!isFullIp(ip)) return (errBox.textContent = "Enter a full IP like 123.45.67.89");
    if (loadedFor !== ip) await checkIp();
    if (crew) return (errBox.textContent = CREW_MSG);
    const wallet = f.wallet.value.trim();
    if (wallet && /\s/.test(wallet)) return (errBox.textContent = "Wallet ID can't contain spaces");
    const row = { ip };
    for (const k of ["player_level", ...PROGRAMS.map((p) => p.key)]) {
      const v = f[k].value.trim();
      if (v === "") continue;
      if (!/^\d{1,4}$/.test(v)) return (errBox.textContent = "Levels must be numbers");
      if (!existing || Number(existing[k]) !== Number(v) || existing[k] == null) row[k] = Number(v);
    }
    const rep = f.reputation.value.trim().replace(/[,\s]/g, "");
    if (rep !== "") {
      if (!/^\d{1,12}$/.test(rep)) return (errBox.textContent = "Reputation must be a number");
      if (!existing || Number(existing.reputation) !== Number(rep) || existing.reputation == null) row.reputation = Number(rep);
    }
    for (const k of ["account_name", "crew_name", "crew_tag"]) {
      const v = f[k].value.trim().replace(/\s+/g, " ");
      if (v && (!existing || existing[k] !== v)) row[k] = v;
    }
    if (!existing || (existing.status !== status && !statusLocked())) row.status = status;
    const rbN = f.reboot_num.value.trim(), rbType = f.reboot_type.value || null;
    if (rbN !== "") {
      if (!/^\d{1,3}$/.test(rbN)) return (errBox.textContent = "Reboot number must be a number");
      row.reboot_num = Number(rbN);
    }
    if (row.reboot_num >= 6) {
      const dev = f.reboot_device.value, net = f.reboot_network.value;
      if (!dev || !net) return (errBox.textContent = "Reboot 6 and up needs a reboot device and network");
      row.reboot_device = dev; row.reboot_network = net;
    } else if (rbType) {
      row.reboot_device = rbType; row.reboot_network = rbType;
    }
    if (rbType) row.reboot_type = rbType;
    for (const k of ["device_level", "network_level"]) {
      const v = f[k].value.trim();
      if (v === "") continue;
      if (!/^\d{1,2}$/.test(v)) return (errBox.textContent = "Levels must be numbers");
      row[k] = Number(v);
    }
    const addingToPool = toPool && !existing?.in_pool;
    if (addingToPool) {
      const lvl = Number(f.player_level.value.trim() || existing?.player_level || 0);
      if (lvl < 25) return (errBox.textContent = "The spam list is for level 25 and up. Enter the player level, or untick Add to inactive spam list.");
      if (existing?.scrambled) return (errBox.textContent = "Scrambled IPs can't go on the spam list.");
    }
    if (addingToPool) { row.in_pool = true; row.status = "inactive"; }
    const btn = $("button[type=submit]", f);
    btnBusy(btn, true, "Saving…");
    try {
      let a = false;
      if (!existing || Object.keys(row).length > 1) a = await upsertTarget(row);
      if (wallet) {
        const { error } = await sb.rpc("link_wallet", { p_wallet: wallet, p_ip: ip });
        if (error) throw error;
      }
      if (addingToPool && report) await sb.from("possible_spam").update({ dismissed: true }).eq("ip", ip).then(() => {}, () => {});
      toast((existing ? "IP updated" : "IP saved") + (addingToPool ? " · added to spam list" : "") + activeNote(a));
      O().go("ip/" + encodeURIComponent(ip));
    } catch (ex) { btnBusy(btn, false); errBox.textContent = errMsg(ex); }
  };
};

/* shared with later page modules */
window.OLC_GAME = { IC, copy, isFullIp, ipText, badges, dash, tidyIp, PROGRAMS, upsertTarget, addIp,
  readSoftwarePaste, shortWallet, myDevice, setMyDevice, crewSet, crewInfo, dropCrew, crewCard, CREW_MSG };
})();
