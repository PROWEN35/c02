'use strict';
/* global C02, C02Scenes */

C02.origin = location.origin;
const $ = (id) => document.getElementById(id);
const address = $('address');
const heroInput = $('heroInput');
const status = $('status');
const framesEl = $('frames');
const tabsEl = $('tabs');

const ICONS = {
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
};

const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));

// ---------------------------------------------------------------- settings

const ENGINES = {
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  google: { name: 'Google', url: 'https://www.google.com/search?q=%s' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
  brave: { name: 'Brave', url: 'https://search.brave.com/search?q=%s' },
};
const settings = { engine: 'duckduckgo', showRecent: true, suggestions: true, ...load('c02-settings', {}) };
if (!ENGINES[settings.engine]) settings.engine = 'duckduckgo';
const saveSettings = () => store('c02-settings', settings);

// Privacy modes live in the engine; the shell remembers your choice and sends it on start.
const PRIVACY_DEFAULTS = { fingerprint: true, cookies: false, cache: false };
const privacy = { ...PRIVACY_DEFAULTS, ...load('c02-privacy', {}) };
for (const key of Object.keys(privacy)) if (!(key in PRIVACY_DEFAULTS) || typeof privacy[key] !== 'boolean') delete privacy[key];
const sendPrivacy = () =>
  fetch('/c02/privacy', { method: 'POST', body: JSON.stringify(privacy), cache: 'no-store' }).catch(() => {});
// Security switches work the same way.
const SECURITY_DEFAULTS = { httpsOnly: true, permissions: true, cleanLinks: true, downloads: true, redirects: true, permissionSites: [] };
const security = { ...SECURITY_DEFAULTS, ...load('c02-security', {}) };
for (const key of Object.keys(security)) {
  if (!(key in SECURITY_DEFAULTS) || typeof security[key] !== typeof SECURITY_DEFAULTS[key]) delete security[key];
}
security.permissionSites = Array.isArray(security.permissionSites) ? security.permissionSites.filter((h) => typeof h === 'string') : [];
const sendSecurity = () =>
  fetch('/c02/security', { method: 'POST', body: JSON.stringify(security), cache: 'no-store' }).catch(() => {});
const settingsReady = Promise.all([sendPrivacy(), sendSecurity()]);

// Minimal mode: boot.js already set the class before the first paint.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const minimalOn = () => settings.optimized === true || (typeof settings.minimal === 'boolean' ? settings.minimal : reducedMotion);
const searchUrl = (q) => ENGINES[settings.engine].url.replace('%s', encodeURIComponent(q));

function toUrl(input) {
  const text = input.trim();
  try {
    const u = new URL(text);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch {}
  try {
    const url = new URL(`https://${text}`);
    if (!/\s/.test(text) && (url.hostname.includes('.') || url.hostname === 'localhost')) return url.toString();
  } catch {}
  return searchUrl(text);
}
const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
const pretty = (url) => {
  try {
    const u = new URL(url);
    return (u.host + (u.pathname === '/' && !u.search ? '' : u.pathname) + u.search + u.hash).replace(/^www\./, '');
  } catch {
    return url;
  }
};
// YouTube's watch page crashes inside any iframe (a browser bug, on every engine) but works
// as a full page, so those open full-window. Your tabs come back when you return.
const isYouTubeWatch = (url) => /^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch|shorts\/|live\/)/.test(url);

// ---------------------------------------------------------------- history

let visits = load('c02-history', []);
const saveVisits = () => store('c02-history', visits.slice(0, 300));
function recordVisit(url, title) {
  if (!/^https?:/.test(url)) return;
  let entry = visits.find((v) => v.url === url);
  if (entry) {
    entry.count++;
    entry.last = Date.now();
    if (title) entry.title = title;
  } else {
    entry = { url, title: title || hostOf(url), host: hostOf(url), count: 1, last: Date.now() };
    visits.unshift(entry);
  }
  visits.sort((a, b) => b.last - a.last);
  saveVisits();
}
function updateVisitTitle(url, title) {
  const entry = visits.find((v) => v.url === url);
  if (entry && title && entry.title !== title) {
    entry.title = title;
    saveVisits();
  }
}

// ---------------------------------------------------------------- icons

const faviconFor = (url) => {
  try {
    return C02.encode(new URL('/favicon.ico', url));
  } catch {
    return null;
  }
};
function iconNode(kind, value) {
  if (kind === 'spin') {
    const s = document.createElement('span');
    s.className = 'spin';
    return s;
  }
  const letter = (text) => {
    const l = document.createElement('span');
    l.className = 'letter';
    l.textContent = String(text || 'C').replace(/^www\./, '').charAt(0).toUpperCase() || 'C';
    return l;
  };
  if (kind === 'img') {
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.src = value.src;
    img.onerror = () => img.replaceWith(letter(value.host));
    return img;
  }
  return letter(value);
}

// ---------------------------------------------------------------- tabs

const tabs = [];
let active = null;
let seq = 0;

function saveSession() {
  sessionStorage.setItem('c02-session', JSON.stringify({ tabs: tabs.map((t) => t.url || t.pending || null), active: tabs.indexOf(active) }));
}

function createTab(url, { activate: doActivate = true, lazy = false } = {}) {
  const tab = { id: ++seq, url: null, pending: null, title: 'New tab', icon: null, loading: false, frame: null, el: null, leftAt: Date.now(), asleep: false };
  tab.el = document.createElement('div');
  tab.el.className = 'tab';
  tab.el.setAttribute('role', 'tab');
  tab.el.tabIndex = 0;
  tab.el.innerHTML = `<span class="fav"></span><span class="title"></span><button class="close" type="button" aria-label="Close tab" title="Close tab (Alt+W)">${ICONS.close}</button>`;
  tab.el.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && !e.target.closest('.close')) activate(tab);
  });
  tab.el.addEventListener('auxclick', (e) => {
    if (e.button === 1) closeTab(tab);
  });
  tab.el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') activate(tab);
  });
  tab.el.querySelector('.close').addEventListener('click', (e) => {
    e.stopPropagation();
    closeTab(tab);
  });
  tabsEl.appendChild(tab.el);
  tabs.push(tab);
  if (url) {
    if (lazy) {
      tab.pending = url;
      tab.title = hostOf(url) || 'New tab';
    }
  }
  renderTab(tab);
  if (doActivate) activate(tab);
  if (url && !lazy) navigate(tab, url);
  saveSession();
  return tab;
}

function makeFrame(tab) {
  const f = document.createElement('iframe');
  f.className = 'frame';
  f.title = 'Web page';
  f.allow = 'fullscreen; autoplay; clipboard-read; clipboard-write; gamepad; encrypted-media; picture-in-picture; microphone; camera; display-capture';
  f.addEventListener('load', () => {
    tab.loading = false;
    if (tab === active) stopLoading();
    renderTab(tab);
    try {
      const w = f.contentWindow;
      w.addEventListener('keydown', onKey, true);
      w.addEventListener('pointerdown', () => {
        closePanels();
        hideSuggest();
      }, true);
      w.addEventListener('pagehide', () => {
        tab.loading = true;
        if (tab === active) startLoading();
        renderTab(tab);
      });
    } catch {}
  });
  framesEl.appendChild(f);
  return f;
}

