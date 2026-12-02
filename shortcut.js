/* =========================================================
   OLC Database — iPhone Shortcut (Snapshot)
   Every member gets a personal key. The Snapshot shortcut takes a
   screenshot of a target's Main, Apps or Wallet screen, reads the
   text on it and sends it to the database with that key.
   The Admin can turn it off per member (⋯ next to their name).
   ========================================================= */
(() => {
"use strict";
const O = () => window.OLC;
const PAGES = (window.OLC_PAGES = window.OLC_PAGES || {});
const URL = "https://unypqibobllpxsbmzcin.supabase.co/functions/v1/snapshot";

PAGES.shortcut = async (main) => {
  const { sb, esc, $, toast, confirmBox, errMsg, render } = O();
  const { data: key, error } = await sb.rpc("my_snapshot_key");
  if (error) {
    main.innerHTML = /function|schema/i.test(errMsg(error))
      ? `<div class="card warn"><div class="card-h">Database update needed</div><p class="small" style="margin:0">This page needs the latest database update.</p></div>`
      : `<div class="card"><div class="card-h">Error</div><p>${esc(errMsg(error))}</p></div>`;
    return;
  }
  if (!key) {
    main.innerHTML = `<div class="card"><div class="card-h">iPhone Shortcut</div>
      <p class="small" style="margin:0">The Snapshot shortcut is turned off for your account. Ask the Admin if you'd like it on.</p></div>`;
    return;
  }

  const copyBtn = (id, label) => `<button class="btn sm" data-copy="${id}">Copy</button>`;
  const code = (id, text) => `<div class="row" style="gap:8px;margin:6px 0">
      <code class="mono grow" id="${id}" style="word-break:break-all;font-size:13px">${esc(text)}</code>${copyBtn(id)}</div>`;

  main.innerHTML = `
    <div class="card">
      <div class="card-h">Your key</div>
      <div class="row" style="gap:10px">
        <div class="mono grow" id="snapKey" style="font-size:26px;font-weight:700;letter-spacing:2px">${esc(key)}</div>
        <button class="btn primary" data-copy="snapKey">Copy</button>
      </div>
      <p class="small muted" style="margin:8px 0 0">Your own key. Everything you capture is saved under your name, so don't share it.</p>
      <button class="btn sm ghost" id="newKey" style="margin-top:8px">Get a new key</button>
    </div>

    <div class="card">
      <div class="card-h">What it does</div>
      <p class="small" style="margin:0">Tap a floating button while you're on a target's screen in Hack Ex 2. Snapshot reads the screen and saves it to the database. A notification tells you what was saved.</p>
    </div>

    <div class="card">
      <div class="card-h">Step 1 · Build the shortcut</div>
      <ol class="small" style="margin:0;padding-left:20px;line-height:1.8">
        <li>Open the <b>Shortcuts</b> app, tap <b>+</b>, and name it <b>Snapshot</b>.</li>
        <li>Tap the search bar at the bottom, search <b>Take Screenshot</b> and tap it.</li>
        <li>Search <b>Extract Text from Image</b> and tap it. It should say <i>Extract Text from Screenshot</i>.</li>
        <li>Search <b>Get Contents of URL</b> and tap it. Tap <b>URL</b> and paste:
          ${code("snapUrl", URL)}</li>
        <li>In that action, tap the arrow (<b>⌄</b>) to show more:
          <ul style="padding-left:18px;margin:2px 0">
            <li>Method: <b>POST</b></li>
            <li>Request Body: <b>JSON</b></li>
            <li>Tap <b>Add new field</b> → <b>Text</b>. Key: <b>key</b>. Value: your key
              ${code("snapKey2", key)}</li>
            <li>Tap <b>Add new field</b> → <b>Text</b>. Key: <b>text</b>. For the value, tap the box, then pick <b>Extracted Text</b> from the bar above the keyboard.</li>
          </ul></li>
        <li>Search <b>If</b> and tap it. Set it to: If <b>Contents of URL</b> <b>contains</b> <b>✅</b> (type the ✅ from the emoji keyboard). If <b>contains</b> isn't offered, tap <b>Contents of URL</b> in the If and change <b>Type</b> to <b>Text</b>.</li>
        <li>Search <b>Show Notification</b> and tap it. Drag it so it sits <b>between Otherwise and End If</b>. Delete its text, then pick <b>Contents of URL</b> from the bar above the keyboard.</li>
        <li>Optional: search <b>Vibrate Device</b> and drag it <b>between If and Otherwise</b>, so you feel a buzz when a save works.</li>
        <li>Tap <b>Done</b>.</li>
      </ol>
      <div class="hint">Saves that work stay quiet (or just buzz). A notification only pops up when something needs you: a level that wasn't read, a missing IP, or an error.</div>
    </div>

    <div class="card">
      <div class="card-h">Step 2 · Put it on a floating button</div>
      <ol class="small" style="margin:0;padding-left:20px;line-height:1.8">
        <li>Open <b>Settings</b> → <b>Accessibility</b> → <b>Touch</b> → <b>AssistiveTouch</b>.</li>
        <li>Turn <b>AssistiveTouch</b> on. A grey button appears on screen.</li>
        <li>Tap <b>Single-Tap</b>, scroll down to <b>Shortcuts</b> and pick <b>Snapshot</b>.</li>
      </ol>
      <div class="hint">Drag the button anywhere. It doesn't show up in the screenshot.</div>
    </div>

    <div class="card">
      <div class="card-h">Step 3 · Use it</div>
      <ol class="small" style="margin:0;padding-left:20px;line-height:1.8">
        <li>On a target, open their <b>main screen</b> (name, level, IP) and tap the button.</li>
        <li>Open their <b>Apps</b> screen and tap it again. Scroll down so every app shows.</li>
        <li>Open their <b>Wallet</b> (logged in, so the address shows) and tap it again.</li>
      </ol>
      <div class="hint">Always do the main screen first: that's where the IP comes from. The first time, iPhone asks to let Snapshot connect. Tap <b>Always Allow</b>.</div>
    </div>

    <div class="card">
      <div class="card-h">Good to know</div>
      <ul class="small" style="margin:0;padding-left:20px;line-height:1.8">
        <li>If a level couldn't be read, the notification says <b>Not read</b>. That app is left as it was, never guessed. Tap the button again to retry.</li>
        <li>Apps that aren't on the list are saved as 0.</li>
        <li>Crew members' screens are never saved.</li>
      </ul>
    </div>`;

  main.querySelectorAll("[data-copy]").forEach((b) => (b.onclick = async () => {
    const t = $("#" + b.dataset.copy).textContent.trim();
    try { await navigator.clipboard.writeText(t); toast("Copied"); }
    catch (e) { toast("Couldn't copy: hold on the text to copy it", true); }
  }));
  $("#newKey").onclick = async () => {
    if (!(await confirmBox({ title: "Get a new key?", body: "Your old key stops working. You'll need to put the new key in your Snapshot shortcut (the key field in Get Contents of URL).", ok: "New key" }))) return;
    const { error: e2 } = await sb.rpc("new_snapshot_key");
    if (e2) return toast(errMsg(e2), true);
    toast("New key made"); render();
  };
};
})();
