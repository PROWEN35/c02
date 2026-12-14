// The C02 extension store: small userscripts and userstyles written for C02, with their code
// right here to read. Each runs only on the sites in `match`. Bump `version` when the code
// changes; C02 updates installed store extensions to the version here. `tags` group them in the
// store (Reading, Video, YouTube, Accessibility, Comfort, Saves CPU).
window.C02_STORE = [
  // ---------------------------------------------------------------- reading
  {
    id: 'reader-view',
    name: 'Reader view',
    description: 'Adds a Reader button to articles: just the text and pictures, in large, calm type, with the reading time. Esc closes it.',
    tags: ['Reading'],
    version: '1.2',
    match: ['*'],
    runAt: 'document-idle',
    noframes: true,
    js: String.raw`
const MIN_TEXT = 1500;
const textOf = (el) => [...el.querySelectorAll('p')].reduce((n, p) => n + p.textContent.trim().length, 0);
// The article: of the containers holding most of the page's paragraph text, the tightest one
// (least other text), so menus and sidebars around it are left out.
function findArticle() {
  const candidates = new Set(document.querySelectorAll('article, main, [role="main"], #mw-content-text, .mw-parser-output, .post-content, .entry-content, .article-body, #content'));
  for (const p of document.querySelectorAll('p')) if (p.textContent.trim().length >= 40) candidates.add(p.parentElement);
  const scored = [...candidates].map((el) => ({ el, text: textOf(el), all: el.textContent.length || 1 }));
  const top = Math.max(0, ...scored.map((c) => c.text));
  if (top < MIN_TEXT) return null;
  return scored.filter((c) => c.text >= top * 0.8).sort((a, b) => b.text / b.all - a.text / a.all)[0].el;
}
const NOISE = 'script, style, noscript, iframe, form, button, input, select, textarea, svg, canvas, video, audio, nav, aside, footer, [role="navigation"], [aria-hidden="true"], [hidden], #toc, .toc, .mw-portlet, .vector-menu, .interlanguage-link, .mw-jump-link, .infobox, .navbox, .metadata, .mw-editsection, .reference, .reflist, .hatnote, .noprint, .sidebar, .ad, .ads, .advert, .share, .social, .newsletter, .related, .comments';
const KEEP_ATTRS = { A: ['href'], IMG: ['src', 'srcset', 'alt', 'width', 'height'], SOURCE: ['srcset', 'type', 'media'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'] };
function clean(source) {
  const copy = source.cloneNode(true);
  copy.querySelectorAll(NOISE).forEach((el) => el.remove());
  for (const el of copy.querySelectorAll('*')) {
    const keep = KEEP_ATTRS[el.tagName] || [];
    if (el.tagName === 'IMG' && (!el.getAttribute('src') || el.getAttribute('src').startsWith('data:'))) {
      const lazy = el.getAttribute('data-src') || el.getAttribute('data-lazy-src');
      if (lazy) el.src = lazy;
    }
    for (const attr of [...el.attributes]) if (!keep.includes(attr.name)) el.removeAttribute(attr.name);
  }
  return copy;
}
const STYLE = ':host{all:initial}' +
  '.page{position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#141416;color:#e7e4de;font:20px/1.7 Georgia,"Iowan Old Style",serif}' +
  '.text{max-width:680px;margin:0 auto;padding:56px 24px 96px;overflow-wrap:anywhere}' +
  'h1{font-size:34px;line-height:1.2;margin:0 0 8px}.meta{margin:0 0 28px;font:14px system-ui,sans-serif;color:#9a978f}h2,h3,h4{line-height:1.3;margin:1.6em 0 .5em}' +
  'p,li{margin:0 0 1em}a{color:#9fc1ff}img{max-width:100%;height:auto;border-radius:6px}' +
  'figure{margin:1.5em 0}figcaption{font-size:15px;color:#9a978f}blockquote{margin:1em 0;padding-left:1em;border-left:3px solid #444}' +
  'pre{overflow:auto;font-size:15px;background:#1d1d21;padding:12px;border-radius:6px}table{display:block;max-width:100%;overflow:auto;border-collapse:collapse;font-size:16px}td,th{border:1px solid #333;padding:4px 8px}' +
  '.close{position:fixed;top:14px;right:18px;font:600 14px system-ui,sans-serif;color:#e7e4de;background:#2a2a30;border:0;border-radius:8px;padding:8px 12px;cursor:pointer}' +
  '.open{position:fixed;right:18px;bottom:18px;z-index:2147483646;font:600 13px system-ui,sans-serif;color:#fff;background:rgba(20,20,24,.85);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:8px 14px;cursor:pointer;opacity:.75}' +
  '.open:hover{opacity:1}';
const article = findArticle();
if (article) {
  const host = document.createElement('c02-reader');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = '<style>' + STYLE + '</style><button class="open" type="button">Reader</button>';
  document.documentElement.appendChild(host);
  let page = null;
  const close = () => {
    if (!page) return;
    page.remove();
    page = null;
    document.documentElement.style.overflow = '';
  };
  root.querySelector('.open').addEventListener('click', () => {
    page = document.createElement('div');
    page.className = 'page';
    page.innerHTML = '<button class="close" type="button">Close (Esc)</button><div class="text"><h1></h1><p class="meta"></p></div>';
    const heading = article.querySelector('h1') || document.querySelector('h1');
    page.querySelector('h1').textContent = (heading && heading.textContent.trim()) || document.title;
    const body = clean(article);
    const repeated = body.querySelector('h1');
    if (repeated) repeated.remove();
    const words = body.textContent.split(/\s+/).filter(Boolean).length;
    page.querySelector('.meta').textContent = Math.max(1, Math.round(words / 230)) + ' min read · ' + location.hostname;
    page.querySelector('.text').append(...body.childNodes);
    page.querySelector('.close').addEventListener('click', close);
    root.append(page);
    document.documentElement.style.overflow = 'hidden';
  });
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && page) close();
  }, true);
}`,
  },
  {
    id: 'reading-progress',
    name: 'Reading progress bar',
    description: 'A thin bar at the top of long pages shows how far you have read.',
    tags: ['Reading'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-end',
    noframes: true,
    js: String.raw`
const bar = document.createElement('div');
bar.style.cssText = 'position:fixed;top:0;left:0;height:3px;width:0;z-index:2147483647;background:#8f7bff;pointer-events:none;transition:width .1s linear';
document.documentElement.appendChild(bar);
let queued = false;
const update = () => {
  queued = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  bar.style.width = max > innerHeight ? Math.min(100, (scrollY / max) * 100) + '%' : '0';
};
const later = () => {
  if (!queued) {
    queued = true;
    requestAnimationFrame(update);
  }
};
addEventListener('scroll', later, { passive: true });
addEventListener('resize', later);
update();`,
  },
  {
    id: 'back-to-top',
    name: 'Back to top button',
    description: 'A small button appears once you scroll down a long page and takes you back to the top.',
    tags: ['Reading'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-end',
    noframes: true,
    js: String.raw`
const host = document.createElement('c02-top');
const root = host.attachShadow({ mode: 'closed' });
root.innerHTML =
  '<style>button{position:fixed;left:18px;bottom:18px;z-index:2147483646;width:40px;height:40px;border-radius:50%;border:1px solid rgba(255,255,255,.18);background:rgba(20,20,24,.85);color:#fff;font:600 18px system-ui,sans-serif;cursor:pointer;opacity:0;pointer-events:none;transition:opacity .2s}button.show{opacity:.8;pointer-events:auto}button:hover{opacity:1}</style>' +
  '<button type="button" title="Back to top" aria-label="Back to top">↑</button>';
document.documentElement.appendChild(host);
const button = root.querySelector('button');
button.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
addEventListener('scroll', () => button.classList.toggle('show', scrollY > innerHeight * 2), { passive: true });`,
  },
  {
    id: 'allow-copy',
    name: 'Allow copy and right-click',
    description: 'Undoes sites that stop you selecting text, copying it or right-clicking. Text boxes, editors and games keep their own menus.',
    tags: ['Reading'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-start',
    js: String.raw`
GM_addStyle('body *{-webkit-user-select:text!important;user-select:text!important}input,textarea,[contenteditable]{-webkit-user-select:auto!important;user-select:auto!important}');
// Runs first and keeps the page's own blockers from seeing these events. Editable areas,
// canvases (games) and video players are left to the page.
const own = (t) => t && t.closest && t.closest('input, textarea, [contenteditable], canvas, video');
for (const type of ['copy', 'contextmenu', 'selectstart']) {
  addEventListener(type, (e) => {
    if (!own(e.target)) e.stopImmediatePropagation();
  }, true);
}`,
  },

  // ---------------------------------------------------------------- comfort and accessibility
  {
    id: 'dark-everywhere',
    name: 'Dark mode everywhere',
    description: 'Turns light sites dark. Sites that are already dark are left alone.',
    tags: ['Comfort'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-end',
    noframes: true,
    js: String.raw`
const luminance = (el) => {
  const m = getComputedStyle(el).backgroundColor.match(/[\d.]+/g);
  if (!m || (m[3] !== undefined && Number(m[3]) < 0.1)) return null;
  return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
};
const light = luminance(document.body) ?? luminance(document.documentElement) ?? 255;
if (light > 140) {
  GM_addStyle(
    'html{filter:invert(1) hue-rotate(180deg)!important;background:#fff!important}' +
      'img,video,picture,canvas,iframe,embed,object,svg image,[style*="background-image"]{filter:invert(1) hue-rotate(180deg)!important}'
  );
}`,
  },
  {
    id: 'night-light',
    name: 'Night light',
    description: 'Tints every page warmer, with less blue light, for reading in the evening.',
    tags: ['Comfort'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-start',
    noframes: true,
    css: String.raw`
html::after { content: ''; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; background: rgba(255, 150, 40, 0.14); mix-blend-mode: multiply; }`,
  },
  {
    id: 'larger-text',
    name: 'Larger text',
    description: 'Shows every site at 115% size. Turn it off for games if clicks land in the wrong place.',
    tags: ['Accessibility'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-start',
    noframes: true,
    css: String.raw`
html { zoom: 1.15 !important; }`,
  },
  {
    id: 'easy-read-font',
    name: 'Easy-read font',
    description: 'Article text in a clear, wide font with more space between lines and words. Icons are left alone.',
    tags: ['Accessibility'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-start',
    css: String.raw`
p, li, dd, dt, td, th, blockquote, figcaption, label, article, h1, h2, h3, h4, h5, h6 {
  font-family: Verdana, "Atkinson Hyperlegible", "Noto Sans", Roboto, system-ui, sans-serif !important;
  letter-spacing: 0.02em !important;
  word-spacing: 0.08em !important;
}
p, li, dd, blockquote { line-height: 1.7 !important; }`,
  },
  {
    id: 'no-cookie-banners',
    name: 'Hide cookie banners',
    description: 'Hides the consent pop-ups of the common cookie banner services and unlocks scrolling.',
    tags: ['Comfort'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-start',
    css: String.raw`
#onetrust-consent-sdk { display: none !important; }
#CybotCookiebotDialog, #CybotCookiebotDialogBodyUnderlay { display: none !important; }
.qc-cmp2-container, #qc-cmp2-container { display: none !important; }
.fc-consent-root { display: none !important; }
#didomi-host { display: none !important; }
#usercentrics-root { display: none !important; }
#truste-consent-track, .truste_box_overlay, .truste_overlay { display: none !important; }
[id^="sp_message_container"] { display: none !important; }
.cc-window, .cc-banner { display: none !important; }
#cookie-law-info-bar, .cli-modal-backdrop { display: none !important; }
.cky-consent-container, .cky-overlay { display: none !important; }
#cmpbox, #cmpbox2 { display: none !important; }
#cookiescript_injected { display: none !important; }
.osano-cm-window { display: none !important; }
html.didomi-popup-open, body.didomi-popup-open, html.sp-message-open, body.sp-message-open { overflow: auto !important; }`,
  },

  // ---------------------------------------------------------------- video and sound
  {
    id: 'video-speed',
    name: 'Video speed keys',
    description: 'S slows down, D speeds up, R resets any video. Shows the speed for a moment.',
    tags: ['Video'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-end',
    js: String.raw`
const badge = document.createElement('div');
badge.style.cssText = 'position:fixed;top:16px;left:16px;z-index:2147483647;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.75);color:#fff;font:600 14px system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .2s';
document.documentElement.appendChild(badge);
let hideTimer = 0;
const show = (rate) => {
  badge.textContent = rate.toFixed(2).replace(/\.?0+$/, '') + 'x';
  badge.style.opacity = '1';
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => (badge.style.opacity = '0'), 900);
};
addEventListener('keydown', (e) => {
  const t = e.target;
  if (e.ctrlKey || e.metaKey || e.altKey || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))) return;
  const key = e.key.toLowerCase();
  if (key !== 's' && key !== 'd' && key !== 'r') return;
  const videos = [...document.querySelectorAll('video')].filter((v) => v.readyState > 0);
  if (!videos.length) return;
  for (const v of videos) {
    const next = key === 'r' ? 1 : v.playbackRate + (key === 'd' ? 0.25 : -0.25);
    v.playbackRate = Math.min(4, Math.max(0.25, next));
  }
  show(videos[0].playbackRate);
  e.stopPropagation();
}, true);`,
  },
  {
    id: 'volume-boost',
    name: 'Volume booster',
    description: 'Alt+↑ makes quiet videos and sounds louder, up to 400%. Alt+↓ turns it back down.',
    tags: ['Video'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-end',
    js: String.raw`
let context = null;
let level = 1;
const gains = new WeakMap();
const badge = document.createElement('div');
badge.style.cssText = 'position:fixed;top:16px;left:16px;z-index:2147483647;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.75);color:#fff;font:600 14px system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .2s';
document.documentElement.appendChild(badge);
let hideTimer = 0;
const show = (text) => {
  badge.textContent = text;
  badge.style.opacity = '1';
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => (badge.style.opacity = '0'), 900);
};
// Sound goes through a gain node only once you ask for a boost; until then nothing changes.
const boost = (media) => {
  if (!gains.has(media)) {
    try {
      const source = context.createMediaElementSource(media);
      const gain = context.createGain();
      source.connect(gain).connect(context.destination);
      gains.set(media, gain);
    } catch {
      return;
    }
  }
  gains.get(media).gain.value = level;
};
addEventListener('keydown', (e) => {
  if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  const playing = [...document.querySelectorAll('video, audio')].filter((m) => !m.paused);
  if (!playing.length) return;
  e.preventDefault();
  e.stopPropagation();
  level = Math.min(4, Math.max(1, level + (e.key === 'ArrowUp' ? 0.5 : -0.5)));
  if (!context) context = new AudioContext();
  context.resume();
  playing.forEach(boost);
  show('Volume ' + Math.round(level * 100) + '%');
}, true);`,
  },
  {
    id: 'start-muted',
    name: 'Start muted',
    description: 'Videos that start playing by themselves start without sound. Ones you press play on keep their sound.',
    tags: ['Video'],
    version: '1.1',
    match: ['*'],
    runAt: 'document-start',
    js: String.raw`
const byUser = () => Boolean(navigator.userActivation && navigator.userActivation.isActive);
const seen = new WeakSet();
const held = new Map(); // media we muted -> times the page tried to unmute it
const mute = (media) => {
  // YouTube's player keeps its own mute state; asking it keeps its volume button right.
  const player = media.closest && media.closest('#movie_player');
  if (player && typeof player.mute === 'function') player.mute();
  media.muted = true;
};
document.addEventListener('play', (e) => {
  const media = e.target;
  if (seen.has(media)) return;
  seen.add(media);
  if (byUser()) return;
  held.set(media, 0);
  mute(media);
}, true);
// A page that unmutes on its own right after is muted again (a few times at most); once you
// unmute it yourself, it stays that way.
document.addEventListener('volumechange', (e) => {
  const media = e.target;
  if (!held.has(media) || media.muted) return;
  if (byUser() || held.get(media) >= 5) return held.delete(media);
  held.set(media, held.get(media) + 1);
  mute(media);
}, true);`,
  },
  {
    id: 'pip-key',
    name: 'Picture-in-picture key',
    description: 'Alt+P pops the playing video out into its own small window.',
    tags: ['Video'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-end',
    js: String.raw`
addEventListener('keydown', async (e) => {
  if (!e.altKey || e.key.toLowerCase() !== 'p') return;
  e.preventDefault();
  if (document.pictureInPictureElement) return document.exitPictureInPicture();
  const videos = [...document.querySelectorAll('video')].filter((v) => v.readyState > 0 && !v.disablePictureInPicture);
  videos.sort((a, b) => Number(a.paused) - Number(b.paused) || b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
  if (videos[0]) await videos[0].requestPictureInPicture().catch(() => {});
}, true);`,
  },

  // ---------------------------------------------------------------- saves CPU
  {
    id: 'stop-autoplay',
    name: 'Stop autoplay',
    description: 'Videos and sounds wait until you press play. Saves CPU and data.',
    tags: ['Saves CPU', 'Video'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-start',
    js: String.raw`
const allowed = new WeakSet();
const userPlaying = () => Boolean(navigator.userActivation && navigator.userActivation.isActive);
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () {
  if (userPlaying()) allowed.add(this);
  if (!allowed.has(this)) return Promise.reject(new DOMException('Autoplay stopped by the Stop autoplay extension', 'NotAllowedError'));
  return play.apply(this, arguments);
};
document.addEventListener('play', (e) => {
  const media = e.target;
  if (userPlaying()) allowed.add(media);
  else if (!allowed.has(media)) media.pause();
}, true);`,
  },
  {
    id: 'calm-motion',
    name: 'Calm motion',
    description: 'Asks sites for their reduced-motion version: fewer animations, less CPU and GPU.',
    tags: ['Saves CPU', 'Comfort'],
    version: '1.0',
    match: ['*'],
    runAt: 'document-start',
    js: String.raw`
const REDUCE = /\(\s*prefers-reduced-motion(\s*:\s*reduce)?\s*\)/gi;
const NO_PREFERENCE = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/gi;
const matchMedia = window.matchMedia;
window.matchMedia = function (query) {
  return matchMedia.call(window, String(query).replace(NO_PREFERENCE, '(max-width: 0px)').replace(REDUCE, '(min-width: 0px)'));
};
const fix = (rules) => {
  for (const rule of rules || []) {
    if (rule.media && /prefers-reduced-motion/i.test(rule.media.mediaText)) {
      rule.media.mediaText = rule.media.mediaText.replace(NO_PREFERENCE, '(max-width: 0px)').replace(REDUCE, '(min-width: 0px)');
    }
    try {
      if (rule.cssRules) fix(rule.cssRules);
      if (rule.styleSheet) fix(rule.styleSheet.cssRules);
    } catch {}
  }
};
// Each stylesheet is checked once, when it arrives, so busy pages don't pay for it again.
const done = new WeakSet();
let queued = false;
const fixAll = () => {
  queued = false;
  for (const sheet of document.styleSheets) {
    if (done.has(sheet)) continue;
    try {
      fix(sheet.cssRules);
      done.add(sheet);
    } catch {}
  }
};
const later = () => {
  if (!queued) {
    queued = true;
    setTimeout(fixAll, 50);
  }
};
new MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeName === 'LINK') node.addEventListener('load', later, { once: true });
      if (node.nodeName === 'STYLE' || node.nodeName === 'LINK') later();
    }
  }
}).observe(document.documentElement, { childList: true, subtree: true });
addEventListener('DOMContentLoaded', later);
addEventListener('load', later);
GM_addStyle('html{scroll-behavior:auto!important}');`,
  },
  {
    id: 'youtube-data-saver',
    name: 'YouTube: data saver',
    description: 'Plays YouTube videos at 480p or lower. Uses less data and CPU. You can still pick a higher quality in the player.',
    tags: ['Saves CPU', 'YouTube'],
    version: '1.0',
    match: ['*://*.youtube.com/*'],
    runAt: 'document-start',
    noframes: true,
    js: String.raw`
// "large" is YouTube's name for 480p. Once per video, so picking another quality sticks.
const done = new WeakSet();
const apply = () => {
  const player = document.getElementById('movie_player');
  const video = player && player.querySelector('video');
  if (!player || !video || done.has(video) || typeof player.setPlaybackQualityRange !== 'function') return;
  try {
    player.setPlaybackQualityRange('tiny', 'large');
    done.add(video);
  } catch {}
};
document.addEventListener('loadedmetadata', () => setTimeout(apply, 300), true);
document.addEventListener('yt-navigate-finish', () => {
  const player = document.getElementById('movie_player');
  const video = player && player.querySelector('video');
  if (video) done.delete(video);
  setTimeout(apply, 800);
});`,
  },

  // ---------------------------------------------------------------- YouTube
  {
    id: 'youtube-no-shorts',
    name: 'YouTube: hide Shorts',
    description: 'Removes Shorts from the home page, search, subscriptions and the menu.',
    tags: ['YouTube'],
    version: '1.1',
    match: ['*://*.youtube.com/*'],
    runAt: 'document-start',
    css: String.raw`
ytd-reel-shelf-renderer { display: none !important; }
ytd-rich-shelf-renderer[is-shorts] { display: none !important; }
ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]) { display: none !important; }
grid-shelf-view-model:has(a[href*="/shorts/"]) { display: none !important; }
ytd-video-renderer:has(a[href*="/shorts/"]) { display: none !important; }
ytd-grid-video-renderer:has(a[href*="/shorts/"]) { display: none !important; }
ytd-rich-item-renderer:has(a[href*="/shorts/"]) { display: none !important; }
ytd-guide-entry-renderer:has(a[href*="/shorts"]) { display: none !important; }
ytd-mini-guide-entry-renderer:has(a[href*="/shorts"]) { display: none !important; }
yt-chip-cloud-chip-renderer:has([title="Shorts"]) { display: none !important; }`,
  },
  {
    id: 'youtube-focus',
    name: 'YouTube: focus mode',
    description: 'Hides the home feed, suggested videos and end-screen cards. Search still works.',
    tags: ['YouTube'],
    version: '1.0',
    match: ['*://*.youtube.com/*'],
    runAt: 'document-start',
    css: String.raw`
ytd-browse[page-subtype="home"] #contents { display: none !important; }
ytd-browse[page-subtype="home"] #header { display: none !important; }
ytd-watch-flexy #secondary { display: none !important; }
ytd-watch-next-secondary-results-renderer { display: none !important; }
.ytp-ce-element, .ytp-endscreen-content, .ytp-suggestion-set { display: none !important; }`,
  },
];