function navigate(tab, input) {
  const url = toUrl(input);
  if (isYouTubeWatch(url)) {
    saveSession();
    location.href = C02.encode(url);
    return;
  }
  if (!tab.frame) tab.frame = makeFrame(tab);
  tab.asleep = false;
  tab.frame.classList.toggle('active', tab === active);
  tab.url = url;
  checkCallSite(tab, url);
  tab.pending = null;
  tab.title = hostOf(url);
  tab.icon = null;
  tab.loading = true;
  tab.frame.src = C02.encode(url);
  if (tab === active) {
    document.body.classList.add('browsing');
    startLoading();
    updateAddress();
    tab.frame.focus();
  }
  renderTab(tab);
  saveSession();
}

function activate(tab) {
  if (active && active !== tab) active.leftAt = Date.now();
  active = tab;
  for (const t of tabs) {
    t.el.setAttribute('aria-selected', String(t === tab));
    if (t.frame) t.frame.classList.toggle('active', t === tab);
  }
  if (tab.pending && !tab.frame) navigate(tab, tab.pending);
  const browsing = Boolean(tab.url || tab.pending);
  document.body.classList.toggle('browsing', browsing);
  if (tab.loading) startLoading();
  else document.body.classList.remove('loading');
  updateAddress();
  document.title = browsing ? `${tab.title} · C02` : 'C02';
  tab.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  hideSuggest();
  refreshShield();
  if (!browsing) {
    renderRecent();
    requestAnimationFrame(() => heroInput.focus());
  }
  saveSession();
}

function closeTab(tab) {
  const i = tabs.indexOf(tab);
  if (i < 0) return;
  tabs.splice(i, 1);
  tab.el.remove();
  if (tab.frame) tab.frame.remove();
  if (!tabs.length) createTab();
  else if (tab === active) activate(tabs[Math.min(i, tabs.length - 1)]);
  saveSession();
}

function renderTab(tab) {
  tab.el.querySelector('.title').textContent = tab.title || 'New tab';
  tab.el.title = tab.url ? `${tab.title}\n${pretty(tab.url)}${tab.asleep ? '\nAsleep: opens again when you click it' : ''}` : tab.title;
  tab.el.classList.toggle('asleep', Boolean(tab.asleep));
  const url = tab.url || tab.pending;
  let key;
  let node;
  if (tab.loading) {
    key = 'spin';
    node = () => iconNode('spin');
  } else if (url) {
    const src = tab.icon || faviconFor(url);
    key = `img:${src}`;
    node = () => iconNode('img', { src, host: hostOf(url) });
  } else {
    key = 'home';
    node = () => iconNode('letter', 'C');
  }
  const fav = tab.el.querySelector('.fav');
  if (fav.dataset.key !== key) {
    fav.dataset.key = key;
    fav.replaceChildren(node());
  }
}

// Follow what each tab's page does on its own: navigation, title, icon. The active tab is
// checked every 400 ms, the others every 2 s, and none while C02 itself is hidden.
let pollTick = 0;
setInterval(() => {
  if (document.hidden) return;
  const everyone = ++pollTick % 5 === 0;
  for (const tab of tabs) {
    if (!tab.frame || (tab !== active && !everyone)) continue;
    let win;
    let doc;
    try {
      win = tab.frame.contentWindow;
      doc = tab.frame.contentDocument;
    } catch {
      continue;
    }
    if (!win || !doc) continue;
    const url = C02.decodeURL(win.location.href);
    if (url && url !== tab.url) {
      tab.url = url;
      checkCallSite(tab, url);
      recordVisit(url, doc.title);
      if (tab === active) {
        updateAddress();
        refreshShield();
      }
      saveSession();
    }
    if (url) {
      const title = doc.title || hostOf(url);
      if (title !== tab.title) {
        tab.title = title;
        updateVisitTitle(url, doc.title);
        if (tab === active) document.title = `${title} · C02`;
      }
      try {
        const link = doc.querySelector('link[rel~="icon"]');
        const href = link && link.href;
        if (href) tab.icon = href.startsWith('data:') ? href : C02.encode(href);
      } catch {}
    }
    renderTab(tab);
  }
}, 400);

// ---------------------------------------------------------------- sleeping tabs (Optimized mode)

// A sleeping tab has no page loaded: its frame is removed, freeing the memory and CPU the page
// used, and the address is kept so the tab loads again when you open it.
const SLEEP_AFTER = 2 * 60 * 1000;
const MAX_AWAKE = 4;
const EDITABLE = 'textarea, input:not([type]), input[type="text"], input[type="search"], input[type="email"], [contenteditable=""], [contenteditable="true"]';
// True if sleeping would cost you something: sound playing, a call, or text you typed.
function busy(tab) {
  try {
    if (security.permissionSites.includes(new URL(tab.url).hostname)) return true;
  } catch {}
  try {
    const doc = tab.frame.contentDocument;
    for (const media of doc.querySelectorAll('video, audio')) if (!media.paused && !media.muted && media.volume > 0) return true;
    for (const field of doc.querySelectorAll(EDITABLE)) {
      if (field.isContentEditable ? field.textContent.trim() : field.value !== field.defaultValue) return true;
    }
  } catch {}
  return false;
}
function sleepTab(tab) {
  tab.frame.remove();
  tab.frame = null;
  tab.pending = tab.url;
  tab.asleep = true;
  tab.loading = false;
  renderTab(tab);
}
setInterval(() => {
  if (settings.optimized !== true) return;
  const now = Date.now();
  let awake = tabs.filter((t) => t.frame).length;
  const candidates = tabs.filter((t) => t.frame && t !== active && t.url).sort((a, b) => a.leftAt - b.leftAt);
  for (const tab of candidates) {
    if ((now - tab.leftAt > SLEEP_AFTER || awake > MAX_AWAKE) && !busy(tab)) {
      sleepTab(tab);
      awake--;
    }
  }
}, 10000);

// ---------------------------------------------------------------- loading bar

function startLoading() {
  document.body.classList.remove('loaded');
  void document.body.offsetWidth;
  document.body.classList.add('loading');
}
function stopLoading() {
  document.body.classList.remove('loading');
  document.body.classList.add('loaded');
}

// ---------------------------------------------------------------- address bar

function updateAddress() {
  const url = active && (active.url || active.pending);
  $('siteIcon').dataset.kind = !url ? 'search' : url.startsWith('https:') ? 'secure' : 'insecure';
  if (document.activeElement !== address) address.value = url ? pretty(url) : '';
}
address.addEventListener('focus', () => {
  const url = active && (active.url || active.pending);
  if (url) address.value = url;
  address.select();
});
address.addEventListener('blur', () => setTimeout(updateAddress, 0));

