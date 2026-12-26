(() => {
  'use strict';
  if (location.origin !== 'https://chatgpt.com') return;
  const ID = 'local-chat-cleaner-v1', TEARDOWN_EVENT = 'chat-cleaner:teardown';
  const VERSION = (globalThis.chrome && chrome.runtime && chrome.runtime.getManifest) ? chrome.runtime.getManifest().version : 'dev';
  const existing = document.getElementById(ID);
  if (existing) {
    if (existing.dataset.busy) return;
    // The toolbar icon is a switch: a second click turns the checkboxes off. An older build is replaced instead.
    existing.dispatchEvent(new CustomEvent(TEARDOWN_EVENT));
    existing.remove();
    if (existing.dataset.version === VERSION) return;
  }

  const MAX_SKIPS_IN_A_ROW = 2; // that many failures in a row usually means ChatGPT's layout changed
  // Main-history chats, including ones made with a custom GPT; Project chats (g-p-…) are left out.
  const CHAT_PATH = /^\/(?:g\/g-(?!p-)[^/]+\/)?c\/([a-f0-9-]{36})\/?$/i;
  const SIDEBAR = 'nav, aside, [role="navigation"], #stage-slideover-sidebar, [data-testid="history-sidebar"]';

  // Checkboxes are drawn with CSS on ChatGPT's own chat links, so no nodes are added inside its list.
  const pageStyle = document.createElement('style');
  pageStyle.textContent = `
  a[data-bd]{padding-inline-start:38px!important;cursor:pointer!important}
  a[data-bd-static]{position:relative!important}
  a[data-bd]::before{content:""!important;position:absolute!important;inset:auto!important;inset-inline-start:11px!important;top:50%!important;transform:translateY(-50%)!important;
    box-sizing:border-box!important;width:17px!important;height:17px!important;margin:0!important;border:1.5px solid color-mix(in srgb,currentColor 50%,transparent)!important;border-radius:5px!important;
    background:transparent!important;color:inherit;font:700 12px/14px system-ui,sans-serif!important;text-align:center!important;opacity:1!important;pointer-events:none!important}
  a[data-bd]:hover::before{border-color:currentColor!important}
  a[data-bd="on"]{background-color:#4263eb26!important}
  a[data-bd="on"]::before{content:"✓"!important;background:#4263eb!important;border-color:#4263eb!important;color:#fff!important}
  [data-bd-scroll]{padding-bottom:var(--bd-pad,0px)!important}`;

  const host = document.createElement('div');
  host.id = ID;
  host.dataset.version = VERSION;
  document.body.append(pageStyle, host);
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
  :host{all:initial}
  #bar{--bg:#fff;--fg:#1f1f1f;--muted:#5f6368;--line:#dcdcdc;--btn:#f1f1f1;--danger:#c4321f;--ring:#3b5bdb;color-scheme:light;
    position:fixed;left:8px;bottom:8px;width:244px;z-index:2147483647;box-sizing:border-box;padding:10px;display:grid;gap:8px;
    background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:14px;box-shadow:0 6px 24px #0003;font:14px/1.4 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
  #bar.dark{--bg:#2a2a2a;--fg:#ececec;--muted:#b4b4b4;--line:#454545;--btn:#3a3a3a;--danger:#d0402c;--ring:#8aa4ff;color-scheme:dark}
  *{box-sizing:border-box}[hidden]{display:none!important} p{margin:0;overflow-wrap:anywhere}
  .view{display:grid;gap:8px}.row{display:flex;align-items:center;justify-content:space-between;gap:8px}
  label{display:flex;align-items:center;gap:8px;cursor:pointer;padding-inline-start:3px} input{width:16px;height:16px;margin:0;accent-color:#4263eb;cursor:pointer}
  button{font:inherit;font-weight:600;color:inherit;background:var(--btn);border:0;border-radius:9px;padding:8px 12px;cursor:pointer;flex:1}
  button:hover:not(:disabled){filter:brightness(.94)} #bar.dark button:hover:not(:disabled){filter:brightness(1.15)}
  button:disabled{color:var(--muted);cursor:default}
  button:focus-visible,input:focus-visible{outline:2px solid var(--ring);outline-offset:2px}
  .danger{background:var(--danger);color:#fff}
  #close{flex:none;background:none;padding:4px;display:grid;color:var(--muted)}
  .muted{color:var(--muted);font-size:12.5px} #note{white-space:pre-line;max-height:150px;overflow:auto}
  </style>
  <section id="bar" aria-label="Bulk Delete for ChatGPT">
    <p id="note" class="muted" role="status" hidden></p>
    <div id="pick" class="view">
      <div class="row">
        <label><input id="all" type="checkbox"><span id="allLabel"></span></label>
        <button id="close" aria-label="Close" title="Close (Esc)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <button id="delete" class="danger"></button>
    </div>
    <div id="sure" class="view" hidden>
      <p><strong id="sureTitle"></strong><br><span class="muted">This can't be undone.</span></p>
      <div class="row"><button id="cancel">Cancel</button><button id="confirm" class="danger">Delete</button></div>
    </div>
    <div id="run" class="view" hidden>
      <p><strong id="runTitle" role="status"></strong><br><span class="muted">Keep this tab in front.</span></p>
      <button id="stop">Stop</button>
    </div>
  </section>`;

  // ---------- Small helpers ----------
  const $ = id => shadow.getElementById(id);
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const plural = (n, word, many = word + 's') => `${n} ${n === 1 ? word : many}`;
  const visible = e => !!e && e.isConnected && e.checkVisibility({ visibilityProperty: true });
  const enabled = e => !e.disabled && e.getAttribute('aria-disabled') !== 'true';
  const usable = e => visible(e) && enabled(e);
  // Row buttons such as "…" can be visibility:hidden until hover; laid out is enough to click them.
  const present = e => !!e && e.isConnected && e.checkVisibility() && enabled(e);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function waitFor(fn, description, timeout = 4000) {
    const start = Date.now();
    do { const result = fn(); if (result) return result; await sleep(100); } while (Date.now() - start < timeout);
    throw new Error(description);
  }

  // ---------- Reading the ChatGPT sidebar ----------
  function chatId(a) {
    try { const u = new URL(a.getAttribute('href'), location.origin); return u.origin === location.origin ? (u.pathname.match(CHAT_PATH) || [])[1] || null : null; } catch { return null; }
  }
  // Visible sidebar scopes, never the conversation body or a dialog (search modal etc).
  const scopes = () => [...document.querySelectorAll(SIDEBAR)].filter(s => visible(s) && !s.closest('main,[role="dialog"]'));
  const chatLinks = () => scopes().flatMap(s => [...s.querySelectorAll('a[href*="/c/"]')]);
  function findChat(id) {
    for (const a of chatLinks()) if (chatId(a) === id && visible(a)) return { id, title: norm(a.innerText || a.textContent), anchor: a };
    return null;
  }
  function scroller() {
    const links = chatLinks();
    for (let e = links.length ? links[links.length - 1].parentElement : null; e && e !== document.body; e = e.parentElement) {
      const oy = getComputedStyle(e).overflowY;
      if (oy === 'auto' || oy === 'scroll') return e;
    }
    return null;
  }
  function sidebarToggle() {
    const b = document.querySelector('[data-testid="open-sidebar-button"], button[aria-label="Open sidebar" i], button[aria-label="Show sidebar" i]');
    return visible(b) ? b : null;
  }

  // ---------- Selecting ----------
  const selected = new Map(); // id -> title, as it read when ticked
  let chats = new Map(), view = 'pick', lastClicked = null, busy = false, stop = false;

  function setNote(text) { $('note').textContent = text; $('note').hidden = !text; }
  function show(next) {
    view = next;
    for (const id of ['pick', 'sure', 'run']) $(id).hidden = id !== next;
    place();
  }
  // Read the sidebar, put a checkbox on every chat in it and update the bar.
  function sync() {
    chats = new Map();
    for (const a of chatLinks()) {
      const id = chatId(a);
      if (!id || !visible(a)) continue;
      const title = norm(a.innerText || a.textContent);
      if (!title) continue;
      if (!chats.has(id)) chats.set(id, title);
      if (!a.dataset.bd && getComputedStyle(a).position === 'static') a.dataset.bdStatic = '';
      a.dataset.bd = selected.has(id) ? 'on' : 'off';
      if (selected.has(id)) a.setAttribute('aria-description', 'Selected for deletion'); else a.removeAttribute('aria-description');
    }
    // Forget ticks on chats that are gone, but not just because the sidebar was closed for a moment.
    if (chats.size && !busy) for (const id of selected.keys()) if (!chats.has(id)) selected.delete(id);
    const n = selected.size;
    if (view === 'sure' && !n) show('pick');
    $('all').checked = n > 0 && n === chats.size;
    $('all').indeterminate = n > 0 && n < chats.size;
    $('all').disabled = !chats.size;
    $('allLabel').textContent = chats.size ? `Select all ${chats.size}` : 'No chats in the sidebar';
    $('delete').disabled = !n || !chats.size;
    $('delete').className = n ? 'danger' : '';
    $('delete').textContent = n ? `Delete ${plural(n, 'chat')}` : 'Tick chats to delete';
    $('sureTitle').textContent = `Delete ${plural(n, 'chat')}?`;
    place();
  }
  function toggle(id, shift) {
    const ids = [...chats.keys()], on = !selected.has(id), to = ids.indexOf(id), from = shift ? ids.indexOf(lastClicked) : -1;
    for (const x of from < 0 ? [id] : ids.slice(Math.min(from, to), Math.max(from, to) + 1)) on ? selected.set(x, chats.get(x)) : selected.delete(x);
    lastClicked = id;
    setNote('');
    if (view === 'sure') show('pick'); // the number being confirmed changed
    sync();
  }

  // ---------- The bar ----------
  function place() {
    const bar = $('bar'), link = chatLinks().find(visible), side = link && link.closest(SIDEBAR);
    if (side) {
      const r = side.getBoundingClientRect();
      bar.style.left = Math.max(0, r.left) + 8 + 'px';
      bar.style.width = Math.max(220, Math.min(r.width, innerWidth) - 16) + 'px';
    }
    // Leave room under the list so the bar never covers the last chats.
    const box = scroller();
    for (const e of document.querySelectorAll('[data-bd-scroll]')) if (e !== box) { delete e.dataset.bdScroll; }
    if (box) {
      pageStyle.sheet.cssRules[pageStyle.sheet.cssRules.length - 1].style.setProperty('--bd-pad', Math.max(0, box.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + 8) + 'px');
      box.dataset.bdScroll = '';
    }
    // Match the page's real background, else its theme class.
    let dark = document.documentElement.classList.contains('dark');
    const [r, g, b, a = 1] = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    if (r !== undefined && a > 0.5) dark = 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
    bar.classList.toggle('dark', dark);
  }

  // ---------- Deleting through ChatGPT's own menu ----------
  function menuButton(chat) {
    const selector = 'button[aria-haspopup="menu"],button[data-testid*="conversation-options"],button[data-testid*="history-item-options"],button[data-testid^="history-item-"][data-testid$="-options"],[role="button"][aria-haspopup="menu"]';
    // Only accept a menu trigger in an ancestor containing exactly this one chat link.
    for (let row = chat.anchor, depth = 0; row && depth < 5; row = row.parentElement, depth++) {
      if (row.matches('nav,aside,[role="navigation"],main')) break;
      const ids = new Set([...row.querySelectorAll('a[href]')].map(chatId).filter(Boolean));
      if (row.matches('a[href]')) ids.add(chatId(row));
      if (ids.size !== 1 || !ids.has(chat.id)) break;
      const buttons = [...row.querySelectorAll(selector)].filter(present);
      if (buttons.length === 1) return buttons[0];
      if (buttons.length > 1) break;
    }
    return null;
  }
  function hover(target) {
    const opts = { bubbles: true, cancelable: true, pointerType: 'mouse', isPrimary: true };
    for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) target.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, opts) : new MouseEvent(type, opts));
  }
  const openMenus = () => [...document.querySelectorAll('[role="menu"]')].filter(visible);
  const dialogs = () => [...document.querySelectorAll('[role="dialog"],[role="alertdialog"]')].filter(visible);
  const exact = (e, label) => norm(e.innerText || e.textContent).toLowerCase() === label;
  function oneMenuFor(button) {
    const menus = openMenus(), controls = button.getAttribute('aria-controls');
    if (menus.length !== 1 || (controls && menus[0].id !== controls)) return null;
    return menus[0];
  }
  function pressEscape() {
    const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    for (const type of ['keydown', 'keyup']) target.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }));
  }
  async function deleteOne(target) {
    const chat = findChat(target.id);
    if (!chat || chat.title !== target.title) throw new Error('It is no longer in the sidebar, or its title changed.');
    if (dialogs().length || openMenus().length) throw new Error('A ChatGPT menu or dialog was open.');
    let confirmed = false;
    try {
      chat.anchor.scrollIntoView({ block: 'nearest' });
      let button = menuButton(chat);
      if (!button) { hover(chat.anchor); button = await waitFor(() => menuButton(chat), "Couldn't find its options (…) button.", 1500); }
      button.click();
      await sleep(250);
      // Some menu components open on pointerdown rather than click.
      if (!openMenus().length && !dialogs().length && button.isConnected) {
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true }));
      }
      const menu = await waitFor(() => oneMenuFor(button), "ChatGPT's chat menu didn't open.");
      const options = [...menu.querySelectorAll('[role="menuitem"],button')].filter(e => usable(e) && exact(e, 'delete'));
      if (options.length !== 1) throw new Error("The chat menu had no single Delete option.");
      options[0].click();
      const dialog = await waitFor(() => { const d = dialogs(); return d.length === 1 ? d[0] : null; }, "ChatGPT's delete confirmation didn't appear.");
      // Fail closed: never approve a generic or mismatched confirmation dialog.
      const text = norm(dialog.innerText || dialog.textContent);
      // Look for the title in the body only: headings and buttons ("Delete chat?", "Delete") don't count.
      const body = dialog.cloneNode(true);
      body.querySelectorAll('h1,h2,h3,h4,[role="heading"],button,[role="button"]').forEach(n => n.remove());
      const escaped = target.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const named = [...body.querySelectorAll('strong,b,span,p')].some(e => norm(e.textContent) === target.title) || new RegExp('(?:[“"‘]|This will (?:permanently )?delete )' + escaped + '(?:[”"’]|[.?](?:\\s|$))', 'i').test(norm(body.textContent));
      // A chat ChatGPT never titled shows as "New chat" in the sidebar but as a blank in the confirmation.
      const untitled = target.title === 'New chat' && /This will (?:permanently )?delete ?\. ?(?:This can[’']t be undone|$)/i.test(norm(body.textContent));
      if (!/\bdelete\b/i.test(text) || !(named || untitled)) throw new Error("The confirmation didn't name this chat, so it wasn't confirmed.");
      // ChatGPT has labelled this button both "Delete" and "Delete chat".
      const buttons = [...dialog.querySelectorAll('button,[role="button"]')].filter(e => usable(e) && (exact(e, 'delete') || exact(e, 'delete chat')));
      if (buttons.length !== 1) throw new Error("The confirmation had no single Delete button.");
      confirmed = true;
      buttons[0].click();
    } catch (e) {
      // Nothing was confirmed: close any menu or dialog we opened so the page is left as it was.
      if (!confirmed) {
        pressEscape(); await sleep(200);
        if (openMenus().length || dialogs().length) { pressEscape(); await sleep(200); }
      }
      e.confirmed = confirmed;
      throw e;
    }
    try { await waitFor(() => !dialogs().length && !findChat(target.id), "It was confirmed but didn't leave the sidebar.", 8000); }
    catch (e) { e.confirmed = true; throw e; }
  }

  async function run() {
    if (busy || !selected.size) return;
    // Top to bottom, as they appear in the sidebar.
    const batch = [...chats.keys()].filter(id => selected.has(id)).map(id => ({ id, title: selected.get(id) }));
    const skipped = [];
    let done = 0, inARow = 0, ending = '';
    busy = true; stop = false; host.dataset.busy = '1';
    $('stop').disabled = false; $('stop').textContent = 'Stop';
    setNote(''); show('run'); $('stop').focus();
    for (const [i, target] of batch.entries()) {
      if (document.hidden && !stop) {
        // Background tabs throttle timers and animations; wait for the user to come back.
        $('runTitle').textContent = `Paused at ${i} of ${batch.length}`;
        await new Promise(r => { const t = setInterval(() => { if (!document.hidden || stop) { clearInterval(t); r(); } }, 300); });
      }
      if (stop) break;
      $('runTitle').textContent = `Deleting ${i + 1} of ${batch.length}…`;
      try {
        await deleteOne(target);
        done++; inARow = 0; selected.delete(target.id);
      } catch (e) {
        skipped.push(`${target.title}: ${e.message}`);
        // After a confirmed click, the state is unknown: stop and let the user look.
        if (e.confirmed) { ending = 'Stopped. Check whether that last chat was deleted.'; break; }
        if (++inARow >= MAX_SKIPS_IN_A_ROW) { ending = `Stopped after ${MAX_SKIPS_IN_A_ROW} failures in a row. ChatGPT may have changed, or isn't set to English.`; break; }
      }
      sync();
    }
    busy = false; delete host.dataset.busy;
    const all = done === batch.length;
    setNote([
      all ? `Deleted ${plural(done, 'chat')}.` : done ? `Deleted ${done} of ${batch.length}. The rest are still ticked.` : 'Nothing was deleted.',
      ...skipped, ending,
    ].filter(Boolean).join('\n'));
    show('pick'); sync(); $('close').focus();
  }

  // ---------- Wiring ----------
  const life = new AbortController(), opts = { capture: true, signal: life.signal };
  const linkOf = e => {
    const a = e.target.closest && e.target.closest('a[data-bd]');
    return a && !e.target.closest('button,[role="button"]') && !(e.metaKey || e.ctrlKey || e.altKey) ? a : null;
  };
  const swallow = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  // Only real user input: the clicks and Escape keys this script sends to ChatGPT are untrusted events.
  document.addEventListener('click', e => {
    if (!e.isTrusted || host.contains(e.target)) return;
    if (busy) { if (e.target.closest(SIDEBAR + ',[role="menu"],[role="dialog"]')) swallow(e); return; }
    const a = linkOf(e);
    if (!a) return;
    swallow(e); toggle(chatId(a), e.shiftKey);
  }, opts);
  document.addEventListener('mousedown', e => { if (e.isTrusted && e.shiftKey && linkOf(e)) e.preventDefault(); }, opts); // no text selection on shift-click
  document.addEventListener('keydown', e => {
    if (!e.isTrusted) return;
    if (e.key === ' ' && !busy && e.target.matches && e.target.matches('a[data-bd]')) { swallow(e); toggle(chatId(e.target), e.shiftKey); return; }
    if (e.key !== 'Escape') return;
    if (busy) { swallow(e); requestStop(); return; }
    if (openMenus().length || dialogs().length) return; // that Escape is for ChatGPT
    swallow(e);
    if (view === 'sure') show('pick'); else close();
  }, opts);
  function requestStop() { stop = true; $('stop').disabled = true; $('stop').textContent = 'Stopping…'; }

  // Follow the sidebar as it loads more chats, closes or changes. Streaming answers inside <main> are ignored.
  let timer = 0;
  const later = () => { clearTimeout(timer); timer = setTimeout(sync, 120); };
  const watcher = new MutationObserver(records => {
    if (records.some(r => { const t = r.target.nodeType === 1 ? r.target : r.target.parentElement; return t && !t.closest('main') && !host.contains(t); })) later();
  });
  watcher.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'href'] });
  addEventListener('resize', later, { signal: life.signal });

  // Leaves the page exactly as it was.
  function close() {
    life.abort(); watcher.disconnect(); clearTimeout(timer);
    for (const a of document.querySelectorAll('a[data-bd]')) { delete a.dataset.bd; delete a.dataset.bdStatic; a.removeAttribute('aria-description'); }
    for (const e of document.querySelectorAll('[data-bd-scroll]')) delete e.dataset.bdScroll;
    pageStyle.remove(); host.remove();
  }
  host.addEventListener(TEARDOWN_EVENT, close);
  $('close').onclick = close;
  $('all').onchange = () => { const on = $('all').checked; selected.clear(); if (on) for (const [id, title] of chats) selected.set(id, title); lastClicked = null; setNote(''); sync(); };
  $('delete').onclick = () => { setNote(''); show('sure'); $('cancel').focus(); };
  $('cancel').onclick = () => { show('pick'); $('delete').focus(); };
  $('confirm').onclick = run;
  $('stop').onclick = requestStop;

  const toggleButton = sidebarToggle();
  if (toggleButton && !chatLinks().some(visible)) toggleButton.click(); // the checkboxes live in the sidebar, so open it
  if (!(document.documentElement.lang || 'en').toLowerCase().startsWith('en')) setNote('ChatGPT must be set to English for this to work (Settings › General › Language).');
  sync();
})();
