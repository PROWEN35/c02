// The C02 extension store: small userscripts and userstyles written for C02, with their code
// right here to read. Each runs only on the sites in `match`. Bump `version` when the code
// changes; C02 updates installed store extensions to the version here.
window.C02_STORE = [
  {
    id: 'dark-everywhere',
    name: 'Dark mode everywhere',
    description: 'Turns light sites dark. Sites that are already dark are left alone.',
    tags: ['All sites'],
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
  {
    id: 'stop-autoplay',
    name: 'Stop autoplay',
    description: 'Videos and sounds wait until you press play. Saves CPU and data.',
    tags: ['All sites', 'Saves CPU'],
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
    tags: ['All sites', 'Saves CPU'],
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
    id: 'video-speed',
    name: 'Video speed keys',
    description: 'S slows down, D speeds up, R resets any video. Shows the speed for a moment.',
    tags: ['All sites'],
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
    id: 'pip-key',
    name: 'Picture-in-picture key',
    description: 'Alt+P pops the playing video out into its own small window.',
    tags: ['All sites'],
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
  {
    id: 'no-cookie-banners',
    name: 'Hide cookie banners',
    description: 'Hides the consent pop-ups of the common cookie banner services and unlocks scrolling.',
    tags: ['All sites'],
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
];