function go(input) {
  if (!input || !input.trim()) return;
  status.textContent = '';
  hideSuggest();
  closePanels();
  address.blur();
  heroInput.blur();
  navigate(active || createTab(), input);
}

// ---------------------------------------------------------------- suggestions

const suggestBox = $('suggest');
const sug = { input: null, items: [], index: -1, controller: null, timer: 0 };

function hideSuggest() {
  suggestBox.hidden = true;
  sug.items = [];
  sug.index = -1;
  if (sug.controller) sug.controller.abort();
}

function placeSuggest(input) {
  const box = input.closest('form').getBoundingClientRect();
  suggestBox.style.left = `${box.left}px`;
  suggestBox.style.top = `${box.bottom + 6}px`;
  suggestBox.style.width = `${box.width}px`;
}

function highlight(text, q) {
  const span = document.createElement('span');
  span.className = 'text';
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0 || !q) {
    span.textContent = text;
    return span;
  }
  span.append(text.slice(0, i));
  const mark = document.createElement('mark');
  mark.textContent = text.slice(i, i + q.length);
  span.append(mark, text.slice(i + q.length));
  return span;
}

function renderSuggest(q) {
  if (!sug.items.length) return hideSuggest();
  suggestBox.replaceChildren(
    ...sug.items.map((item, i) => {
      const el = document.createElement('div');
      el.className = 'item';
      el.setAttribute('role', 'option');
      el.setAttribute('aria-selected', String(i === sug.index));
      el.innerHTML = item.kind === 'history' ? ICONS.clock : item.kind === 'url' ? ICONS.globe : ICONS.search;
      el.append(highlight(item.text, q));
      if (item.sub) {
        const sub = document.createElement('span');
        sub.className = 'sub';
        sub.textContent = item.sub;
        el.append(sub);
      }
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        choose(item);
      });
      el.addEventListener('pointermove', () => {
        if (sug.index !== i) {
          sug.index = i;
          for (const [k, node] of [...suggestBox.children].entries()) node.setAttribute('aria-selected', String(k === i));
        }
      });
      return el;
    })
  );
  placeSuggest(sug.input);
  suggestBox.hidden = false;
}

function choose(item) {
  hideSuggest();
  go(item.search ? searchUrl(item.value) : item.value);
}

function updateSuggest(input) {
  sug.input = input;
  const q = input.value.trim();
  if (!q) return hideSuggest();
  const looksLikeUrl = !/\s/.test(q) && (/^https?:\/\//i.test(q) || /^[\w-]+(\.[\w-]+)+(:\d+)?(\/|$)/.test(q));
  const items = [];
  if (looksLikeUrl) items.push({ kind: 'url', text: q, sub: 'Open site', value: q });
  const needle = q.toLowerCase();
  for (const v of visits) {
    if (items.length >= 4) break;
    if (v.url.toLowerCase().includes(needle) || (v.title || '').toLowerCase().includes(needle)) {
      items.push({ kind: 'history', text: v.title || v.host, sub: pretty(v.url), value: v.url });
    }
  }
  if (!looksLikeUrl) items.unshift({ kind: 'search', text: q, sub: `${ENGINES[settings.engine].name} search`, value: q, search: true });
  sug.items = items;
  sug.index = -1;
  renderSuggest(q);

  if (!settings.suggestions || looksLikeUrl) return;
  clearTimeout(sug.timer);
  sug.timer = setTimeout(async () => {
    if (sug.controller) sug.controller.abort();
    sug.controller = new AbortController();
    try {
      const res = await fetch(C02.encode(`https://duckduckgo.com/ac/?q=${encodeURIComponent(q)}&type=list`), { signal: sug.controller.signal });
      const [, list] = await res.json();
      if (input.value.trim() !== q || document.activeElement !== input) return;
      const seen = new Set(sug.items.filter((i) => i.search).map((i) => i.value.toLowerCase()));
      const extra = (list || [])
        .filter((s) => !seen.has(String(s).toLowerCase()))
        .slice(0, 6)
        .map((s) => ({ kind: 'search', text: String(s), value: String(s), search: true }));
      const history = sug.items.filter((i) => i.kind === 'history');
      sug.items = [...sug.items.filter((i) => i.kind !== 'history'), ...extra, ...history].slice(0, 9);
      renderSuggest(q);
    } catch {}
  }, 110);
}

for (const input of [address, heroInput]) {
  input.addEventListener('input', () => updateSuggest(input));
  input.addEventListener('blur', () => setTimeout(() => sug.input === input && hideSuggest(), 120));
  input.addEventListener('keydown', (e) => {
    if (suggestBox.hidden || !sug.items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = sug.items.length;
      sug.index = e.key === 'ArrowDown' ? (sug.index + 1) % n : (sug.index - 1 + n) % n;
      for (const [k, node] of [...suggestBox.children].entries()) node.setAttribute('aria-selected', String(k === sug.index));
    } else if (e.key === 'Enter' && sug.index >= 0) {
      e.preventDefault();
      choose(sug.items[sug.index]);
    } else if (e.key === 'Escape') {
      hideSuggest();
    }
  });
}
addEventListener('resize', () => !suggestBox.hidden && sug.input && placeSuggest(sug.input));

$('topForm').addEventListener('submit', (e) => {
  e.preventDefault();
  go(address.value);
});
$('heroForm').addEventListener('submit', (e) => {
  e.preventDefault();
  go(heroInput.value);
});

// ---------------------------------------------------------------- toolbar

const activeWindow = () => (active && active.frame && active.url ? active.frame.contentWindow : null);
function back() {
  const w = activeWindow();
  if (w) w.history.back();
}
function forward() {
  const w = activeWindow();
  if (w) w.history.forward();
}
function reload() {
  const w = activeWindow();
  if (!w) return;
  if (active.loading) {
    w.stop();
    active.loading = false;
    stopLoading();
    renderTab(active);
    return;
  }
  startLoading();
  w.location.reload();
}
function goHome() {
  if (!active) return createTab();
  if (active.frame) active.frame.remove();
  Object.assign(active, { frame: null, url: null, pending: null, title: 'New tab', icon: null, loading: false });
  renderTab(active);
  activate(active);
}
$('back').addEventListener('click', back);
$('forward').addEventListener('click', forward);
$('reload').addEventListener('click', reload);
$('home').addEventListener('click', goHome);
$('newTab').addEventListener('click', () => createTab());
$('fullscreen').addEventListener('click', () => {
  const target = active && active.frame && active.url ? active.frame : document.documentElement;
  if (document.fullscreenElement) document.exitFullscreen();
  else target.requestFullscreen?.().catch(() => {});
});
// ---------------------------------------------------------------- home shortcuts

// The built-in shortcuts come from the page; yours replace them once you change anything.
const BUILT_IN = [...$('quick').querySelectorAll('button[data-url]')].map((b) => ({
  url: b.dataset.url,
  name: b.textContent.trim(),
  icon: b.querySelector('svg') ? b.querySelector('svg').outerHTML : '',
}));
const MAX_SHORTCUTS = 16;
let shortcuts = (() => {
  const saved = load('c02-shortcuts', null);
  if (!Array.isArray(saved)) return BUILT_IN.map(({ url, name }) => ({ url, name }));
  return saved.filter((s) => s && typeof s.url === 'string' && /^https?:\/\//.test(s.url) && typeof s.name === 'string').slice(0, MAX_SHORTCUTS);
})();
const saveShortcuts = () => store('c02-shortcuts', shortcuts);

function renderShortcuts() {
  const nav = $('quick');
  const chips = shortcuts.map((s) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    const open = document.createElement('button');
    open.type = 'button';
    open.dataset.url = s.url;
    open.title = pretty(s.url);
    const builtIn = BUILT_IN.find((b) => b.url === s.url);
    if (builtIn && builtIn.icon) open.insertAdjacentHTML('afterbegin', builtIn.icon);
    else open.append(iconNode('img', { src: faviconFor(s.url), host: hostOf(s.url) }));
    open.append(s.name);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'chip-x';
    remove.setAttribute('aria-label', `Remove ${s.name}`);
    remove.title = 'Remove';
    remove.textContent = '×';
    remove.addEventListener('click', () => {
      shortcuts = shortcuts.filter((x) => x !== s);
      saveShortcuts();
      renderShortcuts();
    });
    chip.append(open, remove);
    return chip;
  });
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'chip-add';
  add.textContent = '+ Add';
  add.title = 'Add a site to the home page';
  add.hidden = shortcuts.length >= MAX_SHORTCUTS;
  add.addEventListener('click', () => {
    const form = document.createElement('form');
    form.className = 'chip-form';
    form.innerHTML = '<input placeholder="Site, e.g. github.com" aria-label="Site to add" spellcheck="false"><button type="submit">Add</button>';
    const input = form.querySelector('input');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const url = toUrl(input.value);
      if (!input.value.trim() || url === searchUrl(input.value.trim())) return toast('Enter a site address, like github.com');
      const host = hostOf(url);
      shortcuts = [...shortcuts.filter((x) => x.url !== url), { url, name: host.charAt(0).toUpperCase() + host.slice(1) }].slice(0, MAX_SHORTCUTS);
      saveShortcuts();
      renderShortcuts();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') renderShortcuts();
    });
    input.addEventListener('blur', () => setTimeout(() => form.isConnected && !form.contains(document.activeElement) && renderShortcuts(), 150));
    add.replaceWith(form);
    input.focus();
  });
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'chip-add';
  reset.textContent = 'Reset';
  reset.title = 'Bring back the built-in shortcuts';
  reset.hidden = !load('c02-shortcuts', null);
  reset.addEventListener('click', () => {
    localStorage.removeItem('c02-shortcuts');
    shortcuts = BUILT_IN.map(({ url, name }) => ({ url, name }));
    renderShortcuts();
  });
  nav.replaceChildren(...chips, add, reset);
}
renderShortcuts();
// The chips rise in once, on load; later changes show at once.
setTimeout(() => $('quick').classList.add('settled'), 1500);
$('quick').addEventListener('click', (e) => {
  const button = e.target.closest('button[data-url]');
  if (button) go(button.dataset.url);
});

