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
const minimalOn = () => (typeof settings.minimal === 'boolean' ? settings.minimal : reducedMotion);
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
  const tab = { id: ++seq, url: null, pending: null, title: 'New tab', icon: null, loading: false, frame: null, el: null };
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
  tab.el.title = tab.url ? `${tab.title}\n${pretty(tab.url)}` : tab.title;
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

// Follow what each tab's page does on its own: navigation, title, icon.
setInterval(() => {
  for (const tab of tabs) {
    if (!tab.frame) continue;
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
$('quick').addEventListener('click', (e) => {
  const url = e.target.closest('button')?.dataset.url;
  if (url) go(url);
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
$('minimalMode').addEventListener('change', (e) => {
  settings.minimal = e.target.checked;
  saveSettings();
  document.documentElement.classList.toggle('minimal', settings.minimal);
  C02Scenes.setPaused(settings.minimal);
  toast(settings.minimal ? 'Minimal mode on' : 'Minimal mode off');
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
