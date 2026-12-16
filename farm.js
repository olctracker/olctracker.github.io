/* =========================================================
   OLC Database — Farming
   Build filters (app / player level / rep + > < = …), search 25 IPs at a
   time, copy one, play it in the game, check it off. A checked IP sits on
   your Completed list for 24 hours (the game's rep reset), then drops off
   and can come up in searches again. Filters and the auto-check switch are
   saved to your account.
   ========================================================= */
(() => {
"use strict";
const O = () => window.OLC;
const G = () => window.OLC_GAME;
const PAGES = (window.OLC_PAGES = window.OLC_PAGES || {});

const DAY = 24 * 3600 * 1000;
const FIELDS = () => [
  ...G().PROGRAMS.map((p) => ({ key: p.key, name: p.name })),
  { key: "player_level", name: "Player level" },
  { key: "reputation", name: "Reputation" },
];
const OPS = [
  { v: "<", t: "less than" }, { v: "<=", t: "at most" }, { v: "=", t: "equal to" },
  { v: ">=", t: "at least" }, { v: ">", t: "greater than" }, { v: "!=", t: "not equal to" },
];
const SHORT = { "<": "<", "<=": "≤", "=": "=", ">=": "≥", ">": ">", "!=": "≠" };

const fold = (k) => { try { return sessionStorage.getItem("olc-farm-" + k) === "1"; } catch (e) { return false; } };
const setFold = (k, v) => { try { sessionStorage.setItem("olc-farm-" + k, v ? "1" : "0"); } catch (e) {} };

function ago(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m ago`;
}
function left(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

PAGES.farm = async function pageFarm(main) {
  const { sb, S, esc, $, $$, toast, btnBusy, errMsg } = O();
  const IC = G().IC;
  const me = S.profile.id;

  const { data: st, error } = await sb.from("farm_settings").select("filters, auto_check").eq("user_id", me).maybeSingle();
  if (error) {
    main.innerHTML = `<div class="card warn"><div class="card-h">Farming</div><p class="small" style="margin:0">${esc(errMsg(error))}</p></div>`;
    return;
  }
  let filters = Array.isArray(st?.filters) && st.filters.length ? st.filters : [{ field: "firewall", op: "=", value: "" }];
  let auto = !!st?.auto_check;
  // Anything checked over 24 hours ago is done with: clear it out.
  sb.from("farm_done").delete().eq("user_id", me).lt("done_at", new Date(Date.now() - DAY).toISOString()).then(() => {});

  let results = null;       // last search (null = not searched this visit)
  let done = null;          // completed list (null = not loaded yet)

  const saveSettings = (() => {
    let t = null;
    return () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        const { error: e } = await sb.from("farm_settings").upsert({ user_id: me, filters, auto_check: auto, updated_at: new Date().toISOString() });
        if (e) toast("Couldn't save your farming settings: " + errMsg(e), true);
      }, 500);
    };
  })();

  const fieldName = (k) => FIELDS().find((f) => f.key === k)?.name || k;
  const usable = () => filters.filter((f) => f.field && f.op && String(f.value).trim() !== "" && !isNaN(Number(f.value)));

  const filterRow = (f, i) => `<div class="row" style="gap:6px;margin-bottom:8px" data-f="${i}">
      <select class="input" data-ff style="flex:2;min-width:0;padding-left:10px;padding-right:4px">${FIELDS().map((x) => `<option value="${x.key}" ${x.key === f.field ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>
      <select class="input mono" data-fo aria-label="Compare" style="flex:.6;min-width:0;padding-left:12px;padding-right:2px;font-size:18px">${OPS.map((o) => `<option value="${o.v}" ${o.v === f.op ? "selected" : ""} title="${o.t}">${SHORT[o.v]}</option>`).join("")}</select>
      <input class="input mono" data-fv inputmode="numeric" placeholder="#" value="${esc(String(f.value ?? ""))}" style="flex:.8;min-width:0;text-align:center">
      <button class="icon-btn" data-fx aria-label="Remove filter" ${filters.length < 2 ? "disabled" : ""}>✕</button>
    </div>`;

  const shownVals = (t) => {
    const keys = [...new Set(usable().map((f) => f.field))].filter((k) => k !== "firewall");
    const bits = [];
    if (t.player_level != null && !keys.includes("player_level")) bits.push(`Lv ${t.player_level}`);
    keys.forEach((k) => t[k] != null && bits.push(`${k === "reputation" ? "Rep" : fieldName(k)} ${k === "reputation" ? Number(t[k]).toLocaleString("en-US") : t[k]}`));
    if (t.account_name) bits.push(esc(t.account_name));
    return bits.join(" · ");
  };

  const resultRow = (t) => `<div class="row soon-row" data-res="${esc(t.ip)}">
      <div class="fw-pill mono"><small>FW</small>${t.firewall ?? "—"}</div>
      <div class="grow" style="min-width:0"><a class="mono" href="#/ip/${encodeURIComponent(t.ip)}">${esc(t.ip)}</a>
        <div class="tiny muted">${shownVals(t)}</div></div>
      <button class="icon-btn" data-rcopy="${esc(t.ip)}" aria-label="Copy IP">${IC.copy}</button>
      <button class="btn sm" data-rdone="${esc(t.ip)}" aria-label="Complete">${IC.check}</button>
    </div>`;

  const doneRow = (d) => {
    const age = Date.now() - new Date(d.done_at).getTime();
    return `<div class="row soon-row">
      <div class="grow" style="min-width:0"><a class="mono" href="#/ip/${encodeURIComponent(d.ip)}">${esc(d.ip)}</a>
        <div class="tiny muted">${ago(age)} · back in search in ${left(DAY - age)}</div></div>
      <button class="icon-btn" data-dcopy="${esc(d.ip)}" aria-label="Copy IP">${IC.copy}</button>
      <button class="btn sm ghost" data-dundo="${esc(d.ip)}" aria-label="Take off the completed list">↺</button>
    </div>`;
  };

  function paint() {
    const resOpen = fold("res"), doneOpen = fold("done");
    main.innerHTML = `
    <div class="card">
      <div class="card-h">Farming</div>
      <p class="small muted" style="margin-top:0">Pick what to look for, search, then copy an IP and play it in the game. Your filters are saved to your account.</p>
      <div data-filters>${filters.map(filterRow).join("")}</div>
      <div class="row" style="gap:8px">
        <button class="btn ghost grow" data-addf>${IC.plus || "+"} Add more</button>
        <button class="btn primary grow" data-search>Search</button>
      </div>
      <button type="button" class="pool-toggle ${auto ? "on" : ""}" data-auto aria-pressed="${auto}" style="margin-top:12px"><span class="box">${IC.check}</span>
        <span class="grow"><b>Automatically check copied IPs</b><span class="tiny muted">Tapping copy on an IP also checks it as complete</span></span></button>
    </div>

    <div class="card">
      <details class="fold" data-resfold ${resOpen ? "open" : ""}><summary>Search results${results ? ` (${results.length})` : ""}</summary>
        <div style="margin-top:10px" data-results>${
          !results ? `<div class="empty">Tap Search to find 25 IPs.</div>`
          : results.length ? results.map(resultRow).join("") + `<button class="btn ghost block" data-more style="margin-top:10px">Search again</button>`
          : `<div class="empty">No IPs match${usable().length ? " these filters" : ""} right now (IPs you completed in the last 24 hours are left out).</div>`}</div>
      </details>
    </div>

    <div class="card">
      <details class="fold" data-donefold ${doneOpen ? "open" : ""}><summary>Completed${done ? ` (${done.length})` : ""}</summary>
        <div style="margin-top:10px" data-done>${
          !done ? `<div class="empty">Loading…</div>`
          : done.length ? done.map(doneRow).join("") : `<div class="empty">Nothing completed in the last 24 hours.</div>`}</div>
      </details>
    </div>

    <div class="hint" style="margin:0 4px 16px">An IP on the Completed list is reset 24 hours after it was checked as complete: it drops off the list and can show up in searches again (the game resets rep gain every 24 hours).</div>`;
    wire();
  }

  async function search() {
    const f = usable();
    const btn = $("[data-search]", main);
    if (btn) btnBusy(btn, true, "Searching…");
    const { data, error: e } = await sb.rpc("farm_search", { p_filters: f.map((x) => ({ field: x.field, op: x.op, value: Number(x.value) })), p_limit: 25 });
    if (btn) btnBusy(btn, false);
    if (e) return toast(errMsg(e), true);
    results = data || [];
    setFold("res", true);
    paint();
  }

  async function loadDone() {
    const { data, error: e } = await sb.from("farm_done").select("ip, done_at").eq("user_id", me)
      .gt("done_at", new Date(Date.now() - DAY).toISOString()).order("done_at", { ascending: false });
    if (e) { toast(errMsg(e), true); done = []; } else done = data || [];
    paint();
  }

  async function complete(ip) {
    const { error: e } = await sb.from("farm_done").upsert({ user_id: me, ip, done_at: new Date().toISOString() });
    if (e) return toast(errMsg(e), true);
    if (results) results = results.filter((t) => t.ip !== ip);
    if (done) done = [{ ip, done_at: new Date().toISOString() }, ...done.filter((d) => d.ip !== ip)];
    paint();
  }

  function wire() {
    $$("[data-f]", main).forEach((row) => {
      const i = Number(row.dataset.f);
      $("[data-ff]", row).onchange = (e) => { filters[i].field = e.target.value; saveSettings(); };
      $("[data-fo]", row).onchange = (e) => { filters[i].op = e.target.value; saveSettings(); };
      $("[data-fv]", row).oninput = (e) => { filters[i].value = e.target.value.replace(/[^\d]/g, ""); e.target.value = filters[i].value; saveSettings(); };
      $("[data-fx]", row).onclick = () => { if (filters.length < 2) return; filters.splice(i, 1); saveSettings(); paint(); };
    });
    $("[data-addf]", main).onclick = () => { filters.push({ field: "player_level", op: "<", value: "" }); saveSettings(); paint(); };
    $("[data-search]", main).onclick = search;
    $("[data-more]", main) && ($("[data-more]", main).onclick = search);
    $("[data-auto]", main).onclick = () => { auto = !auto; saveSettings(); paint(); };

    $("[data-resfold]", main).addEventListener("toggle", (e) => {
      setFold("res", e.target.open);
      if (e.target.open && !results && usable().length) search();
    });
    $("[data-donefold]", main).addEventListener("toggle", (e) => {
      setFold("done", e.target.open);
      if (e.target.open && !done) loadDone();
    });

    $$("[data-rcopy]", main).forEach((b) => (b.onclick = async () => {
      await G().copy(b.dataset.rcopy);
      if (auto) complete(b.dataset.rcopy);
    }));
    $$("[data-rdone]", main).forEach((b) => (b.onclick = () => complete(b.dataset.rdone)));
    $$("[data-dcopy]", main).forEach((b) => (b.onclick = () => G().copy(b.dataset.dcopy)));
    $$("[data-dundo]", main).forEach((b) => (b.onclick = async () => {
      const ip = b.dataset.dundo;
      const { error: e } = await sb.from("farm_done").delete().eq("user_id", me).eq("ip", ip);
      if (e) return toast(errMsg(e), true);
      done = done.filter((d) => d.ip !== ip);
      toast(`${ip} can come up in searches again`);
      paint();
    }));
  }

  paint();
  // Only load what's open, so a closed list costs nothing.
  if (fold("done")) loadDone();
  if (fold("res") && usable().length) search();
};
})();