// ---------------------------------------------------------------- recent sites

function renderRecent() {
  const section = $('recent');
  const grid = $('recentGrid');
  const byHost = new Map();
  for (const v of visits) if (!byHost.has(v.host)) byHost.set(v.host, v);
  const list = [...byHost.values()].slice(0, 8);
  section.hidden = !settings.showRecent || !list.length;
  if (section.hidden) return;
  grid.replaceChildren(
    ...list.map((v) => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'tile';
      tile.title = pretty(v.url);
      const fav = document.createElement('span');
      fav.className = 'fav';
      fav.append(iconNode('img', { src: faviconFor(v.url), host: v.host }));
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = v.title && v.title.length < 40 ? v.title : v.host;
      const remove = document.createElement('span');
      remove.className = 'remove';
      remove.setAttribute('role', 'button');
      remove.setAttribute('aria-label', `Remove ${v.host}`);
      remove.innerHTML = ICONS.close;
      remove.addEventListener('click', (e) => {
        e.stopPropagation();
        visits = visits.filter((x) => x.host !== v.host);
        saveVisits();
        renderRecent();
      });
      tile.append(fav, name, remove);
      tile.addEventListener('click', () => go(v.url));
      return tile;
    })
  );
}

// ---------------------------------------------------------------- panels

const panels = [
  { panel: $('scenePanel'), button: $('sceneBtn') },
  { panel: $('shieldPanel'), button: $('shieldBtn') },
  { panel: $('settingsPanel'), button: $('settingsBtn') },
  { panel: $('extPanel'), button: $('extBtn') },
];
function closePanels() {
  for (const p of panels) {
    p.panel.hidden = true;
    p.button.setAttribute('aria-expanded', 'false');
  }
}
for (const p of panels) {
  p.button.addEventListener('click', () => {
    const open = p.panel.hidden;
    closePanels();
    if (open) {
      p.panel.hidden = false;
      p.button.setAttribute('aria-expanded', 'true');
      if (p.panel.id === 'shieldPanel') refreshShield();
      if (p.panel.id === 'extPanel') renderExtensions();
    }
  });
}
document.addEventListener('pointerdown', (e) => {
  if (panels.some((p) => p.panel.contains(e.target) || p.button.contains(e.target))) return;
  closePanels();
  if (!suggestBox.contains(e.target) && e.target !== address && e.target !== heroInput) hideSuggest();
});

let toastTimer = 0;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2200);
}

// ---------------------------------------------------------------- Shield

