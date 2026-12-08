/* =========================================================
   OLC Database — Deleted Items (Admin only)
   Search copies of deleted targets and profiles, see who
   deleted them and when, and permanently remove old copies.
   Reads and purges go through admin-only database functions.
   ========================================================= */
(() => {
"use strict";
const O = () => window.OLC;
const PAGES = (window.OLC_PAGES = window.OLC_PAGES || {});

const PURGE_OPTIONS = [
  { label: "Over 1 week", value: "7 days" },
  { label: "Over 1 month", value: "30 days" },
  { label: "Over 2 months", value: "60 days" },
  { label: "Over 6 months", value: "180 days" },
  { label: "Over 1 year", value: "365 days" },
];

const LABEL = { targets: "Target", profiles: "Profile" };

// Deleted within the last … (used by search and restore). "" means any time.
const SINCE_OPTIONS = [
  { label: "Any time", value: "" },
  { label: "Last 1 day", value: "1 day" },
  { label: "Last week", value: "7 days" },
  { label: "Last month", value: "30 days" },
  { label: "Last 2 months", value: "60 days" },
  { label: "Last 6 months", value: "180 days" },
  { label: "Last year", value: "365 days" },
];

function rowName(r) {
  const d = r.data || {};
  return r.table_name === "profiles" ? (d.username || "(no name)") : (d.account_name || "(no name)");
}

function detailRows(r) {
  const d = r.data || {};
  const pick = r.table_name === "profiles"
    ? ["username", "role", "approved", "created_at"]
    : ["ip", "account_name", "crew_name", "player_level", "firewall", "bypasser", "password_encryptor", "status", "scrambled"];
  return pick.filter((k) => d[k] !== undefined && d[k] !== null && d[k] !== "")
    .map((k) => `<div class="small"><span class="muted">${k.replace(/_/g, " ")}</span> ${O().esc(String(d[k]))}</div>`)
    .join("");
}

PAGES.deleted = async function pageDeleted(main) {
  const { $, $$, esc, sb, toast, confirmBox, fmtDateTime, isAdmin } = O();
  if (!isAdmin()) { main.innerHTML = `<div class="empty">Admins only.</div>`; return; }

  let q = "", table = "", since = "";
  main.innerHTML = `
    <div class="card">
      <div class="card-h">Deleted items</div>
      <p class="small muted" style="margin-top:0">Saved copies of targets and profiles that were deleted, with who deleted them and when. Only admins can see this.</p>
      <form data-search style="display:flex;flex-direction:column;gap:8px">
        <input class="input" name="q" placeholder="Search name, IP, crew or who deleted it" value="">
        <div style="display:flex;gap:8px">
          <select class="input" name="t" style="flex:1">
            <option value="">Targets and profiles</option>
            <option value="targets">Targets only</option>
            <option value="profiles">Profiles only</option>
          </select>
          <select class="input" name="s" style="flex:1">
            ${SINCE_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join("")}
          </select>
        </div>
        <button class="btn primary" type="submit">Search</button>
      </form>
    </div>
    <div data-results></div>
    <div class="card" style="margin-top:12px">
      <div class="card-h">Remove permanently</div>
      <p class="small muted" style="margin-top:0">Deletes the saved copies of items removed before the chosen time. The items stay deleted. This can't be undone.</p>
      <div style="display:flex;gap:8px">
        <select class="input" data-purge-age style="flex:1">
          ${PURGE_OPTIONS.map((o) => `<option value="${o.value}" ${o.value === "60 days" ? "selected" : ""}>${o.label}</option>`).join("")}
        </select>
        <button class="btn danger" data-purge>Remove permanently</button>
      </div>
    </div>`;

  const results = $("[data-results]", main);

  const load = async () => {
    results.innerHTML = `<div class="empty">Searching…</div>`;
    const { data, error } = await sb.rpc("admin_deleted_search", {
      p_q: q, p_table: table || null, p_limit: 200, p_since: since || null,
    });
    if (error) { results.innerHTML = `<div class="card"><p>${esc(error.message || "Could not search deleted items.")}</p></div>`; return; }
    const rows = data || [];
    results.innerHTML = rows.length
      ? `<div class="card" style="margin-top:12px">
          <div class="card-h">${rows.length} saved ${rows.length === 1 ? "copy" : "copies"}${rows.length === 200 ? " (showing the newest 200)" : ""}</div>
          <button class="btn primary block" data-restore-all style="margin-bottom:10px">Restore all matching this search</button>
          <ul class="list">${rows.map((r) => `
            <li style="flex-direction:column;align-items:stretch;gap:4px">
              <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <span><b>${esc(rowName(r))}</b> <span class="muted small">${esc(LABEL[r.table_name] || r.table_name)}</span></span>
                <span class="small muted">${esc(fmtDateTime(r.deleted_at))}</span>
              </div>
              <div class="small">Deleted by ${esc(r.deleted_by_name || "unknown")}</div>
              <details><summary class="small muted">Details</summary>${detailRows(r)}</details>
              <button class="btn" data-restore="${r.id}" style="align-self:flex-start">Restore</button>
            </li>`).join("")}</ul></div>`
      : `<div class="empty">No deleted items match that.</div>`;

    $$("[data-restore]", results).forEach((b) => (b.onclick = async () => {
      b.disabled = true;
      const { data: n, error: err } = await sb.rpc("admin_restore_deleted", { p_ids: [Number(b.dataset.restore)] });
      if (err || !n) { b.disabled = false; toast(err?.message || "Couldn't restore it. A matching entry may already exist.", true); return; }
      toast("Restored");
      load();
    }));

    const all = $("[data-restore-all]", results);
    if (all) all.onclick = async () => {
      const ok = await confirmBox({
        title: "Restore all?",
        body: `Put back every deleted item that matches this search${since ? ` and was deleted ${SINCE_OPTIONS.find((o) => o.value === since).label.replace("Last ", "in the last ")}` : ""}. Items that already exist again are skipped.`,
        ok: "Restore all",
      });
      if (!ok) return;
      all.disabled = true;
      const { data: n, error: err } = await sb.rpc("admin_restore_deleted", {
        p_ids: null, p_q: q, p_table: table || null, p_since: since || null,
      });
      if (err) { all.disabled = false; toast(err.message || "Could not restore them", true); return; }
      toast(`Restored ${n ?? 0} ${Number(n) === 1 ? "item" : "items"}`);
      load();
    };
  };

  $("[data-search]", main).onsubmit = (e) => {
    e.preventDefault();
    q = e.target.q.value.trim();
    table = e.target.t.value;
    since = e.target.s.value;
    load();
  };

  $("[data-purge]", main).onclick = async () => {
    const sel = $("[data-purge-age]", main);
    const opt = PURGE_OPTIONS.find((o) => o.value === sel.value);
    const ok = await confirmBox({
      title: "Remove permanently?",
      body: `Delete saved copies of items removed ${opt.label.replace("Over ", "more than ")} ago. This can't be undone.`,
      ok: "Remove permanently", danger: true,
    });
    if (!ok) return;
    const { data, error } = await sb.rpc("admin_purge_deleted", { p_older_than: sel.value });
    if (error) { toast(error.message || "Could not remove them", true); return; }
    toast(`Removed ${data ?? 0} saved ${Number(data) === 1 ? "copy" : "copies"}`);
    load();
  };

  load();
};
})();
