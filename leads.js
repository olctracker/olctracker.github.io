/* =========================================================
   OLC Database — stage 6 + 7: Log Leads and Server Top 25
   Log Leads: IPs found in victim logs the crew pasted, minus every
   target already in your own Crypto tracker. No amounts.
   Server Top 25 (Admin only): best crypto targets and siphon
   entries across all members.
   ========================================================= */
(() => {
"use strict";
const O = () => window.OLC;
const G = () => window.OLC_GAME;
const PAGES = (window.OLC_PAGES = window.OLC_PAGES || {});

const fmt = (n) => (n === null || n === undefined ? "—" : Math.round(Number(n)).toLocaleString("en-US"));
const ago = (d) => {
  if (!d) return "—";
  const s = Math.max(0, (Date.now() - new Date(d)) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};
const missingFn = (e) => e && (e.code === "PGRST202" || /could not find the function/i.test(e.message || ""));
const needUpdate = () => `
  <div class="card warn">
    <div class="card-h">Database update needed</div>
    <p class="small" style="margin:0">This page needs the latest database update. The Admin runs it once in Supabase (SQL Editor).</p>
  </div>`;

/* =========================================================
   LEADS
   ========================================================= */
PAGES.leads = async function pageLeads(main) {
  const { sb, esc, $, $$, errMsg } = O();
  const { data, error } = await sb.rpc("list_leads");
  if (error) { main.innerHTML = missingFn(error) ? needUpdate() : `<div class="card"><div class="card-h">Error</div><p>${esc(errMsg(error))}</p></div>`; return; }
  const all = data || [];
  const info = await leadTargetInfo(all.map((l) => l.ip));
  const skipped = await leadSkipCount();
  let q = "", shown = 100;
  try { q = sessionStorage.getItem("olc-leads-q") || ""; } catch (e) {}

  main.innerHTML = `
    <div class="tiles">
      <div class="tile big"><div class="k">Log leads for you</div><div class="v gain">${fmt(all.length)}</div>
        <div class="s">From victim logs the crew pasted. IPs in your Crypto tracker are left out.</div></div>
    </div>
    <div class="searchbar">${G().IC.search}<input class="input" type="search" placeholder="Filter by IP or wallet ID" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(q)}"></div>
    <div class="card"><div data-out></div></div>`;

  const out = $("[data-out]", main), inp = $("input", main);
  const draw = () => {
    const t = q.trim().toLowerCase();
    const list = t ? all.filter((l) => l.ip.includes(t) || (l.wallet || "").toLowerCase().includes(t)) : all;
    out.innerHTML = list.length ? `
      <div class="card-h">${t ? `${list.length} match${list.length === 1 ? "" : "es"}` : "Newest first"}<span class="r">seen · last</span></div>
      <ul class="list">${list.slice(0, shown).map((l) => `
        <li><div class="grow" style="min-width:0"><div style="display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px">${G().ipText(l.ip)}${leadTags(info, l.ip)}</div>
            ${l.wallet ?`<div class="tiny muted mono">${esc(l.wallet)}</div>` : ""}
            <div class="tiny muted">seen ${fmt(l.times_seen)}× · last ${ago(l.last_seen)}</div></div>
          <button class="chip" data-skip="${esc(l.ip)}" aria-label="Skip this IP on my list">Skip</button>
          <button class="icon-btn" data-copy="${esc(l.ip)}" aria-label="Copy IP">${G().IC.copy}</button>
          <a class="icon-btn" href="#/ip/${encodeURIComponent(l.ip)}" aria-label="Open IP">${G().IC.chev}</a></li>`).join("")}</ul>
      ${list.length > shown ? `<button class="btn block" data-more style="margin-top:10px">Show more (${fmt(list.length - shown)} left)</button>` : ""}`
      : `<div class="empty">${t ? "No leads match that." : "No leads yet. Paste a victim log in Victim Logs to add some."}</div>`;
    $$("[data-copy]", out).forEach((b) => (b.onclick = () => G().copy(b.dataset.copy)));
    const more = $("[data-more]", out);
    if (more) more.onclick = () => { shown += 100; draw(); };
    leadSkipBind(out, main, () => PAGES.leads(main));
  };
  if (skipped > 0) {
    main.insertAdjacentHTML("beforeend", `<button class="btn block" data-restore style="margin-top:10px">Restore ${fmt(skipped)} skipped</button>`);
  }
  inp.addEventListener("input", () => {
    q = inp.value; shown = 100;
    try { sessionStorage.setItem("olc-leads-q", q); } catch (e) {}
    draw();
  });
  draw();
};

/* =========================================================
   SERVER TOP 25 (Admin only)
   ========================================================= */
// Siphon "age" (e.g. 3d) is measured from when the list was pasted.
function ageHours(age) {
  const m = /^(\d+)([smhdw])$/i.exec(age || "");
  return m ? Number(m[1]) * ({ s: 1 / 3600, m: 1 / 60, h: 1, d: 24, w: 168 }[m[2].toLowerCase()]) : null;
}
function periodStart(period) {
  const t = window.OLC_LOG_TEST && window.OLC_LOG_TEST.periodStart;
  return t ? t(period) : -Infinity;
}

PAGES.top = async function pageTop(main) {
  const { sb, S, esc, $, $$, errMsg, modal, isAdmin } = O();
  if (!isAdmin()) { main.innerHTML = `<div class="card"><div class="empty">Admin only.</div></div>`; return; }
  const st = (() => { try { return JSON.parse(sessionStorage.getItem("olc-top") || "{}"); } catch (e) { return {}; } })();
  let tab = st.tab || "crypto", period = st.period || "day", sort = st.sort || "total", ssort = st.ssort === "pct" ? "avg" : (st.ssort || "amount");
  // FW filter: typed min / max, or Hackable (FW up to my Bypasser, +3 on Apex); FW order low→high or high→low
  const num = (v) => (v === "" || v == null || !isFinite(Number(v)) ? null : Math.max(0, Math.round(Number(v))));
  let fmin = num(st.fmin), fmax = num(st.fmax), hack = !!st.hack, fdir = st.fdir === "desc" ? "desc" : "asc";
  const keep = () => { try { sessionStorage.setItem("olc-top", JSON.stringify({ tab, period, sort, ssort, fmin, fmax, hack, fdir })); } catch (e) {} };
  const dev = await G().myDevice();
  const hackLimit = dev && dev.bypasser != null ? Number(dev.bypasser) + (dev.device_class === "apex" ? 3 : 0) : null;
  const range = () => {
    const hi = hack && hackLimit != null ? (fmax != null ? Math.min(fmax, hackLimit) : hackLimit) : fmax;
    return { lo: fmin, hi, on: fmin != null || hi != null };
  };
  const inRange = (ip) => {
    const r = range(); if (!r.on) return true;
    const t = sw.get(ip), fw = t && t.firewall != null ? Number(t.firewall) : null;
    if (fw == null) return false;                       // no FW saved: left out while filtering
    return (r.lo == null || fw >= r.lo) && (r.hi == null || fw <= r.hi);
  };
  const fwBar = (byFw) => {
    const r = range();
    return `<div class="fwbar">
      <div class="row" style="gap:6px;align-items:center">
        <span class="tiny mono muted">FW</span>
        <input class="input mono fwnum" data-fmin inputmode="numeric" placeholder="min" value="${fmin ?? ""}">
        <span class="muted">–</span>
        <input class="input mono fwnum" data-fmax inputmode="numeric" placeholder="max" value="${fmax ?? ""}">
        <button class="chip ${hack ? "on" : ""}" data-hack ${hackLimit == null ? "disabled" : ""}>Hackable${hackLimit != null ? ` ≤${hackLimit}` : ""}</button>
        ${r.on ? `<button class="chip" data-fclear>Clear</button>` : ""}
      </div>
      ${hackLimit == null ? `<div class="tiny muted" style="margin-top:4px">Add your Bypasser on My Info to use Hackable.</div>` : ""}
      ${byFw ? `<div class="chips" style="margin-top:6px">
        <button class="chip ${fdir === "asc" ? "on" : ""}" data-fdir="asc">Lowest FW first</button>
        <button class="chip ${fdir === "desc" ? "on" : ""}" data-fdir="desc">Highest FW first</button></div>` : ""}
      ${r.on ? `<div class="tiny muted" style="margin-top:4px">Top 25 with FW ${r.lo != null && r.hi != null ? `${r.lo}–${r.hi}` : r.lo != null ? `${r.lo}+` : `up to ${r.hi}`}. IPs with no FW saved are left out.</div>` : ""}
    </div>`;
  };
  const bindFw = () => {
    const a = $("[data-fmin]", main), b = $("[data-fmax]", main);
    if (a) a.onchange = () => { fmin = num(a.value); keep(); draw(); };
    if (b) b.onchange = () => { fmax = num(b.value); keep(); draw(); };
    [a, b].forEach((x) => x && x.addEventListener("keydown", (e) => { if (e.key === "Enter") x.blur(); }));
    const h = $("[data-hack]", main); if (h) h.onclick = () => { hack = !hack; keep(); draw(); };
    const c = $("[data-fclear]", main); if (c) c.onclick = () => { fmin = fmax = null; hack = false; keep(); draw(); };
    $$("[data-fdir]", main).forEach((x) => (x.onclick = () => { fdir = x.dataset.fdir; keep(); draw(); }));
  };
  const fwCmp = (a, b) => {   // FW order; no FW saved always last
    const x = fwOf(a), y = fwOf(b);
    if (x === y) return 0;
    if (x === Infinity) return 1; if (y === Infinity) return -1;
    return fdir === "desc" ? y - x : x - y;
  };
  const cache = {};
  let siphon = null;

  // FW and Password Encryptor saved on each IP (read from saved IPs, kept for this visit)
  const sw = new Map();
  async function loadSw(ips) {
    const need = [...new Set(ips.filter((ip) => G().isFullIp(ip) && !sw.has(ip)))];
    for (let i = 0; i < need.length; i += 150) {
      const c = need.slice(i, i + 150);
      const { data } = await sb.from("targets").select("ip,firewall,password_encryptor,scrambled").in("ip", c);
      c.forEach((ip) => sw.set(ip, null));
      (data || []).forEach((t) => sw.set(t.ip, t));
    }
  }
  const swLine = (ip) => {
    if (!G().isFullIp(ip)) return "";
    const t = sw.get(ip);
    return `<div class="tiny mono fwpe"><span>FW <b>${t?.firewall ?? "—"}</b></span><span>PE <b>${t?.password_encryptor ?? "—"}</b></span></div>`;
  };

  const head = () => `
    <div class="seg">
      <button data-tab="crypto" class="${tab === "crypto" ? "on" : ""}">Crypto</button>
      <button data-tab="siphon" class="${tab === "siphon" ? "on" : ""}">Siphon</button>
    </div>
    <div class="seg" style="grid-template-columns:repeat(3,1fr)">
      ${[["day", "Today"], ["week", "This week"], ["all", "All time"]].map(([k, l]) => `<button data-p="${k}" class="${period === k ? "on" : ""}">${l}</button>`).join("")}
    </div>`;
  const pname = () => ({ day: "today", week: "this week", all: "all time" }[period]);
  const bind = () => {
    $$("[data-tab]", main).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; keep(); draw(); }));
    $$("[data-p]", main).forEach((b) => (b.onclick = () => { period = b.dataset.p; keep(); draw(); }));
  };
  const fail = (e) => { main.innerHTML = head() + (missingFn(e) ? needUpdate() : `<div class="card"><div class="card-h">Error</div><p>${esc(errMsg(e))}</p></div>`); bind(); };

  const scrambled = (ip) => !!(sw.get(ip) && sw.get(ip).scrambled);   // scrambled IPs never show here
  const fwOf = (ip) => { const t = sw.get(ip); return t && t.firewall != null ? Number(t.firewall) : Infinity; };

  let wideMissing = false;
  async function drawCrypto() {
    // With an FW filter, look at the top 500 so there are still 25 left after filtering (v1.35 SQL)
    // Always look past 25 so scrambled IPs can be dropped and the list still has 25
    const keyNow = () => period + "|" + (sort === "fw" ? "total" : sort) + (wideMissing ? "" : range().on ? "|wide500" : "|wide100");
    const key = keyNow();
    if (!cache[key]) {
      main.innerHTML = head() + `<div class="loading">Loading</div>`; bind();
      const p = { p_period: period, p_sort: sort === "fw" ? "total" : sort };
      const wide = key.includes("|wide");
      let { data, error } = wide ? await sb.rpc("server_top_crypto_n", { ...p, p_limit: key.endsWith("500") ? 500 : 100 }) : await sb.rpc("server_top_crypto", p);
      if (error && wide && missingFn(error)) { wideMissing = true; return drawCrypto(); }
      if (error) return fail(error);
      cache[key] = data || [];
    }
    if (tab !== "crypto" || key !== keyNow()) return;
    let rows = cache[key];
    await loadSw(rows.filter((r) => r.kind === "ip").map((r) => r.target));
    if (tab !== "crypto" || key !== keyNow()) return;
    rows = rows.filter((r) => !(r.kind === "ip" && scrambled(r.target)));
    if (range().on) rows = rows.filter((r) => r.kind === "ip" && inRange(r.target));
    // By FW: lowest (or highest) firewall first; no FW saved goes last
    if (sort === "fw") rows = [...rows].sort((a, b) => fwCmp(a.target, b.target) || Number(b.total || 0) - Number(a.total || 0));
    rows = rows.slice(0, 25);
    const sum = rows.reduce((s, r) => s + Number(r.total || 0), 0);
    const name = (r) => r.kind === "ip" ? G().ipText(r.target) : `<span class="mono">${esc(r.target)}</span> <span class="badge">no IP</span>`;
    const who = (r) => {
      const e = r.earners || [];
      const top = e.slice(0, 2).map((x) => `${esc(x.user)} ${fmt(x.total)}`).join(" · ");
      return top + (e.length > 2 ? ` · +${e.length - 2} more` : "");
    };
    main.innerHTML = head() + `
      <div class="tiles">
        <div class="tile big"><div class="k">Top 25 total ${pname()}</div><div class="v gain">${fmt(sum)}</div>
          <div class="s">All members · game days reset 00:00 UTC, weeks start Monday</div></div>
      </div>
      <div class="card">
        <div class="card-h">Top targets<span class="r">${pname()}</span></div>
        <div class="chips" style="margin-bottom:6px">
          <button class="chip ${sort === "total" ? "on" : ""}" data-s="total">By total</button>
          <button class="chip ${sort === "avg" ? "on" : ""}" data-s="avg">By average</button>
          <button class="chip ${sort === "fw" ? "on" : ""}" data-s="fw">By FW</button>
        </div>
        ${fwBar(sort === "fw")}
        ${range().on && wideMissing ? `<div class="hint">Only the top 25 are checked. Run the v1.35 SQL file to search past them.</div>` : ""}
        ${rows.length ? `<ol class="rank">${rows.map((r, i) => `
          <li data-r="${i}" class="tap"><span class="rk mono">${i + 1}</span>
            <div class="grow">${name(r)}${r.kind === "ip" ? swLine(r.target) : ""}
              <div class="tiny muted">${fmt(r.visit_count)} visit${Number(r.visit_count) === 1 ? "" : "s"} · avg ${fmt(r.avg_per_visit)}</div>
              <div class="tiny muted">by ${who(r)}</div></div>
            <button class="icon-btn" data-copy="${esc(r.target)}" aria-label="Copy ${r.kind === "ip" ? "IP" : "wallet ID"}">${G().IC.copy}</button>
            <b class="mono ${sort === "avg" ? "" : "gain"}">${fmt(sort === "avg" ? r.avg_per_visit : r.total)}</b></li>`).join("")}</ol>`
          : `<div class="empty">${range().on ? "No targets in this FW range" : "No crypto logged by anyone"} ${pname()}.</div>`}
      </div>`;
    bind();
    bindFw();
    $$("[data-s]", main).forEach((b) => (b.onclick = () => { sort = b.dataset.s; keep(); draw(); }));
    $$("[data-copy]", main).forEach((x) => (x.onclick = (ev) => { ev.stopPropagation(); G().copy(x.dataset.copy); }));
    $$("[data-r]", main).forEach((li) => (li.onclick = (ev) => {
      if (ev.target.closest("a,[data-copy]")) return;
      const r = rows[Number(li.dataset.r)];
      modal(`<h3 class="mono">${esc(r.target)}</h3>
        <p class="small">${fmt(r.total)} total · ${fmt(r.visit_count)} visits · avg ${fmt(r.avg_per_visit)} · last ${ago(r.last_at)}</p>
        <div class="tiny mono muted" style="margin-bottom:4px">WHO EARNED IT ${pname().toUpperCase()}</div>
        <ul class="list">${(r.earners || []).map((x) => `<li><span class="grow">${esc(x.user)}</span>
          <span class="small muted">${fmt(x.visits)}×</span><b class="mono gain">${fmt(x.total)}</b></li>`).join("")}</ul>
        ${r.kind === "ip" ? `<button class="sheet-btn" data-a="open" style="margin-top:10px">Open IP</button>` : ""}
        <button class="sheet-btn" data-a="copy">Copy ${r.kind === "ip" ? "IP" : "wallet ID"}</button>
        <button class="btn block" data-a="x" style="margin-top:10px">Close</button>`,
      (w, close) => {
        $("[data-a=x]", w).onclick = close;
        $("[data-a=copy]", w).onclick = () => { close(); G().copy(r.target); };
        $("[data-a=open]", w) && ($("[data-a=open]", w).onclick = () => { close(); O().go("ip/" + encodeURIComponent(r.target)); });
      });
    }));
  }

  async function drawSiphon() {
    if (!siphon) {
      main.innerHTML = head() + `<div class="loading">Loading</div>`; bind();
      const { data, error } = await sb.rpc("server_siphon");
      if (error) return fail(error);
      siphon = (data || []).map((x) => {
        const h = ageHours(x.age);
        // Average a day: total siphoned ÷ days since it was placed (at least 1 day, so a brand-new entry isn't inflated)
        const avg = h === null || x.siphoned == null ? null : Number(x.siphoned) / Math.max(h / 24, 1);
        return { ...x, avg, placed: h === null ? null : new Date(x.updated_at).getTime() - h * 3600e3 };
      });
    }
    if (tab !== "siphon") return;
    const from = periodStart(period);
    let rows = siphon.filter((x) => period === "all" || (x.placed !== null && x.placed >= from))
      .sort((a, b) => ssort === "avg" ? (b.avg ?? -1) - (a.avg ?? -1) || (Number(b.siphoned) || 0) - (Number(a.siphoned) || 0)
        : (Number(b.siphoned) || 0) - (Number(a.siphoned) || 0));
    // With an FW filter, filter first and then take the top 25
    rows = rows.slice(0, range().on ? 600 : 100);
    await loadSw(rows.map((x) => x.ip));
    if (tab !== "siphon") return;
    rows = rows.filter((x) => !scrambled(x.ip));
    if (range().on) rows = rows.filter((x) => inRange(x.ip));
    rows = rows.slice(0, 25);
    // By FW: lowest (or highest) firewall first; no FW saved goes last
    if (ssort === "fw") rows.sort((a, b) => fwCmp(a.ip, b.ip) || (Number(b.siphoned) || 0) - (Number(a.siphoned) || 0));
    const sum = rows.reduce((s, x) => s + (Number(x.siphoned) || 0), 0);
    main.innerHTML = head() + `
      <div class="tiles">
        <div class="tile big"><div class="k">Top 25 siphoned ${pname()}</div><div class="v gain">${fmt(sum)}</div>
          <div class="s">All members' siphon lists${period === "all" ? "" : " · by each entry's age"}</div></div>
      </div>
      <div class="card">
        <div class="card-h">Top siphon entries<span class="r">${pname()}</span></div>
        <div class="chips" style="margin-bottom:6px">
          <button class="chip ${ssort === "amount" ? "on" : ""}" data-ss="amount">By amount</button>
          <button class="chip ${ssort === "avg" ? "on" : ""}" data-ss="avg">Avg / day</button>
          <button class="chip ${ssort === "fw" ? "on" : ""}" data-ss="fw">By FW</button>
        </div>
        ${fwBar(ssort === "fw")}
        ${rows.length ? `<ol class="rank">${rows.map((x, i) => `
          <li><span class="rk mono">${i + 1}</span>
            <div class="grow">${G().ipText(x.ip)}${swLine(x.ip)}
              <div class="tiny muted">LV ${x.level ?? "—"} · ${x.pct != null ? Number(x.pct) + "%" : "—"} · ${esc(x.age ? x.age + " ago" : "—")}${ssort === "avg" ? ` · ${fmt(x.siphoned)} total` : ""}</div>
              <div class="tiny muted">by ${esc(x.username)}</div></div>
            <button class="icon-btn" data-copy="${esc(x.ip)}" aria-label="Copy IP">${G().IC.copy}</button>
            <b class="mono gain">${ssort === "avg" ? (x.avg != null ? fmt(Math.round(x.avg)) + "/day" : "—") : fmt(x.siphoned)}</b></li>`).join("")}</ol>`
          : `<div class="empty">${range().on ? "No siphon entries in this FW range" : "No siphon entries"} ${pname()}.</div>`}
      </div>`;
    bind();
    bindFw();
    $$("[data-ss]", main).forEach((b) => (b.onclick = () => { ssort = b.dataset.ss; keep(); draw(); }));
    $$("[data-copy]", main).forEach((b) => (b.onclick = () => G().copy(b.dataset.copy)));
  }

  const draw = () => (tab === "siphon" ? drawSiphon() : drawCrypto());
  await draw();
};

})();