let shield = null;
let lastBlocked = 0;
let shieldChanged = false;
async function refreshShield() {
  const page = (active && active.url) || '';
  try {
    const res = await fetch(`/c02/shield?page=${encodeURIComponent(page)}`, { cache: 'no-store' });
    shield = await res.json();
  } catch {
    return;
  }
  renderShield();
}
function renderShield() {
  if (!shield) return;
  const on = shield.ready && shield.enabled && shield.siteEnabled;
  const btn = $('shieldBtn');
  btn.classList.toggle('on', on);
  btn.title = !shield.ready ? 'Shield: loading filter lists' : on ? 'Shield is blocking ads and trackers' : 'Shield is off';
  const count = active && active.url ? shield.blocked : 0;
  const badge = $('shieldCount');
  badge.hidden = !on || !count;
  badge.textContent = count > 99 ? '99+' : String(count);
  if (count > lastBlocked) {
    badge.classList.remove('bump');
    void badge.offsetWidth;
    badge.classList.add('bump');
  }
  lastBlocked = count;
  $('shieldOn').checked = shield.enabled;
  $('shieldOnLabel').textContent = shield.enabled ? 'On' : 'Off';
  $('shieldBlocked').textContent = String(count);
  $('shieldHost').textContent = shield.host ? shield.host.replace(/^www\./, '') : 'this site';
  $('shieldSite').checked = shield.siteEnabled;
  $('shieldSite').disabled = !shield.enabled || !shield.host;
  $('shieldSiteRow').style.opacity = !shield.enabled || !shield.host ? 0.5 : 1;
  $('shieldPanel').classList.toggle('off', !on);
  $('shieldReload').hidden = !(shieldChanged && active && active.url);
}
async function changeShield(change) {
  const page = (active && active.url) || '';
  try {
    const res = await fetch(`/c02/shield?page=${encodeURIComponent(page)}`, { method: 'POST', body: JSON.stringify(change) });
    shield = await res.json();
    shieldChanged = true;
    renderShield();
  } catch {}
}
$('shieldOn').addEventListener('change', (e) => changeShield({ enabled: e.target.checked }));
$('shieldSite').addEventListener('change', (e) => changeShield({ siteEnabled: e.target.checked }));
$('shieldReload').addEventListener('click', () => {
  shieldChanged = false;
  closePanels();
  reload();
});
setInterval(() => {
  if (!document.hidden && document.body.classList.contains('browsing')) refreshShield();
}, 1500);

// ---------------------------------------------------------------- settings panel

function renderSettings() {
  const engines = $('engines');
  engines.replaceChildren(
    ...Object.entries(ENGINES).map(([key, e]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(settings.engine === key));
      b.textContent = e.name;
      b.addEventListener('click', () => {
        settings.engine = key;
        saveSettings();
        renderSettings();
      });
      return b;
    })
  );
  $('showRecent').checked = settings.showRecent;
  $('showSuggest').checked = settings.suggestions;
  $('privFingerprint').checked = privacy.fingerprint;
  $('privCookies').checked = privacy.cookies;
  $('privCache').checked = privacy.cache;
  $('secHttps').checked = security.httpsOnly;
  $('secPermissions').checked = security.permissions;
  $('secCleanLinks').checked = security.cleanLinks;
  $('secDownloads').checked = security.downloads;
  $('secRedirects').checked = security.redirects;
  renderPermissionSites();
  $('minimalMode').checked = minimalOn();
  $('minimalMode').disabled = settings.optimized === true;
  $('optimizedMode').checked = settings.optimized === true;
}
for (const [id, group, key, on, off] of [
  ['privFingerprint', 'privacy', 'fingerprint', 'Fingerprint blocking on', 'Fingerprint blocking off'],
  ['privCookies', 'privacy', 'cookies', 'Cookies allowed', 'Cookies blocked and cleared'],
  ['privCache', 'privacy', 'cache', 'Site caching on', 'Site caching off'],
  ['secHttps', 'security', 'httpsOnly', 'HTTPS-only on', 'HTTPS-only off'],
  ['secPermissions', 'security', 'permissions', 'Permissions blocked', 'Sites can ask for permissions'],
  ['secCleanLinks', 'security', 'cleanLinks', 'Link tracking removed', 'Link tracking kept'],
  ['secDownloads', 'security', 'downloads', 'Download warnings on', 'Download warnings off'],
  ['secRedirects', 'security', 'redirects', 'C02 asks before sites redirect you', 'Sites can redirect you'],
]) {
  $(id).addEventListener('change', async (e) => {
    const values = group === 'privacy' ? privacy : security;
    values[key] = e.target.checked;
    store(`c02-${group}`, values);
    await (group === 'privacy' ? sendPrivacy() : sendSecurity());
    // Pages carry the settings they loaded with, so reload open tabs.
    for (const tab of tabs) if (tab.frame && tab.url) tab.frame.src = C02.encode(tab.url);
    toast(e.target.checked ? on : off);
  });
}
// The look follows Minimal and Optimized mode; the background scene only draws when it shows.
function applyLook() {
  document.documentElement.classList.toggle('minimal', minimalOn());
  document.documentElement.classList.toggle('optimized', settings.optimized === true);
  updateScene();
}
function updateScene() {
  C02Scenes.setPaused(minimalOn() || document.hidden || document.body.classList.contains('browsing'));
}
new MutationObserver(updateScene).observe(document.body, { attributes: true, attributeFilter: ['class'] });
document.addEventListener('visibilitychange', updateScene);
$('minimalMode').addEventListener('change', (e) => {
  settings.minimal = e.target.checked;
  saveSettings();
  applyLook();
  toast(settings.minimal ? 'Minimal mode on' : 'Minimal mode off');
});
$('optimizedMode').addEventListener('change', (e) => {
  settings.optimized = e.target.checked;
  saveSettings();
  applyLook();
  renderSettings();
  if (!settings.optimized) for (const tab of tabs) tab.asleep && renderTab(tab);
  toast(settings.optimized ? 'Optimized mode on' : 'Optimized mode off');
});
$('showRecent').addEventListener('change', (e) => {
  settings.showRecent = e.target.checked;
  saveSettings();
  renderRecent();
});
$('showSuggest').addEventListener('change', (e) => {
  settings.suggestions = e.target.checked;
  saveSettings();
});
// Clear site data: everything proxied sites stored, here and on the C02 server. C02's own
// settings, history and extensions stay. The first click asks, the second one clears.
let clearArmed = 0;
$('clearSiteData').addEventListener('click', async () => {
  const button = $('clearSiteData');
  if (!clearArmed) {
    button.textContent = 'Click again to sign out of sites and erase their data';
    clearArmed = setTimeout(() => {
      clearArmed = 0;
      button.textContent = 'Clear site data';
    }, 4000);
    return;
  }
  clearTimeout(clearArmed);
  clearArmed = 0;
  button.textContent = 'Clearing…';
  // Pages hold their databases open, so unload them first.
  for (const tab of tabs) if (tab.frame) tab.frame.src = 'about:blank';
  await new Promise((r) => setTimeout(r, 300));
  let ok = true;
  try {
    const res = await fetch('/c02/clear', { method: 'POST', cache: 'no-store' });
    ok = res.ok;
  } catch {
    ok = false;
  }
  // Sites' storage is kept under "c02:<site>:" keys and database names (C02's own use "c02-").
  for (const area of [localStorage, sessionStorage]) {
    for (const key of Object.keys(area)) if (key.startsWith('c02:')) area.removeItem(key);
  }
  try {
    if (indexedDB.databases) for (const db of await indexedDB.databases()) if (db.name && db.name.startsWith('c02:')) indexedDB.deleteDatabase(db.name);
  } catch {}
  try {
    if (window.caches) for (const key of await caches.keys()) await caches.delete(key);
  } catch {}
  for (const tab of tabs) if (tab.frame && tab.url) tab.frame.src = C02.encode(tab.url);
  button.textContent = 'Clear site data';
  toast(ok ? 'Site data cleared' : 'Cleared here, but the C02 server didn\'t answer');
});
$('clearHistory').addEventListener('click', () => {
  visits = [];
  saveVisits();
  renderRecent();
  toast('History cleared');
});

