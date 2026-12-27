/* =========================================================
   OLC Database — My Info (v1.8.0)
   My Device · Leveling Guide · Level History
   Private to each member: only you see your own device.
   ========================================================= */
(() => {
"use strict";
const O = () => window.OLC;
const G = () => window.OLC_GAME;
const PAGES = (window.OLC_PAGES = window.OLC_PAGES || {});

const CLASSES = [
  { key: "ghost", name: "Ghost" }, { key: "vector", name: "Vector" }, { key: "scythe", name: "Scythe" },
  { key: "cipher", name: "Cipher" }, { key: "apex", name: "Apex" }
];
const SPLIT_FROM = 6;                           // from R6 on, device and network can differ
const APEX_BYPASS = 3;
const clsName = (k) => (CLASSES.find((c) => c.key === k) || {}).name || "";
const HARDWARE = [
  { key: "device_level", name: "Device", max: 12 },
  { key: "network_level", name: "Network", max: 11 },
  { key: "botnet_level", name: "Botnet", max: 7 }
];
const ONE_TIME = [{ key: "notepad", name: "Notepad" }, { key: "message_encryptor", name: "Message Encryptor" }];
const BOTNET_TIERS = ["Free", "Node", "Cluster", "Grid", "Farm", "Hive", "Nexus"];
const appName = (k) => k === "keygen" ? "Keygen" : k === "player_level" ? "Player level"
  : (HARDWARE.find((h) => h.key === k) || {}).name || (ONE_TIME.find((h) => h.key === k) || {}).name
  || (G().PROGRAMS.find((p) => p.key === k) || { name: k }).name;
const DAY = 86400000;
const days = (a, b) => (new Date(b) - new Date(a)) / DAY;
const fmtDays = (d) => (d < 10 ? (Math.round(d * 10) / 10) : Math.round(d)) + "d";

const missingDb = (e) => e && (/member_devices|device_runs|device_levels|device_reboot/i.test(e.message || "") ||
  ["PGRST202", "PGRST205", "42P01"].includes(e.code));
const needUpdate = `<div class="card warn"><div class="card-h">Database update needed</div>
  <p class="small" style="margin:0">My Info needs the latest database update. The Admin runs it once in Supabase (SQL Editor).</p></div>`;

/* ---------- load / save my device ---------- */
async function loadDevice() {
  const { sb, S } = O();
  const { data, error } = await sb.from("member_devices").select("*").eq("user_id", S.profile.id).maybeSingle();
  if (error) throw error;
  G().setMyDevice(data);
  return data;
}
async function saveDevice(changes) {
  const { sb, S } = O();
  const { data, error } = await sb.from("member_devices")
    .upsert({ user_id: S.profile.id, ...changes }, { onConflict: "user_id" }).select().single();
  if (error) throw error;
  G().setMyDevice(data);
  return data;
}
const bypassLimit = (d) => (d?.bypasser ?? 0) + (d?.device_class === "apex" ? APEX_BYPASS : 0);
function classPill(d) {
  const { esc } = O();
  if (!d?.device_class) return `<span class="cls-pill">No class · R${d?.reboots ?? 0}</span>`;
  if ((d.reboots ?? 0) >= SPLIT_FROM) {
    const n = d.network_class || d.device_class;
    return `<span class="cls-pill cls-${esc(d.device_class)}">Device ${esc(clsName(d.device_class))} · R${d.reboots}</span>
      <span class="cls-pill cls-${esc(n)}">Network ${esc(clsName(n))}</span>`;
  }
  const net = d.network_class && d.network_class !== d.device_class
    ? ` <span class="cls-pill sm cls-${esc(d.network_class)}">net ${esc(clsName(d.network_class))}</span>` : "";
  return `<span class="cls-pill cls-${esc(d.device_class)}">${esc(clsName(d.device_class))} · R${d.reboots}</span>${net}`;
}

/* ---------- small dialogs ---------- */
function numberAsk(title, value, hint = "") {
  const { modal, esc, $ } = O();
  return new Promise((done) => {
    modal(`<h3>${esc(title)}</h3>
      <form><input class="input mono" inputmode="numeric" pattern="[0-9]*" maxlength="4" value="${esc(value ?? "")}">
      ${hint ? `<div class="hint">${esc(hint)}</div>` : ""}<div class="err"></div>
      <div class="btns"><button class="btn" type="button" data-no>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`,
    (w, close) => {
      const inp = $("input", w);
      setTimeout(() => { inp.focus(); inp.select(); }, 60);
      $("[data-no]", w).onclick = () => { close(); done(undefined); };
      $("form", w).onsubmit = (e) => {
        e.preventDefault();
        const v = inp.value.trim();
        if (!/^\d{1,4}$/.test(v)) { $(".err", w).textContent = "Enter a number"; return; }
        close(); done(Number(v));
      };
    });
  });
}
const fmt = (v) => Number(v).toLocaleString("en-US");
function lvlSub(d) {
  if (d?.player_level == null || d.player_xp == null) return "";
  const req = window.OLC_UPG.charTarget(d.player_level);
  return `<div class="tiny mono muted" style="margin-top:2px">${fmt(d.player_xp)} / ${fmt(req)}</div>`;
}
/* Player level + XP, typed in from the game (Character Builder imports them) */
function levelAsk(d) {
  const { modal, esc, $ } = O();
  const U = window.OLC_UPG;
  return new Promise((done) => {
    modal(`<h3>Player level</h3>
      <p class="small muted" style="margin-top:0">Type them as the game shows them. The Character Builder imports both.</p>
      <form><div class="up-two">
        <label class="up-f"><span>LVL</span><input class="input mono" name="l" inputmode="numeric" pattern="[0-9]*" maxlength="3" value="${esc(d?.player_level ?? "")}"></label>
        <label class="up-f"><span>XP (before the /)</span><input class="input mono" name="x" inputmode="numeric" pattern="[0-9]*" maxlength="7" value="${esc(d?.player_xp ?? "")}" placeholder="0"></label>
      </div><div class="hint" data-req></div><div class="err"></div>
      <div class="btns"><button class="btn" type="button" data-no>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`,
    (w, close) => {
      const f = $("form", w);
      const show = () => {
        const l = Number(f.l.value), req = U.charTarget(l);
        $("[data-req]", w).textContent = req ? `LVL ${l} needs ${fmt(req)} XP to level up.` : "";
      };
      [f.l, f.x].forEach((i) => i.addEventListener("input", () => { i.value = i.value.replace(/[^\d]/g, ""); show(); }));
      show();
      setTimeout(() => { f.l.focus(); f.l.select(); }, 60);
      $("[data-no]", w).onclick = () => { close(); done(null); };
      f.onsubmit = (e) => {
        e.preventDefault();
        const l = Number(f.l.value), x = Number(f.x.value || 0), req = U.charTarget(l);
        if (!req) { $(".err", w).textContent = "Enter your level"; return; }
        if (x >= req) { $(".err", w).textContent = `XP must be less than ${fmt(req)} at LVL ${l}`; return; }
        close(); done({ player_level: l, player_xp: x });
      };
    });
  });
}
function textAsk(title, value, { placeholder = "", mono = true, check } = {}) {
  const { modal, esc, $ } = O();
  return new Promise((done) => {
    modal(`<h3>${esc(title)}</h3>
      <form><input class="input ${mono ? "mono" : ""}" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${esc(placeholder)}" value="${esc(value ?? "")}">
      <div class="hint">Leave empty to remove it.</div><div class="err"></div>
      <div class="btns"><button class="btn" type="button" data-no>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`,
    (w, close) => {
      const inp = $("input", w);
      setTimeout(() => { inp.focus(); inp.select(); }, 60);
      $("[data-no]", w).onclick = () => { close(); done(undefined); };
      $("form", w).onsubmit = (e) => {
        e.preventDefault();
        const v = inp.value.trim();
        const bad = v && check ? check(v) : "";
        if (bad) { $(".err", w).textContent = bad; return; }
        close(); done(v === "" ? null : v);
      };
    });
  });
}
const classRow = (attr, on) => `<div class="cls-row">${CLASSES.map((c) =>
  `<button type="button" class="cls-btn cls-${c.key} ${on === c.key ? "on" : ""}" ${attr}="${c.key}">${c.name}</button>`).join("")}</div>`;

/* Reboot: confirm + pick the class for the new run */
function rebootDialog(d) {
  const { modal, esc, $, $$ } = O();
  const next = d.reboots + 1, split = next >= SPLIT_FROM;
  return new Promise((done) => {
    let dev = d.device_class || null, net = d.network_class || d.device_class || null;
    modal(`<h3>Reboot to R${next}?</h3>
      <p>Closes run R${d.reboots}, resets your software and Keygen to the start and opens run R${next}. Your top targets from R${d.reboots} are saved to Last Reboot; your Crypto and Siphon trackers are not reset. This can't be undone.</p>
      <div class="flabel">${split ? "Device class" : "Class"} for R${next}</div>${classRow("data-dev", dev)}
      ${split ? `<div class="flabel" style="margin-top:10px">Network class</div>${classRow("data-net", net)}` : ""}
      <div class="err"></div>
      <div class="btns"><button class="btn" data-no>Cancel</button><button class="btn danger" data-yes>Reboot</button></div>`,
    (w, close) => {
      const paint = () => {
        $$("[data-dev]", w).forEach((b) => b.classList.toggle("on", b.dataset.dev === dev));
        $$("[data-net]", w).forEach((b) => b.classList.toggle("on", b.dataset.net === net));
      };
      $$("[data-dev]", w).forEach((b) => (b.onclick = () => { dev = b.dataset.dev; paint(); }));
      $$("[data-net]", w).forEach((b) => (b.onclick = () => { net = b.dataset.net; paint(); }));
      $("[data-no]", w).onclick = () => { close(); done(null); };
      $("[data-yes]", w).onclick = () => {
        if (!dev || (split && !net)) { $(".err", w).textContent = "Pick the class" + (split ? "es" : ""); return; }
        close(); done({ dev, net: split ? net : dev });
      };
    }, { sticky: true });
  });
}

/* Paste the software screen (also reads Keygen) */
function pasteDialog(d) {
  const { modal, $, esc } = O();
  const list = [...G().PROGRAMS, { key: "keygen", name: "Keygen" }];
  return new Promise((done) => {
    modal(`<h3>Paste software screen</h3>
      <p>Copy your software screen in the game and paste it here. Keygen is read too.</p>
      <textarea class="input mono" rows="6" placeholder="Antivirus&#10;Scans and removes viruses…&#10;LVL 34&#10;…"></textarea>
      <div data-prev style="margin-top:12px"></div>
      <div class="btns" style="margin-top:12px"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes disabled>Save</button></div>`,
    (w, close) => {
      const ta = $("textarea", w);
      let found = {};
      ta.addEventListener("input", () => {
        found = G().readSoftwarePaste(ta.value, { keygen: true });
        const n = Object.keys(found).length;
        $("[data-yes]", w).disabled = !n;
        $("[data-prev]", w).innerHTML = !ta.value.trim() ? "" : `
          <div class="tiny mono muted" style="margin-bottom:6px">FOUND ${n} OF ${list.length}</div>
          <div class="sw-grid">${list.map((p) => {
            const has = p.key in found, old = d ? d[p.key] : null;
            return `<div class="sw-tile ${has ? "" : "miss"}"><span>${esc(p.name)}</span>
              <b>${has ? found[p.key] : G().dash(old)}</b><em>${has ? (old != null && old !== found[p.key] ? `was ${old}` : "new") : "kept"}</em></div>`;
          }).join("")}</div>`;
      });
      setTimeout(() => ta.focus(), 60);
      $("[data-no]", w).onclick = () => { close(); done(null); };
      $("[data-yes]", w).onclick = () => { close(); done(found); };
    });
  });
}

/* My build as plain text lines ("Device: 7"), for pasting in chat. Never includes IP or wallet. */
const BOTNET_SLOTS = [2, 4, 8, 16, 28, 44, 64];
function buildText(d) {
  const v = (x) => (x == null ? "—" : x);
  // First line must not look like "word:" (e.g. "Class:"), or iPhone treats the whole
  // copy as a web link and pastes it %20-encoded. "Player level:" has a space, so it's safe.
  const lines = [`Player level: ${v(d?.player_level)}`];
  if (d?.device_class && (d.reboots ?? 0) >= SPLIT_FROM)
    lines.push(`Reboots: R${d.reboots}`, `Device class: ${clsName(d.device_class)}`, `Network class: ${clsName(d.network_class || d.device_class)}`);
  else if (d?.device_class) lines.push(`Class: ${clsName(d.device_class)}${d.network_class && d.network_class !== d.device_class ? ` (network ${clsName(d.network_class)})` : ""} · R${d.reboots ?? 0}`);
  else lines.push(`Reboots: R${d?.reboots ?? 0}`);
  lines.push(`Device: ${v(d?.device_level)}`);
  lines.push(`Network: ${v(d?.network_level)}`);
  const b = d?.botnet_level;
  lines.push(`Botnet: ${b == null ? "—" : `${BOTNET_TIERS[b - 1] || b} (${BOTNET_SLOTS[b - 1] ?? "?"})`}`);
  lines.push(`Keygen: ${v(d?.keygen)}`);
  for (const p of G().PROGRAMS) lines.push(`${p.name}: ${v(d?.[p.key])}`);
  for (const o of ONE_TIME) lines.push(`${o.name}: ${d?.[o.key] ? "Yes" : "No"}`);
  return lines.join("\n");
}

/* =========================================================
   MY DEVICE
   ========================================================= */
PAGES.device = async function pageDevice(main) {
  const { esc, $, $$, toast, errMsg, render } = O();
  const { IC, PROGRAMS, dash, isFullIp, tidyIp, copy } = G();
  let d;
  try { d = await loadDevice(); }
  catch (e) { main.innerHTML = missingDb(e) ? needUpdate : `<div class="card"><p>${esc(errMsg(e))}</p></div>`; return; }
  const r = d?.reboots ?? 0, split = r >= SPLIT_FROM;
  const foldOpen = (() => { try { return sessionStorage.getItem("olc-dev-fold") === "1"; } catch (e) { return false; } })();
  const hwOpen = (() => { try { return sessionStorage.getItem("olc-hw-fold") === "1"; } catch (e) { return false; } })();
  const hwVal = (h) => d?.[h.key] == null ? "—" : h.key === "botnet_level" ? (BOTNET_TIERS[d[h.key] - 1] || d[h.key]) : d[h.key];

  main.innerHTML = `
    <div class="card accent">
      <div class="row">
        <button class="grow ip-edit" data-ip><div class="tiny mono muted">MY IP · ONLY YOU SEE THIS</div>
          <div class="ip-big mono ${d?.ip ? "" : "muted"}">${d?.ip ? esc(d.ip) : "Tap to add"}</div></button>
        ${d?.ip ? `<button class="icon-btn" data-copy aria-label="Copy IP">${IC.copy}</button>` : ""}
      </div>
      <button class="ip-edit" data-cls style="display:block;width:100%;text-align:left;margin:8px 0 14px">${classPill(d)}
        <span class="tiny muted">· tap to change${split ? " (device & network)" : ""}</span></button>
      <button class="ip-edit" data-slots style="width:100%;text-align:left;margin:0 0 10px">
        <span class="tiny mono muted">SPAM SLOTS · </span><b class="mono">${d?.spam_slots ?? 64}</b>
        <span class="tiny muted">${d?.spam_slots ? "" : "(normal)"} · tap to change</span></button>
      <div class="stats">
        <button class="stat" data-lvl><div class="k">Player level</div><div class="v">${dash(d?.player_level)}</div>${lvlSub(d)}</button>
        <button class="stat" data-num="keygen"><div class="k">Keygen</div><div class="v">${dash(d?.keygen)}</div></button>
        <button class="stat" data-num="bypasser"><div class="k">Bypasser</div><div class="v">${dash(d?.bypasser)}${d?.device_class === "apex" ? ` <small class="plus">+${APEX_BYPASS}</small>` : ""}</div></button>
      </div>
    </div>

    <div class="card">
      <div class="card-h">My software<span class="r">tap to change</span></div>
      <button class="btn block" data-paste style="margin-bottom:12px">${IC.paste} Paste software screen</button>
      <div class="sw-grid big">${PROGRAMS.map((p) => `
        <button class="sw-tile ${d && d[p.key] != null ? "" : "miss"}" data-num="${p.key}"><span>${esc(p.name)}</span><b>${dash(d?.[p.key])}</b></button>`).join("")}</div>
    </div>

    <div class="card">
      <details class="fold" data-hwfold ${hwOpen ? "open" : ""}><summary>Device, network, botnet &amp; one-time</summary>
        <div class="stats" style="margin-top:12px">${HARDWARE.map((h) => `
          <button class="stat" data-hw="${h.key}"><div class="k">${h.name}</div><div class="v">${esc(String(hwVal(h)))}</div></button>`).join("")}</div>
        <div class="flabel" style="margin-top:14px">One-time purchases</div>
        <div class="sw-grid">${ONE_TIME.map((o) => `
          <button class="sw-tile ${d?.[o.key] ? "" : "miss"}" data-once="${o.key}"><span>${esc(o.name)}</span><b>${d?.[o.key] ? "Owned" : "No"}</b></button>`).join("")}</div>
        <div class="hint">Tap to change. Used by Import my device in the Calculator and Character Builder.</div>
      </details>
    </div>

    <div class="card">
      <details class="fold" data-rbfold ${foldOpen ? "open" : ""}><summary>Reboot, class &amp; wallet</summary>
        <div class="flabel" style="margin-top:12px">Reboots done</div>
        <div class="stepper"><button class="btn" data-step="-1" ${r <= 0 ? "disabled" : ""}>−</button><b class="mono">R${r}</b><button class="btn" data-step="1">+</button></div>
        <div class="hint">For reboots before you used the app. Changing this doesn't reset anything.</div>

        <div class="flabel" style="margin-top:14px">${split ? "Device class" : "Class"}</div>
        ${classRow("data-dev", d?.device_class)}
        ${split ? `<div class="flabel" style="margin-top:10px">Network class</div>${classRow("data-net", d?.network_class || d?.device_class)}
          <div class="hint">From R${SPLIT_FROM} on, device and network can be different.</div>` : ""}

        <div class="flabel" style="margin-top:14px">Wallet ID</div>
        <button class="who-row wallet-row" data-wallet><span class="v mono ${d?.wallet ? "" : "muted"}">${d?.wallet ? esc(d.wallet) : "Add wallet ID"}</span>${IC.chev}</button>

        <button class="btn danger block" data-reboot style="margin-top:14px" ${(d?.player_level ?? 0) >= 50 ? "" : "disabled"}>Reboot…</button>
        <div class="hint">${(d?.player_level ?? 0) >= 50 ? `Closes run R${r}, resets your software and starts R${r + 1}.` : "Reboot needs player level 50."}</div>
      </details>
    </div>

    <div class="card">
      <div class="card-h">My build as text</div>
      <pre class="mono small" data-buildtxt style="white-space:pre-wrap;margin:0 0 12px;user-select:text;-webkit-user-select:text">${esc(buildText(d))}</pre>
      <button class="btn primary block" data-copybuild>${IC.copy} Copy build</button>
      <div class="hint">For pasting in chat. Your IP and wallet are never included.</div>
    </div>`;

  const save = async (changes, msg = "Saved") => {
    try { await saveDevice(changes); toast(msg); render(); }
    catch (e) { toast(missingDb(e) ? "Needs the latest database update (ask the Admin)" : errMsg(e), true); }
  };
  $("[data-rbfold]", main).addEventListener("toggle", (e) => { try { sessionStorage.setItem("olc-dev-fold", e.target.open ? "1" : "0"); } catch (x) {} });
  $("[data-hwfold]", main).addEventListener("toggle", (e) => { try { sessionStorage.setItem("olc-hw-fold", e.target.open ? "1" : "0"); } catch (x) {} });
  $$("[data-hw]", main).forEach((b) => (b.onclick = async () => {
    const h = HARDWARE.find((x) => x.key === b.dataset.hw);
    if (h.key === "botnet_level") {
      const pick = await new Promise((done) => O().modal(`<h3>Botnet</h3>
        ${BOTNET_TIERS.map((t, i) => `<button class="sheet-btn ${d?.botnet_level === i + 1 ? "on" : ""}" data-t="${i + 1}">${t}</button>`).join("")}
        <button class="btn block" data-t="" style="margin-top:10px">Cancel</button>`,
        (w, close) => $$("[data-t]", w).forEach((x) => (x.onclick = () => { close(); done(x.dataset.t ? Number(x.dataset.t) : null); }))));
      if (pick) save({ botnet_level: pick }, `Botnet: ${BOTNET_TIERS[pick - 1]}`);
      return;
    }
    const v = await numberAsk(h.name, d?.[h.key], `Level 1 to ${h.max}`);
    if (v === undefined) return;
    if (v < 1 || v > h.max) return toast(`${h.name} is level 1 to ${h.max}`, true);
    save({ [h.key]: v }, `${h.name} saved`);
  }));
  $$("[data-once]", main).forEach((b) => (b.onclick = () => {
    const k = b.dataset.once, on = d?.[k] ? 0 : 1;
    save({ [k]: on }, `${appName(k)}: ${on ? "owned" : "not owned"}`);
  }));
  $("[data-copy]", main) && ($("[data-copy]", main).onclick = () => copy(d.ip));
  // class picker: from R6 on, device and network are picked separately
  $("[data-cls]", main).onclick = async () => {
    const pick = await new Promise((done) => {
      let dev = d?.device_class || null, net = d?.network_class || d?.device_class || null;
      O().modal(`<h3>${split ? "Device &amp; network class" : "Class"}</h3>
        ${split ? `<p class="small muted" style="margin-top:0">From R${SPLIT_FROM} on, your device and network can come from different reboot classes.</p>` : ""}
        <div class="flabel">${split ? "Device class" : "Class"}</div>${classRow("data-pdev", dev)}
        ${split ? `<div class="flabel" style="margin-top:10px">Network class</div>${classRow("data-pnet", net)}` : ""}
        <div class="err"></div>
        <div class="btns"><button class="btn" data-no>Cancel</button><button class="btn primary" data-yes>Save</button></div>`,
      (w, close) => {
        const paint = () => {
          $$("[data-pdev]", w).forEach((b) => b.classList.toggle("on", b.dataset.pdev === dev));
          $$("[data-pnet]", w).forEach((b) => b.classList.toggle("on", b.dataset.pnet === net));
        };
        $$("[data-pdev]", w).forEach((b) => (b.onclick = () => { dev = b.dataset.pdev; paint(); }));
        $$("[data-pnet]", w).forEach((b) => (b.onclick = () => { net = b.dataset.pnet; paint(); }));
        $("[data-no]", w).onclick = () => { close(); done(null); };
        $("[data-yes]", w).onclick = () => {
          if (!dev || (split && !net)) { $(".err", w).textContent = "Pick the class" + (split ? "es" : ""); return; }
          close(); done({ device_class: dev, network_class: split ? net : dev });
        };
      });
    });
    if (pick) save(pick, split ? `Device ${clsName(pick.device_class)} · Network ${clsName(pick.network_class)}` : `Class: ${clsName(pick.device_class)}`);
  };
  $("[data-copybuild]", main).onclick = async () => {
    const text = buildText(d);
    try { await navigator.clipboard.writeText(text); toast("Build copied"); return; } catch (e) {}
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("Build copied"); } catch (e) { toast("Couldn't copy", true); }
    ta.remove();
  };
  $("[data-ip]", main).onclick = async () => {
    const v = await textAsk("My IP", d?.ip, { placeholder: "123.45.67.89",
      check: (s) => (isFullIp(tidyIp(s)) ? "" : "Enter a full IP like 123.45.67.89") });
    if (v !== undefined) save({ ip: v ? tidyIp(v) : null }, v ? "IP saved · hidden from the crew" : "IP removed");
  };
  $("[data-wallet]", main).onclick = async () => {
    const v = await textAsk("My wallet ID", d?.wallet, { placeholder: "Paste your full wallet address",
      check: (s) => (/\s/.test(s.trim()) ? "Wallet ID can't contain spaces" : "") });
    if (v === undefined) return;
    // saved the way logs show it (first 6 ... last 4), so it matches your wallet in logs
    const w = G().shortWallet(v);
    save({ wallet: w || null }, w ? `Wallet saved as ${w} · hidden from the crew` : "Wallet removed");
  };
  $("[data-slots]", main).onclick = async () => {
    const v = await numberAsk("Spam slots", d?.spam_slots ?? 64, "How many spam slots you have. 64 is normal; crew upgrades can add more. Reboots don't change it.");
    if (v === undefined) return;
    if (v < 1 || v > 999) return toast("Spam slots must be 1 to 999", true);
    save({ spam_slots: v === 64 ? null : v }, `Spam slots: ${v}`);
  };
  $("[data-lvl]", main).onclick = async () => {
    const v = await levelAsk(d);
    if (v) save(v, `LVL ${v.player_level} saved`);
  };
  $$("[data-num]", main).forEach((b) => (b.onclick = async () => {
    const k = b.dataset.num;
    const v = await numberAsk(appName(k), d?.[k]);
    if (v !== undefined) save({ [k]: v }, `${appName(k)} saved`);
  }));
  $("[data-paste]", main).onclick = async () => {
    const found = await pasteDialog(d);
    if (found) save(found, `Saved ${Object.keys(found).length} levels`);
  };
  $$("[data-step]", main).forEach((b) => (b.onclick = () => {
    const n = Math.max(0, r + Number(b.dataset.step));
    save({ reboots: n, ...(n < SPLIT_FROM && d?.device_class ? { network_class: d.device_class } : {}) }, `Reboots set to R${n}`);
  }));
  $$("[data-dev]", main).forEach((b) => (b.onclick = () =>
    save({ device_class: b.dataset.dev, ...(split ? {} : { network_class: b.dataset.dev }) }, `Class: ${clsName(b.dataset.dev)}`)));
  $$("[data-net]", main).forEach((b) => (b.onclick = () => save({ network_class: b.dataset.net }, `Network: ${clsName(b.dataset.net)}`)));
  $("[data-reboot]", main).onclick = async () => {
    const pick = await rebootDialog(d);
    if (!pick) return;
    const { data, error } = await O().sb.rpc("device_reboot", { p_device_class: pick.dev, p_network_class: pick.net });
    if (error) return toast(errMsg(error), true);
    toast(`Rebooted · run R${data} started`);
    await loadDevice().catch(() => {});
    render();
  };
};

/* =========================================================
   LEVELING GUIDE — firewall level only, no chances or estimates
   ========================================================= */
async function loadTargets() {
  const { sb } = O();
  const cols = ["ip", "firewall", "scrambled", ...G().PROGRAMS.map((p) => p.key)].join(",");
  const out = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await sb.from("targets").select(cols).not("firewall", "is", null).eq("scrambled", false).eq("scanned_only", false)
      .is("invalid_flagged_at", null).order("ip").range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/* Builds the guide. Returns { cards, notFound, keygenWait, unknown }.
   [ready]: IPs checked off as already bypassed. One of those with the level needed is
   picked before any other IP at that level, whatever its firewall (it's ready to use). */
function buildGuide(d, targets, ready = new Set()) {
  const keygen = d.keygen, limit = bypassLimit(d);
  const plans = [], notFound = [], keygenWait = [], unknown = [];
  for (const p of G().PROGRAMS) {
    const mine = d[p.key];
    if (mine == null) { unknown.push(p); continue; }
    const goal = mine + 1;
    if (goal > keygen) { keygenWait.push(p); continue; }
    const cand = targets.filter((t) => t[p.key] != null && t[p.key] > mine && t[p.key] <= keygen);
    if (!cand.length) { notFound.push({ p, mine, goal }); continue; }
    // best = closest level up (exactly my next level if anyone has it), then an already
    // bypassed (checked off) IP, then lowest firewall
    const best = (list) => {
      if (!list.length) return null;
      const lvl = Math.min(...list.map((t) => t[p.key]));
      const atLvl = list.filter((t) => t[p.key] === lvl);
      const bypassed = atLvl.filter((t) => ready.has(t.ip));
      const pool = bypassed.length ? bypassed : atLvl;
      const fw = Math.min(...pool.map((t) => t.firewall));
      return { lvl, fw, ties: pool.filter((t) => t.firewall === fw), ready: bypassed.length > 0 };
    };
    const main = best(cand);
    // already bypassed: no need for a safer (lower firewall) one
    const safer = !main.ready && main.fw > limit ? best(cand.filter((t) => t.firewall <= limit)) : null;
    plans.push({ p, mine, goal, main, safer });
  }
  // ties at the same firewall: prefer the IP that is also the pick for the most other apps
  const score = new Map();
  for (const pl of plans) for (const t of pl.main.ties) score.set(t.ip, (score.get(t.ip) || 0) + 1);
  const choose = (opt) => opt && { ...opt, t: [...opt.ties].sort((a, b) => (score.get(b.ip) || 0) - (score.get(a.ip) || 0) || a.ip.localeCompare(b.ip))[0] };
  const skips = (goal, lvl) => Array.from({ length: Math.max(0, lvl - goal) }, (_, i) => goal + i);
  const byIp = new Map();
  for (const pl of plans) {
    const m = choose(pl.main), s = choose(pl.safer);
    const row = { p: pl.p, mine: pl.mine, lvl: m.lvl, fw: m.fw, skip: skips(pl.goal, m.lvl),
      safer: s && { ip: s.t.ip, fw: s.fw, lvl: s.lvl, skip: skips(pl.goal, s.lvl) } };
    if (!byIp.has(m.t.ip)) byIp.set(m.t.ip, { ip: m.t.ip, fw: m.fw, ready: ready.has(m.t.ip), rows: [] });
    byIp.get(m.t.ip).rows.push(row);
  }
  const cards = [...byIp.values()].sort((a, b) => b.rows.length - a.rows.length || a.fw - b.fw);
  return { cards, notFound, keygenWait, unknown, limit };
}

/* IPs the guide would pick for each app's next 3 levels (its main picks and safer picks), one entry per IP. */
function soonIps(d, targets, rounds = 3, ready = new Set()) {
  const out = new Map();
  let cur = { ...d };
  for (let i = 0; i < rounds; i++) {
    const g = buildGuide(cur, targets, ready);
    if (!g.cards.length) break;
    const next = { ...cur };
    for (const c of g.cards) {
      if (!out.has(c.ip)) out.set(c.ip, c.fw);
      for (const r of c.rows) {
        if (r.safer && !out.has(r.safer.ip)) out.set(r.safer.ip, r.safer.fw);
        next[r.p.key] = r.lvl;                      // assume the guide's pick was taken
      }
    }
    cur = next;
  }
  return [...out].map(([ip, fw]) => ({ ip, fw })).sort((a, b) => a.fw - b.fw || a.ip.localeCompare(b.ip));
}

/* IPs to player LVL 50: follows the guide's pick for every app round after round (the safer
   pick when the main one is over the Bypasser limit), adding up the XP of each level taken,
   until the account would reach LVL 50. Returns { list, need, gain, state }:
   state = "noLevel" (no LVL/XP in My Device), "done" (already 50+), "ok", or "short"
   (the guide runs out of IPs before 50, usually Keygen). */
function plvl50Ips(d, targets, ready = new Set()) {
  const U = window.OLC_UPG;
  if (d.player_level == null) return { list: [], state: "noLevel" };
  if (d.player_level >= 50) return { list: [], state: "done" };
  let need = -(d.player_xp || 0);
  for (let L = d.player_level; L < 50; L++) need += U.charTarget(L);
  const out = new Map();
  let cur = { ...d }, gain = 0;
  for (let round = 0; round < 300 && gain < need; round++) {
    const g = buildGuide(cur, targets, ready);
    if (!g.cards.length) break;
    const next = { ...cur };
    for (const c of g.cards) for (const r of c.rows) {
      const use = r.safer ? { ip: r.safer.ip, fw: r.safer.fw, lvl: r.safer.lvl } : { ip: c.ip, fw: c.fw, lvl: r.lvl };
      if (!out.has(use.ip)) out.set(use.ip, use.fw);
      gain += U.softXp(r.p.key, use.lvl) || 0;
      next[r.p.key] = use.lvl;                      // assume that pick was taken
      if (gain >= need) break;
    }
    cur = next;
  }
  const list = [...out].map(([ip, fw]) => ({ ip, fw }));
  return { list, need, gain, state: gain >= need ? "ok" : "short" };
}

/* "Already bypassed" check marks for the soon list, kept until the member resets them
   (their bypasses stay until they clear them in the game). Saved to the member's account
   (table guide_soon, with the soon list itself, so Companion's Type IP can use them) and
   on this phone as a backup for before the v1.27 database update. */
const soonKey = () => `olc-soon-done-${O().S.profile?.id || ""}`;
let soonDb = null;                                   // checked IPs from the database, or null (no table yet)
function localSoon() {
  try { return JSON.parse(localStorage.getItem(soonKey()) || "[]"); } catch (e) { return []; }
}
// The account's check marks once the database has them; this phone's before that.
function soonDone() { return new Set(soonDb !== null ? soonDb : localSoon()); }
async function loadSoonDb() {
  const { sb, S } = O();
  const { data, error } = await sb.from("guide_soon").select("checked").eq("user_id", S.profile.id).maybeSingle();
  if (error) { soonDb = null; return; }
  // first time: this phone's check marks move to the account
  soonDb = data ? (data.checked || []) : localSoon();
}
/* Saves the check marks (and, when given, the current soon list) everywhere it can. */
async function saveSoonDone(set, list) {
  let ok = false;
  try { localStorage.setItem(soonKey(), JSON.stringify([...set])); ok = true; } catch (e) {}
  if (soonDb !== null) {
    const row = { user_id: O().S.profile.id, checked: [...set], updated_at: new Date().toISOString() };
    if (list) row.ips = list.map((x) => ({ ip: x.ip, fw: x.fw }));
    const { error } = await O().sb.from("guide_soon").upsert(row, { onConflict: "user_id" });
    if (!error) { soonDb = [...set]; ok = true; }
  }
  return ok;
}

PAGES.leveling = async function pageLeveling(main) {
  const { esc, $$, toast, errMsg, render, modal, $ } = O();
  const { IC, copy } = G();
  let d;
  try { d = await loadDevice(); }
  catch (e) { main.innerHTML = missingDb(e) ? needUpdate : `<div class="card"><p>${esc(errMsg(e))}</p></div>`; return; }
  const missing = !d ? ["your software"] : [d.keygen == null && "Keygen", d.bypasser == null && "Bypasser"].filter(Boolean);
  if (missing.length) {
    main.innerHTML = `<div class="card"><div class="card-h">Set up My Device first</div>
      <p class="small muted" style="margin-top:0">The guide needs ${esc(missing.join(" and "))} from My Device.</p>
      <a class="btn primary block" href="#/device">Open My Device</a></div>`;
    return;
  }

  let targets = (await loadTargets()).filter((t) => t.ip !== d.ip && G().isFullIp(t.ip));
  targets = await G().dropCrew(targets, (t) => [t.ip]);
  await loadSoonDb().catch(() => { soonDb = null; });
  const done = soonDone();
  // checked IPs that went invalid or scrambled come off the checklist
  if (done.size) {
    try {
      const { data: gone } = await O().sb.from("targets").select("ip").in("ip", [...done])
        .or("scrambled.eq.true,invalid_flagged_at.not.is.null");
      (gone || []).forEach((r) => done.delete(r.ip));
    } catch (e) {}
  }
  const g = buildGuide(d, targets, done);
  const soonAll = soonIps(d, targets, 3, done);
  saveSoonDone(done, soonAll).catch(() => {});      // keeps Companion's copy of the list up to date
  const soon = soonAll.filter((x) => !done.has(x.ip));
  const hidden = soonAll.length - soon.length;
  const p50 = plvl50Ips(d, targets, done);
  const p50Open = (() => { try { return sessionStorage.getItem("olc-p50-fold") === "1"; } catch (e) { return false; } })();
  // Checked IPs you no longer need to keep bypassed in the game: every app of yours has
  // reached that IP's level (apps it has no level for are ignored). Lowest firewall first.
  const byIp = new Map(targets.map((t) => [t.ip, t]));
  const finished = [...done].map((ip) => byIp.get(ip))
    .filter((t) => t && G().PROGRAMS.every((p) => t[p.key] == null || (d[p.key] != null && d[p.key] >= t[p.key])))
    .sort((a, b) => a.firewall - b.firewall || a.ip.localeCompare(b.ip));
  const finOpen = (() => { try { return sessionStorage.getItem("olc-fin-fold") === "1"; } catch (e) { return false; } })();
  const pickBox = (ip) => `<input type="checkbox" data-pick="${esc(ip)}" style="display:none;width:22px;height:22px;flex:none;margin:0 10px 0 0">`;
  const multiTop = (kind, n) => `<button class="btn block ghost" data-multi="${kind}" style="margin-bottom:10px" ${n ? "" : "disabled"}>Select multiple</button>
      <div data-multibar="${kind}" style="display:none;gap:8px;margin-bottom:10px">
        <button class="btn primary grow" data-multifinish="${kind}" disabled>Finish</button>
        <button class="btn grow" data-multicancel="${kind}">Cancel</button></div>`;
  const skipNote = (s) => s.length ? `<div class="skip">skips ${s.length} level${s.length === 1 ? "" : "s"} (${s.join(", ")})</div>` : "";

  main.innerHTML = `
    <div class="tiny muted" style="margin:0 4px 12px">Goal: each app +1, up to Keygen ${d.keygen}. Your Bypasser limit is
      <b class="mono">FW ${g.limit}</b>${d.device_class === "apex" ? " (Apex +3)" : ""}. Lowest firewall first.</div>
    ${g.cards.map((c) => `
      <div class="card guide">
        <div class="row">
          <div class="fw-pill mono ${c.fw > g.limit ? "over" : ""}"><small>FW</small>${c.fw}</div>
          <div class="grow"><a class="mono ip-row" href="#/ip/${encodeURIComponent(c.ip)}">${esc(c.ip)}</a>
            <div class="tiny muted">${c.rows.length} app${c.rows.length === 1 ? "" : "s"}${c.ready ? ` · <span class="gain">✓ already bypassed</span>` : ""}</div></div>
          <button class="icon-btn" data-copy="${esc(c.ip)}" aria-label="Copy IP">${IC.copy}</button>
        </div>
        ${c.rows.map((r) => `
          <div class="g-row">
            <div class="grow"><b>${esc(r.p.name)}</b> <span class="mono">${r.mine} → <span class="to">${r.lvl}</span></span>${skipNote(r.skip)}</div>
            <button class="btn sm" data-done="${r.p.key}" aria-label="Done">${IC.check}</button>
          </div>
          ${r.safer ? `<div class="safer">
            <div class="grow"><div><span class="tiny mono muted">SAFER</span> <span class="mono">${esc(r.safer.ip)}</span>
              <span class="fw-mini mono">FW ${r.safer.fw}</span></div>
              <div>${esc(r.p.name)} <span class="mono">${r.mine} → <span class="to">${r.safer.lvl}</span></span></div>${skipNote(r.safer.skip)}</div>
            <button class="icon-btn" data-copy="${esc(r.safer.ip)}" aria-label="Copy IP">${IC.copy}</button>
          </div>` : ""}`).join("")}
      </div>`).join("")}
    ${!g.cards.length ? `<div class="card"><div class="empty">No saved IPs fit your next levels yet.</div></div>` : ""}
    ${g.notFound.length ? `<div class="card">
      <div class="card-h">Not found yet<span class="r">buy in store</span></div>
      <ul class="list">${g.notFound.map((n) => `<li><span class="grow">${esc(n.p.name)}</span><span class="mono muted">${n.mine} → ${n.goal}</span></li>`).join("")}</ul>
      <div class="hint">No saved IP has these levels (up to Keygen ${d.keygen}).</div></div>` : ""}
    ${g.keygenWait.length ? `<div class="card"><div class="card-h">Waiting on Keygen</div>
      <p class="small muted" style="margin:0">${esc(g.keygenWait.map((p) => p.name).join(", "))} ${g.keygenWait.length === 1 ? "is" : "are"} at your Keygen (${d.keygen}). Level Keygen first.</p></div>` : ""}
    ${g.unknown.length ? `<div class="card"><div class="card-h">Levels missing</div>
      <p class="small muted" style="margin:0">Add ${esc(g.unknown.map((p) => p.name).join(", "))} in <a href="#/device">My Device</a> to include ${g.unknown.length === 1 ? "it" : "them"}.</p></div>` : ""}
    <div class="card">
      <div class="card-h">IPs needing to be bypassed soon<span class="r">${soon.length} IP${soon.length === 1 ? "" : "s"}</span></div>
      ${multiTop("soon", soon.length)}
      <button class="btn block ghost" data-soonreset style="margin-bottom:10px" ${done.size ? "" : "disabled"}>Reset check marks${done.size ? ` (${done.size})` : ""}</button>
      ${soon.length ? `<button class="btn block" data-copyall style="margin-bottom:10px">${IC.copy} Copy all ${soon.length}</button>
        <div data-multilist="soon">${soon.map((x) => `<div class="row soon-row">
          ${pickBox(x.ip)}<div class="fw-pill mono ${x.fw > g.limit ? "over" : ""}"><small>FW</small>${x.fw}</div>
          <a class="grow mono ip-row" href="#/ip/${encodeURIComponent(x.ip)}">${esc(x.ip)}</a>
          <button class="icon-btn" data-copy="${esc(x.ip)}" aria-label="Copy IP">${IC.copy}</button>
          <button class="btn sm" data-soondone="${esc(x.ip)}" aria-label="Already bypassed">${IC.check}</button></div>`).join("")}</div>`
        : `<div class="empty">${hidden ? "All of them are checked off as bypassed." : "Nothing to plan yet."}</div>`}
      <div class="hint">Every IP the guide would pick for the next 3 levels of each app (up to Keygen ${d.keygen}), lowest firewall first. Bypass them ahead of time, then tap ✓ so they stop showing here.${hidden ? ` ${hidden} checked off.` : ""} Check marks stay until you reset them.</div>
    </div>
    <div class="card">
      <details class="fold" data-p50fold ${p50Open ? "open" : ""}><summary>IPs to Plvl 50 (${p50.list.length})</summary>
        <div style="margin-top:10px">
        ${p50.list.length ? `<button class="btn block" data-copyp50 style="margin-bottom:10px">${IC.copy} Copy all ${p50.list.length}</button>
          ${p50.list.map((x, i) => `<div class="row soon-row">
          <span class="tiny mono muted" style="width:26px;flex:none">${i + 1}.</span>
          <div class="fw-pill mono ${x.fw > g.limit ? "over" : ""}"><small>FW</small>${x.fw}</div>
          <a class="grow mono ip-row" href="#/ip/${encodeURIComponent(x.ip)}">${esc(x.ip)}</a>
          ${done.has(x.ip) ? `<span class="gain tiny" style="margin-right:6px">✓</span>` : ""}
          <button class="icon-btn" data-copy="${esc(x.ip)}" aria-label="Copy IP">${IC.copy}</button></div>`).join("")}`
          : `<div class="empty">${p50.state === "done" ? "You've reached LVL 50." : p50.state === "noLevel" ? `Add your player LVL and XP in <a href="#/device">My Device</a> to see this list.` : "No saved IPs fit your next levels yet."}</div>`}
        <div class="hint">${p50.state === "short"
          ? `Every IP the guide would pick, in order, up to Keygen ${d.keygen}. That's about ${Number(Math.round(p50.gain)).toLocaleString("en-US")} of the ${Number(p50.need).toLocaleString("en-US")} XP you need for LVL 50, so you'll need a higher Keygen to finish.`
          : p50.state === "ok" ? `Every IP the guide would pick, in order, until you'd reach LVL 50 (${Number(p50.need).toLocaleString("en-US")} XP to go). Uses the safer pick whenever the main one is over your Bypasser limit. ✓ = checked off as bypassed.`
          : "Empties once you reach LVL 50."}</div>
        </div>
      </details>
    </div>
    <div class="card">
      <details class="fold" data-finfold ${finOpen ? "open" : ""}><summary>Can be removed from your kept bypasses (${finished.length})</summary>
        <div style="margin-top:10px">
        ${multiTop("fin", finished.length)}
        ${finished.length ? `<div data-multilist="fin">${finished.map((t) => `<div class="row soon-row">
          ${pickBox(t.ip)}<div class="fw-pill mono"><small>FW</small>${t.firewall}</div>
          <a class="grow mono ip-row" href="#/ip/${encodeURIComponent(t.ip)}">${esc(t.ip)}</a>
          <button class="icon-btn" data-copy="${esc(t.ip)}" aria-label="Copy IP">${IC.copy}</button>
          <button class="btn sm" data-finuncheck="${esc(t.ip)}">Uncheck</button></div>`).join("")}</div>`
          : `<div class="empty">Nothing yet. An IP shows up here once all your apps have passed its levels.</div>`}
        <div class="hint">These are checked IPs where every one of your apps is already at or above that IP's levels, so you don't need to keep them bypassed in the game anymore. Remove the bypass in the game, then tap Uncheck to take it off this list.</div>
        </div>
      </details>
    </div>`;

  $$("[data-copy]", main).forEach((b) => (b.onclick = () => copy(b.dataset.copy)));
  const all = $("[data-copyall]", main);
  if (all) all.onclick = async () => {
    const text = soon.map((x) => x.ip).join("\n");
    try { await navigator.clipboard.writeText(text); toast(`Copied ${soon.length} IP${soon.length === 1 ? "" : "s"}`); }
    catch (e) { copy(text); }
  };
  // Select multiple: pick several IPs, then Finish applies the same action to all of them
  // (soon list: check off as bypassed; removable list: uncheck).
  const wireMulti = (kind, apply, doneMsg) => {
    const list = $(`[data-multilist="${kind}"]`, main), startBtn = $(`[data-multi="${kind}"]`, main);
    const bar = $(`[data-multibar="${kind}"]`, main);
    if (!list || !startBtn || !bar) return;
    const fin = $(`[data-multifinish="${kind}"]`, bar), cancel = $(`[data-multicancel="${kind}"]`, bar);
    let on = false;
    const boxes = () => $$("[data-pick]", list);
    const count = () => boxes().filter((b) => b.checked).length;
    const paint = () => {
      const n = count();
      fin.disabled = !n; fin.textContent = n ? `Finish (${n})` : "Finish";
      $$(".soon-row", list).forEach((r) => r.style.background = r.querySelector("[data-pick]")?.checked ? "color-mix(in srgb, var(--accent, #4aa3ff) 14%, transparent)" : "");
    };
    const setMode = (v) => {
      on = v;
      startBtn.style.display = v ? "none" : "";
      bar.style.display = v ? "flex" : "none";
      boxes().forEach((b) => { b.style.display = v ? "" : "none"; b.checked = false; });
      $$("[data-soondone],[data-finuncheck]", list).forEach((b) => (b.style.display = v ? "none" : ""));
      paint();
    };
    startBtn.onclick = () => setMode(true);
    cancel.onclick = () => setMode(false);
    list.addEventListener("click", (e) => {
      if (!on) return;
      if (e.target.closest("[data-copy]")) return;          // copy still works while picking
      const row = e.target.closest(".soon-row"); if (!row) return;
      const cb = row.querySelector("[data-pick]");
      if (e.target !== cb) { e.preventDefault(); cb.checked = !cb.checked; }
      paint();
    });
    fin.onclick = async () => {
      const ips = boxes().filter((b) => b.checked).map((b) => b.dataset.pick);
      if (!ips.length) return;
      fin.disabled = true;
      if (!(await apply(ips))) { fin.disabled = false; return toast("Couldn't save that", true); }
      toast(doneMsg(ips.length)); render();
    };
  };
  wireMulti("soon", async (ips) => { const set = soonDone(); ips.forEach((ip) => set.add(ip)); return saveSoonDone(set); },
    (n) => `${n} IP${n === 1 ? "" : "s"} checked off`);
  wireMulti("fin", async (ips) => { const set = soonDone(); ips.forEach((ip) => set.delete(ip)); return saveSoonDone(set); },
    (n) => `${n} IP${n === 1 ? "" : "s"} unchecked`);
  const p50Fold = $("[data-p50fold]", main);
  if (p50Fold) p50Fold.addEventListener("toggle", (e) => { try { sessionStorage.setItem("olc-p50-fold", e.target.open ? "1" : "0"); } catch (x) {} });
  const p50All = $("[data-copyp50]", main);
  if (p50All) p50All.onclick = async () => {
    const text = p50.list.map((x) => x.ip).join("\n");
    try { await navigator.clipboard.writeText(text); toast(`Copied ${p50.list.length} IP${p50.list.length === 1 ? "" : "s"}`); }
    catch (e) { copy(text); }
  };
  const finFold = $("[data-finfold]", main);
  if (finFold) finFold.addEventListener("toggle", (e) => { try { sessionStorage.setItem("olc-fin-fold", e.target.open ? "1" : "0"); } catch (x) {} });
  $$("[data-finuncheck]", main).forEach((b) => (b.onclick = async () => {
    const set = soonDone(); set.delete(b.dataset.finuncheck);
    if (!(await saveSoonDone(set))) return toast("Couldn't uncheck it", true);
    toast(`${b.dataset.finuncheck} unchecked`); render();
  }));
  $$("[data-soondone]", main).forEach((b) => (b.onclick = async () => {
    const set = soonDone(); set.add(b.dataset.soondone);
    if (!(await saveSoonDone(set))) return toast("Couldn't save the check mark", true);
    toast(`${b.dataset.soondone} checked off`); render();
  }));
  const reset = $("[data-soonreset]", main);
  if (reset) reset.onclick = async () => {
    if (!(await O().confirmBox({ title: "Reset check marks?", body: `All ${done.size} checked IP${done.size === 1 ? "" : "s"} come back to the soon list. Use this after you clear your bypasses in the game.`, ok: "Reset" }))) return;
    await saveSoonDone(new Set()); toast("Check marks reset"); render();
  };
  const rows = new Map(g.cards.flatMap((c) => c.rows.map((r) => [r.p.key, r])));
  const ipFor = new Map(g.cards.flatMap((c) => c.rows.map((r) => [r.p.key, c.ip])));
  $$("[data-done]", main).forEach((b) => (b.onclick = async () => {
    const r = rows.get(b.dataset.done);
    let lvl = r.lvl;
    if (r.safer && r.safer.lvl !== r.lvl) {
      lvl = await new Promise((done) => modal(`<h3>${esc(r.p.name)}: which level did you take?</h3>
        <button class="sheet-btn" data-l="${r.lvl}">Level ${r.lvl} <span class="muted small">· FW ${r.fw}</span></button>
        <button class="sheet-btn" data-l="${r.safer.lvl}">Level ${r.safer.lvl} <span class="muted small">· safer, FW ${r.safer.fw}</span></button>
        <button class="btn block" data-l="" style="margin-top:10px">Cancel</button>`,
        (w, close) => $$("[data-l]", w).forEach((x) => (x.onclick = () => { close(); done(x.dataset.l ? Number(x.dataset.l) : null); }))));
      if (lvl == null) return;
    }
    // the IP used is bypassed now, so it leaves the soon list
    const used = r.safer && lvl === r.safer.lvl && lvl !== r.lvl ? r.safer.ip : ipFor.get(r.p.key);
    try {
      await saveDevice({ [r.p.key]: lvl });
      if (used) { const set = soonDone(); set.add(used); await saveSoonDone(set); }
      toast(`${r.p.name} → ${lvl}`); render();
    }
    catch (e) { toast(errMsg(e), true); }
  }));
};

/* =========================================================
   LEVEL HISTORY — one run per reboot
   ========================================================= */
PAGES.history = async function pageHistory(main, arg) {
  const { sb, S, esc, $, $$, toast, errMsg, render, fmtDate, confirmBox, go } = O();
  const uid = S.profile.id;
  const [rR, lR, dR] = await Promise.all([
    sb.from("device_runs").select("*").eq("user_id", uid).order("run", { ascending: false }),
    sb.from("device_levels").select("*").eq("user_id", uid).order("at", { ascending: true }).limit(10000),
    sb.from("member_devices").select("reboots").eq("user_id", uid).maybeSingle()
  ]);
  const err = rR.error || lR.error || dR.error;
  if (err) { main.innerHTML = missingDb(err) ? needUpdate : `<div class="card"><p>${esc(errMsg(err))}</p></div>`; return; }
  const runs = rR.data || [], levels = lR.data || [], cur = dR.data?.reboots;
  if (!runs.length) {
    main.innerHTML = `<div class="card"><div class="card-h">No history yet</div>
      <p class="small muted" style="margin-top:0">Save your device in My Device. Every level-up after that is recorded here, per reboot run.</p>
      <a class="btn primary block" href="#/device">Open My Device</a></div>`;
    return;
  }
  const now = new Date();
  const stat = (run) => {
    const end = run.ended_at ? new Date(run.ended_at) : now;
    const to50 = run.hit50_at ? days(run.started_at, run.hit50_at) : null;
    return { total: days(run.started_at, end), to50, perLvl: to50 != null ? to50 / 49 : null };
  };
  const sel = runs.find((x) => String(x.run) === String(arg)) || runs.find((x) => x.run === cur) || runs[0];
  const lv = levels.filter((x) => x.run === sel.run);
  const st = stat(sel);
  const pl = lv.filter((x) => x.app === "player_level");
  const gaps = pl.map((x, i) => ({ from: i ? pl[i - 1].level : null, to: x.level, d: days(i ? pl[i - 1].at : sel.started_at, x.at), first: !i }))
    .filter((x) => !x.first);                     // only gaps between recorded level-ups
  const maxGap = Math.max(0.1, ...gaps.map((x) => x.d));
  const pill = (r) => r.device_class ? `<span class="cls-pill sm cls-${esc(r.device_class)}">${esc(clsName(r.device_class))}</span>` : `<span class="muted">—</span>`;
  const dayKey = (t) => new Date(t).toDateString();
  const tm = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const when = (t) => `${fmtDate(t)}<span class="tiny muted" style="display:block;font-weight:400">${esc(tm(t))}</span>`;
  const dur = (d) => d < 2 ? `${Math.round(d * 24)} hours` : `${Math.round(d)} days`;
  const newest = [...lv].reverse();
  let shown = 40;

  main.innerHTML = `
    ${runs.length > 1 ? `<div class="card">
      <div class="card-h">Compare runs</div>
      <table class="cmp">
        <tr><th>Run</th><th>Class</th><th class="n">To 50</th><th class="n">Total</th><th class="n">Days/lvl</th></tr>
        ${runs.map((r) => { const s = stat(r); return `<tr class="${r.run === cur ? "cur" : ""}" data-run="${r.run}">
          <td>R${r.run}</td><td>${pill(r)}</td><td class="n">${s.to50 != null ? fmtDays(s.to50) : "—"}</td>
          <td class="n">${fmtDays(s.total)}${r.ended_at ? "" : "…"}</td><td class="n">${s.perLvl != null ? (Math.round(s.perLvl * 10) / 10) : "—"}</td></tr>`; }).join("")}
      </table>
      <div class="hint">Days/lvl = days per player level up to 50. Tap a run to open it.</div>
    </div>
    <div class="chips run-chips">${runs.map((r) => `<button class="chip ${r.run === sel.run ? "on" : ""}" data-run="${r.run}">R${r.run}${r.run === cur ? " · now" : ""}</button>`).join("")}</div>` : ""}

    <div class="card accent">
      <div class="row"><div class="card-h grow" style="margin:0">Run R${sel.run}</div>${pill(sel)}
        ${sel.network_class && sel.network_class !== sel.device_class ? `<span class="cls-pill sm cls-${esc(sel.network_class)}">net ${esc(clsName(sel.network_class))}</span>` : ""}</div>
      <div class="run-meta">
        <div>Started<b>${when(sel.started_at)}</b></div>
        <div>Reached 50<b class="${sel.hit50_at ? "" : "muted"}">${sel.hit50_at ? when(sel.hit50_at) : "not yet"}</b></div>
        <div>Rebooted<b class="${sel.ended_at ? "" : "muted"}">${sel.ended_at ? when(sel.ended_at) : "not yet"}</b></div>
        <div>Total<b>${dur(Math.max(0, st.total))}</b></div>
      </div>
      ${gaps.length ? `<div class="tiny mono muted" style="margin-bottom:6px">DAYS PER PLAYER LEVEL</div>
        <div class="dpl">${gaps.slice(-12).map((x) => `<span>${x.from != null ? `${x.from}→${x.to}` : `→${x.to}`}</span><i style="width:${Math.max(3, (x.d / maxGap) * 100)}%"></i><span>${fmtDays(x.d)}</span>`).join("")}</div>
        ${gaps.length > 12 ? `<div class="hint">Last 12 player levels.</div>` : ""}`
        : `<div class="tiny muted">Player level-ups in this run will show here.</div>`}
    </div>

    <div class="card">
      <div class="card-h">Level-ups<span class="r">newest first</span></div>
      <ul class="tl" data-tl></ul>
      <button class="btn block ghost" data-more style="margin-top:10px" hidden>Show older</button>
      <div class="hint">Tap an entry to remove it if it was a mistake.</div>
    </div>`;

  const today = new Date().toDateString();
  const drawTl = () => {
    let last = "", h = "";
    for (const x of newest.slice(0, shown)) {
      const k = dayKey(x.at);
      if (k !== last) { last = k; h += `<li class="day">${k === today ? "Today · " : ""}${esc(fmtDate(x.at))}</li>`; }
      const p = x.app === "player_level";
      h += `<li class="tap" data-del="${x.id}"><span class="${p ? "pl" : ""}">${esc(appName(x.app))}</span><span class="lv ${p ? "pl" : ""}"><span class="tiny muted" style="margin-right:8px">${esc(tm(x.at))}</span>→ ${x.level}</span></li>`;
    }
    $("[data-tl]", main).innerHTML = h || `<li class="empty">No level-ups recorded in this run yet.</li>`;
    $("[data-more]", main).hidden = newest.length <= shown;
    $$("[data-del]", main).forEach((li) => (li.onclick = async () => {
      const x = levels.find((y) => String(y.id) === li.dataset.del);
      if (!(await confirmBox({ title: `Remove ${appName(x.app)} → ${x.level}?`, body: "Only removes it from your history. Your device isn't changed.", ok: "Remove", danger: true }))) return;
      const { error } = await sb.from("device_levels").delete().eq("id", x.id);
      if (error) return toast(errMsg(error), true);
      toast("Removed"); render();
    }));
  };
  drawTl();
  $("[data-more]", main).onclick = () => { shown += 60; drawTl(); };
  $$("[data-run]", main).forEach((b) => (b.onclick = () => go("history/" + b.dataset.run)));
};
})();