// ---------------------------------------------------------------- camera and mic per site

// Sites that need camera and mic. C02 offers to allow them as soon as you open one; any
// other site gets the same offer when it asks for camera, mic, screen or location.
const CALL_SITES = /(^|\.)(meet\.google\.com|discord\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|whereby\.com|meet\.jit\.si|webex\.com)$/;
const permAsked = new Set(); // hosts already asked about this session

// One bar for everything a site asks for. A newer question replaces an older one, and the
// older one counts as "no".
let asking = null;
const bold = (text) => {
  const b = document.createElement('b');
  b.textContent = text;
  return b;
};
function askUser({ kind, text, yes, no, onYes, onNo }) {
  if (asking && asking.onNo) asking.onNo();
  asking = { onYes, onNo, key: kind };
  $('permBar').dataset.kind = kind;
  $('permText').replaceChildren(...text);
  $('permAllow').textContent = yes;
  $('permDismiss').textContent = no;
  $('permBar').hidden = false;
}
function answer(yes) {
  const current = asking;
  asking = null;
  $('permBar').hidden = true;
  if (current) (yes ? current.onYes : current.onNo)?.();
}

const WANTS = {
  camera: 'your camera',
  microphone: 'your microphone',
  'camera and microphone': 'your camera and microphone',
  screen: 'to share your screen',
  location: 'your location',
  notifications: 'to send you notifications',
  clipboard: 'to read your clipboard',
};
function askPermissions(tab, host, what) {
  if (!security.permissions || !host || security.permissionSites.includes(host) || permAsked.has(host)) return;
  permAsked.add(host);
  askUser({
    kind: 'permission',
    text: [bold(host), ` wants ${WANTS[what] || 'a permission'}, but C02 blocks it. Turn off blocking for this site?`],
    yes: 'Allow on this site',
    no: 'Keep blocked',
    onYes: () => allowPermissions(tab, host),
  });
}
function checkCallSite(tab, url) {
  try {
    const host = new URL(url).hostname;
    if (CALL_SITES.test(host)) askPermissions(tab, host, 'camera and microphone');
  } catch {}
}
async function setPermissionSites(sites) {
  security.permissionSites = sites;
  store('c02-security', security);
  await sendSecurity();
  renderPermissionSites();
}
async function allowPermissions(tab, host) {
  await setPermissionSites([...new Set([...security.permissionSites, host])]);
  // The page carries its permission settings, so load it again.
  if (tab && tab.frame && tab.url) tab.frame.src = C02.encode(tab.url);
  toast(`Allowed on ${host}. Your browser will ask you next.`);
}
$('permAllow').addEventListener('click', () => answer(true));
$('permDismiss').addEventListener('click', () => answer(false));

// A page tried to send you to another site without a click. It waits until you answer.
const redirectsRefused = new Set(); // "from>to" pairs you said no to this session
function askRedirect(tab, source, from, url, id) {
  let to;
  try {
    to = new URL(url).hostname;
  } catch {
    return;
  }
  const pair = `${from}>${to}`;
  if (redirectsRefused.has(pair) || (asking && asking.key === pair)) return;
  askUser({
    kind: 'redirect',
    text: [bold(from), ' wants to send you to ', bold(to), '. Go there?'],
    yes: `Go to ${to}`,
    no: 'Stay here',
    onYes: () => {
      try {
        source.postMessage({ c02: 'redirect-go', id }, location.origin);
      } catch {
        if (tab.frame) tab.frame.src = C02.encode(url);
      }
    },
    onNo: () => redirectsRefused.add(pair),
  });
  asking.key = pair;
}

// The page runtime posts {c02: 'permission'} when a blocked site asks. The host comes from the
// window that sent it, never from the message, so a site can only ask for itself.
addEventListener('message', (e) => {
  const type = e.data && e.data.c02;
  if (e.origin !== location.origin || (type !== 'permission' && type !== 'redirect') || !e.source) return;
  let tab = null;
  let host = '';
  try {
    for (let w = e.source, i = 0; w && w !== window && i < 20; w = w.parent, i++) {
      tab = tabs.find((t) => t.frame && t.frame.contentWindow === w) || tab;
    }
    host = new URL(C02.decodeURL(e.source.location.href)).hostname;
  } catch {
    return;
  }
  if (!tab) return;
  if (type === 'redirect') askRedirect(tab, e.source, host, String(e.data.url || ''), e.data.id);
  else askPermissions(tab, host, String(e.data.what || '').slice(0, 40));
});

function renderPermissionSites() {
  const box = $('permSites');
  box.hidden = !security.permissionSites.length;
  const title = document.createElement('p');
  title.className = 'hint';
  title.textContent = 'Allowed to use camera, mic and location:';
  box.replaceChildren(
    title,
    ...security.permissionSites.map((host) => {
      const row = document.createElement('div');
      row.className = 'row';
      const name = document.createElement('span');
      name.textContent = host;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn ghost sm';
      remove.textContent = 'Remove';
      remove.addEventListener('click', async () => {
        permAsked.delete(host);
        await setPermissionSites(security.permissionSites.filter((h) => h !== host));
        for (const tab of tabs) {
          try {
            if (tab.frame && tab.url && new URL(tab.url).hostname === host) tab.frame.src = C02.encode(tab.url);
          } catch {}
        }
        toast(`Camera and mic blocked on ${host}`);
      });
      row.append(name, remove);
      return row;
    })
  );
}

// ---------------------------------------------------------------- extensions

// Extensions live in the engine (saved on the server); the store's code is in /store.js.
const STORE = window.C02_STORE || [];
let extensions = [];
let extView = 'store';
let extEditing = null; // id of the extension in the form, when editing
let extKind = 'js';
let extFromUrl = '';

const storeEntry = (item, enabled = true) => ({
  id: item.id,
  name: item.name,
  description: item.description,
  version: item.version,
  source: 'store',
  match: item.match,
  runAt: item.runAt,
  noframes: Boolean(item.noframes),
  js: item.js || '',
  css: item.css || '',
  enabled,
});

async function saveExtensions(next, { message, reload = true } = {}) {
  let res;
  try {
    res = await fetch('/c02/extensions', { method: 'POST', body: JSON.stringify(next), cache: 'no-store' });
  } catch {
    res = null;
  }
  if (!res || !res.ok) {
    toast(res ? (await res.text()) || "Couldn't save extensions" : "Couldn't reach the C02 server");
    return false;
  }
  extensions = await res.json();
  renderExtensions();
  // Pages get their extensions when they load, so load open tabs again.
  if (reload) for (const tab of tabs) if (tab.frame && tab.url) tab.frame.src = C02.encode(tab.url);
  if (message) toast(message);
  return true;
}

// Store extensions follow the store: a new version here replaces the installed one.
const extensionsReady = fetch('/c02/extensions', { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : []))
  .then(async (list) => {
    extensions = list;
    let changed = false;
    const next = list.map((ext) => {
      const item = ext.source === 'store' && STORE.find((i) => i.id === ext.id);
      if (!item || item.version === ext.version) return ext;
      changed = true;
      return storeEntry(item, ext.enabled);
    });
    if (changed) await saveExtensions(next, { reload: false });
    renderExtensions();
  })
  .catch(() => {});

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const sitesText = (ext) => (!ext.match.length || ext.match.some((m) => m === '*' || m === '<all_urls>' || m === '*://*/*') ? 'All sites' : ext.match.join(', '));

function renderExtensions() {
  $('extCount').textContent = extensions.length ? `(${extensions.length})` : '';
  for (const b of $('extTabs').children) b.setAttribute('aria-checked', String(b.dataset.view === extView));
  $('extStore').hidden = extView !== 'store';
  $('extSearch').hidden = extView !== 'store';
  $('extSearch').placeholder = `Search ${STORE.length} extensions`;
  const query = $('extSearch').value.trim().toLowerCase();
  const shown = STORE.filter((item) => !query || [item.name, item.description, ...(item.tags || [])].join(' ').toLowerCase().includes(query));
  $('extInstalled').hidden = extView !== 'installed';
  $('extOwn').hidden = extView !== 'own';

  $('extStore').replaceChildren(
    ...(shown.length ? [] : [el('p', 'hint', 'No extensions match that.')]),
    ...shown.map((item) => {
      const installed = extensions.some((e) => e.id === item.id);
      const card = el('div', 'ext-card');
      const head = el('div', 'ext-head');
      head.append(el('b', '', item.name));
      for (const tag of item.tags || []) head.append(el('span', 'ext-tag', tag));
      const add = el('button', installed ? 'btn ghost sm' : 'btn sm', installed ? 'Remove' : 'Add');
      add.type = 'button';
      add.addEventListener('click', () =>
        installed
          ? saveExtensions(extensions.filter((e) => e.id !== item.id), { message: `Removed ${item.name}` })
          : saveExtensions([...extensions, storeEntry(item)], { message: `Added ${item.name}` })
      );
      head.append(add);
      card.append(head, el('p', 'ext-desc', item.description));
      return card;
    })
  );

  const installed = extensions.map((ext) => {
    const card = el('div', 'ext-card');
    const head = el('div', 'ext-head');
    head.append(el('b', '', ext.name));
    head.append(el('span', 'ext-tag', ext.source === 'store' ? 'Store' : ext.source === 'url' ? 'From a link' : 'Your own'));
    const toggle = el('label', 'toggle');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = ext.enabled;
    box.setAttribute('aria-label', `${ext.name} on`);
    box.addEventListener('change', () =>
      saveExtensions(extensions.map((e) => (e.id === ext.id ? { ...e, enabled: box.checked } : e)), {
        message: `${ext.name} ${box.checked ? 'on' : 'off'}`,
      })
    );
    toggle.append(box, el('span'));
    head.append(toggle);
    card.append(head, el('p', 'ext-desc', `Runs on: ${sitesText(ext)}`));
    const code = document.createElement('details');
    code.append(el('summary', '', 'Code'), el('pre', 'ext-code', (ext.js || ext.css).slice(0, 20000)));
    card.append(code);
    const actions = el('div', 'ext-actions');
    if (ext.source !== 'store') {
      const edit = el('button', 'btn ghost sm', 'Edit');
      edit.type = 'button';
      edit.addEventListener('click', () => editExtension(ext));
      actions.append(edit);
    }
    const remove = el('button', 'btn ghost sm', 'Remove');
    remove.type = 'button';
    remove.addEventListener('click', () => saveExtensions(extensions.filter((e) => e.id !== ext.id), { message: `Removed ${ext.name}` }));
    actions.append(remove);
    card.append(actions);
    return card;
  });
  $('extInstalled').replaceChildren(...(installed.length ? installed : [el('p', 'hint', 'No extensions yet. Add one from the Store or bring your own.')]));
}

$('extSearch').addEventListener('input', () => renderExtensions());
for (const b of $('extTabs').children) {
  b.addEventListener('click', () => {
    extView = b.dataset.view;
    renderExtensions();
  });
}
function setKind(kind) {
  extKind = kind;
  for (const b of $('extKind').children) b.setAttribute('aria-checked', String(b.dataset.kind === kind));
}
for (const b of $('extKind').children) b.addEventListener('click', () => setKind(b.dataset.kind));

// Fills empty fields from a userscript header (// ==UserScript== ... @name, @match, @include).
function fillFromHeader(code) {
  const block = /\/\/\s*==UserScript==([\s\S]*?)\/\/\s*==\/UserScript==/.exec(code);
  if (!block) return;
  setKind('js');
  const lines = block[1].split('\n');
  const values = (key) => lines.map((l) => new RegExp(`^\\s*//\\s*@${key}\\s+(.+?)\\s*$`).exec(l)).filter(Boolean).map((m) => m[1]);
  if (!$('extName').value) $('extName').value = values('name')[0] || '';
  if (!$('extMatch').value) $('extMatch').value = [...values('match'), ...values('include')].join('\n');
}
function resetForm() {
  extEditing = null;
  extFromUrl = '';
  $('extOwn').reset();
  setKind('js');
  $('extSave').textContent = 'Add extension';
  $('extCancel').hidden = true;
}
function editExtension(ext) {
  resetForm();
  extEditing = ext.id;
  extFromUrl = ext.url || '';
  $('extName').value = ext.name;
  $('extMatch').value = ext.match.join('\n');
  setKind(ext.css && !ext.js ? 'css' : 'js');
  $('extCode').value = ext.js || ext.css;
  $('extSave').textContent = 'Save changes';
  $('extCancel').hidden = false;
  extView = 'own';
  renderExtensions();
}
$('extCancel').addEventListener('click', () => {
  resetForm();
  extView = 'installed';
  renderExtensions();
});
$('extCode').addEventListener('input', () => fillFromHeader($('extCode').value));
$('extFile').addEventListener('change', async () => {
  const file = $('extFile').files[0];
  if (!file) return;
  if (file.size > 512 * 1024) return toast('That file is too big (512 KB at most)');
  $('extCode').value = await file.text();
  setKind(/\.css$/i.test(file.name) ? 'css' : 'js');
  if (!$('extName').value) $('extName').value = file.name.replace(/(\.user)?\.(js|css)$/i, '');
  fillFromHeader($('extCode').value);
  extFromUrl = '';
  $('extFile').value = '';
});
// Links load through C02 itself (the shell may only talk to its own server).
$('extFetch').addEventListener('click', async () => {
  let url;
  try {
    url = new URL($('extUrl').value.trim());
    if (!/^https?:$/.test(url.protocol)) throw new Error();
  } catch {
    return toast('Enter a full http:// or https:// link');
  }
  try {
    const res = await fetch(C02.encode(url.href), { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const code = await res.text();
    if (code.length > 512 * 1024) return toast('That file is too big (512 KB at most)');
    $('extCode').value = code;
    setKind(/\.css($|\?)/i.test(url.pathname) ? 'css' : 'js');
    if (!$('extName').value) $('extName').value = decodeURIComponent(url.pathname.split('/').pop()).replace(/(\.user)?\.(js|css)$/i, '');
    fillFromHeader(code);
    extFromUrl = url.href;
    toast('Loaded. Read the code before you add it.');
  } catch (err) {
    toast(`Couldn't load that link (${err.message || 'error'})`);
  }
});
$('extOwn').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('extCode').value;
  if (!code.trim()) return toast('Add some code first');
  if (code.length > 512 * 1024) return toast('That code is too big (512 KB at most)');
  const hasHeader = /\/\/\s*==UserScript==/.test(code);
  let match = $('extMatch').value.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!match.length && !hasHeader) match = ['*'];
  const old = extensions.find((x) => x.id === extEditing);
  const ext = {
    id: extEditing || `user-${Date.now().toString(36)}`,
    name: $('extName').value.trim(),
    source: extFromUrl ? 'url' : 'user',
    url: extFromUrl,
    match,
    js: extKind === 'js' ? code : '',
    css: extKind === 'css' ? code : '',
    enabled: old ? old.enabled : true,
  };
  const next = old ? extensions.map((x) => (x.id === old.id ? ext : x)) : [...extensions, ext];
  if (await saveExtensions(next, { message: old ? 'Extension saved' : 'Extension added' })) {
    resetForm();
    extView = 'installed';
    renderExtensions();
  }
});

// ---------------------------------------------------------------- backgrounds

const sceneGrid = $('sceneGrid');
const autoCycle = $('autoCycle');
const gradient = (s) => `linear-gradient(120deg, ${s.swatch[0]}, ${s.swatch[1]} 55%, ${s.swatch[2]})`;
C02Scenes.list.forEach((scene, i) => {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'scene-card';
  card.innerHTML = `<span class="thumb"></span><span class="key">${i + 1}</span><span class="label"></span>`;
  card.querySelector('.thumb').style.backgroundImage = gradient(scene);
  card.querySelector('.label').textContent = scene.name;
  card.addEventListener('click', () => C02Scenes.set(i));
  sceneGrid.appendChild(card);
});
function renderScene(i) {
  const scene = C02Scenes.list[i];
  $('sceneName').textContent = scene.name;
  $('sceneSwatch').style.backgroundImage = gradient(scene);
  [...sceneGrid.children].forEach((card, k) => card.setAttribute('aria-pressed', String(k === i)));
  autoCycle.checked = C02Scenes.auto;
}
C02Scenes.onChange(renderScene);
renderScene(C02Scenes.index);
$('scenePrev').addEventListener('click', () => C02Scenes.prev());
$('sceneNext').addEventListener('click', () => C02Scenes.next());
autoCycle.addEventListener('change', () => C02Scenes.setAuto(autoCycle.checked));

// ---------------------------------------------------------------- keyboard

// Browser-style shortcuts use Alt because browsers reserve Ctrl+T/W/Tab.
// Also attached inside each tab's page so they work while it has focus.
function onKey(e) {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  const act = (fn) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };
  if (k === 't') act(() => createTab());
  else if (k === 'w') act(() => active && closeTab(active));
  else if (k === 'r') act(reload);
  else if (e.key === 'ArrowLeft') act(back);
  else if (e.key === 'ArrowRight') act(forward);
  else if (k === 'd' || k === 'l') act(() => address.focus());
  else if (/^[1-9]$/.test(e.key)) {
    const t = e.key === '9' ? tabs[tabs.length - 1] : tabs[Number(e.key) - 1];
    if (t) act(() => activate(t));
  }
}
document.addEventListener('keydown', onKey, true);
document.addEventListener('keydown', (e) => {
  const typing = e.target instanceof HTMLInputElement;
  if (e.key === 'Escape') {
    closePanels();
    hideSuggest();
    if (typing) e.target.blur();
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const browsing = document.body.classList.contains('browsing');
  if (e.key === '/') {
    e.preventDefault();
    (browsing ? address : heroInput).focus();
  } else if (!browsing && /^[1-9]$/.test(e.key) && Number(e.key) <= C02Scenes.list.length) {
    C02Scenes.set(Number(e.key) - 1);
  } else if (!browsing && e.key === '[') {
    C02Scenes.prev();
  } else if (!browsing && e.key === ']') {
    C02Scenes.next();
  }
});

// ---------------------------------------------------------------- ping

async function ping() {
  const el = $('ping');
  const pill = el.parentElement;
  const start = performance.now();
  try {
    await fetch(`/ping?${Date.now()}`, { cache: 'no-store' });
    const ms = Math.round(performance.now() - start);
    el.textContent = `${ms} ms`;
    $('pingFoot').textContent = `${ms} ms`;
    pill.classList.toggle('slow', ms > 150);
    pill.classList.remove('down');
  } catch {
    el.textContent = 'offline';
    $('pingFoot').textContent = 'offline';
    pill.classList.add('down');
  }
}
ping();
setInterval(ping, 5000);

// ---------------------------------------------------------------- service worker

// Catches requests that slip past rewriting. Pages still load without it.
(async () => {
  if (!navigator.serviceWorker) return;
  try {
    for (const old of await navigator.serviceWorker.getRegistrations()) {
      if (!old.scope.endsWith('/~/')) await old.unregister(); // leftovers from older C02 versions
    }
    await navigator.serviceWorker.register('/c02/sw.js', { scope: '/~/' });
  } catch (err) {
    console.warn('C02 service worker unavailable', err);
  }
})();

// ---------------------------------------------------------------- start

renderSettings();
renderRecent();
const session = (() => {
  try {
    return JSON.parse(sessionStorage.getItem('c02-session'));
  } catch {
    return null;
  }
})();
// Tabs open once the engine has your privacy and security settings.
settingsReady.then(() => {
  if (session && Array.isArray(session.tabs) && session.tabs.length) {
    session.tabs.forEach((url) => createTab(url, { activate: false, lazy: true }));
    activate(tabs[session.active] || tabs[0]);
  } else {
    createTab();
  }
  // Open a site straight away with /?url=youtube.com
  const startUrl = new URLSearchParams(location.search).get('url');
  if (startUrl) {
    history.replaceState(null, '', '/');
    createTab(startUrl);
  }
});
refreshShield();
