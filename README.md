# C02

A web proxy with its own engine, browser-style tabs and built-in ad blocking, wrapped in a
home page with animated WebGL backgrounds.

C02 runs on your computer. You open it in your normal browser, and sites load through it at
`http://localhost:8080/~/https/<site>/...`.

## Features

- **Its own proxy engine.** No Ultraviolet or Scramjet. The server rewrites HTML, CSS and
  JavaScript; a small runtime in each page keeps `location`, cookies, storage, links, forms,
  workers and WebSockets pointed through the proxy; a service worker catches anything that slips
  past.
- **Shield ad blocking** with uBlock Origin's filter lists, EasyList and EasyPrivacy: network
  blocking, element hiding, and uBO's scriptlets (what removes YouTube ads). Turn it off per site.
- **Private by default.** Fingerprint blocking on, cookies off, caching off. Sites see a
  generic browser: common GPU, no installed fonts, standard screen and hardware, and per-site
  noise on canvas, WebGL and audio. Change each one in Settings → Privacy. Turn cookies on to
  stay signed in to sites.
- **Secure by default.** HTTPS-only, no camera, mic, location or notifications for sites,
  tracking removed from links, and a warning before downloads that can run programs. Each one
  is a switch in Settings → Security. When a site like Google Meet or Discord needs your camera
  or mic, C02 asks whether to allow it on that site only. Notifications, location, screen
  sharing and clipboard work the same way, and C02 also asks before a site sends you to
  another site on its own.
- **Minimal mode.** A plain, still background with no effects, for focus and battery life.
  Turns on by itself when your system is set to reduce motion.
- **Optimized mode.** For slower computers and Chromebooks: tabs you haven't opened for
  2 minutes go to sleep and reload when you come back, at most 4 stay awake, and C02 itself
  has no effects or animations. Tabs playing sound, on a call, or with text you typed stay
  awake. Even without it, the animated background stops while a site is open.
- **Extensions.** A searchable store of 18: reader view, reading progress, back to top, allow
  copy and right-click, dark mode for any site, night light, larger text, an easy-read font,
  hidden cookie banners, video speed keys, a volume booster, start muted, picture-in-picture,
  stop autoplay, calmer motion, YouTube data saver (480p), and hiding YouTube Shorts or
  distractions. Or bring your own: paste a userscript, open a
  `.user.js`/`.css` file, or load one from a link. Chrome extensions (`.crx`) can't run in C02.
- **Your shortcuts.** Add your own sites to the home page with **+ Add**, remove any with the
  × that shows on hover, or **Reset** to the built-in ones.
- **Clear site data** (Settings → Privacy) erases what sites saved: cookies, storage and
  databases. C02's own settings, history and extensions stay.
- **Tabs** with favicons, titles, loading spinners and session restore.
- **Address bar** with live search suggestions and history. Pick DuckDuckGo, Google, Bing or Brave.
- **9 animated backgrounds** (Aurora, Nebula, Synthwave, Hyperspace, Silk, Lava, Waves,
  Fireflies, Code Rain) with crossfades and mouse parallax.
- **Tested with** YouTube, Twitch, GitHub, Wikipedia, DuckDuckGo, now.gg and GeForce NOW.

## Quick start

Requires [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm start
```

Then open <http://localhost:8080> in Edge, Chrome or another Chromium browser.

| Setting | Default | |
|---|---|---|
| `PORT` | `8080` | Port to listen on |
| `HOST` | `127.0.0.1` | Keep this unless you mean to share C02 (see Security) |
| `C02_ALLOW_PRIVATE` | off | `1` lets proxied pages reach your local network |
| `C02_DEBUG` | off | `1` logs failed upstream requests |

## Shortcuts

| Keys | Action |
|---|---|
| `Alt` `T` / `Alt` `W` | New tab / close tab |
| `Alt` `1`–`9` | Switch tab |
| `Alt` `←` / `Alt` `→` | Back / forward |
| `Alt` `R` | Reload |
| `/` | Search |
| `1`–`9`, `[` `]` | Change background (home page) |

## How it works

```
browser tab ── C02 shell (tabs, address bar)
                └─ iframe: /~/https/site.com/page
                      │  page runtime (c02-engine)
                      ▼
Node server (proxy.js) ── rewrites HTML/CSS/JS (c02-engine)
                       ── cookie jar per site, WebSocket bridge, Shield
                       ──► the real site
```

| Path | Purpose |
|---|---|
| `proxy.js` | Server entry: static files, request guards, hands proxy traffic to the engine |
| `public/app.js`, `index.html`, `style.css`, `scenes.js` | The C02 shell |

The proxy itself lives in its own MIT-licensed package, [c02-engine](https://github.com/PROWEN35/c02-engine):
the HTML/CSS/JS rewriter, the page runtime, the service worker, the cookie jar, the WebSocket
bridge and Shield. Build your own proxy on it, and run its tests there.

## Security

- C02 listens on `127.0.0.1` only. On `0.0.0.0`, anyone on your network could browse through
  your computer.
- Requests from other websites, unknown `Host` headers (DNS rebinding) and foreign WebSocket
  origins are refused, so other sites can't use C02 or the cookies it holds.
- Proxied pages can't reach `localhost` or private network addresses.
- Every proxied site shares one browser origin, so **don't sign in to important accounts**
  through C02. For the same reason, sites can't ask for camera, mic, location or
  notifications, and only C02's own pages can change its settings.
- HTTPS-only mode opens sites over `https://` and warns before falling back to `http://`.
- **Extensions can read and change everything on the sites they run on**, including what you
  type. Only add code you've read or trust. Code loaded from a link is copied once and never
  updates by itself. Extensions are kept in `.cache/extensions.json`.

## Known limits

- **YouTube video pages open full-window.** Chromium crashes YouTube's watch page inside an
  iframe, so videos leave the tab view; the "Back to C02" button returns to your tabs.
- Some sites block proxies outright (for example CNN) and show C02's "can't load" page.
- DRM video (Netflix and similar) and sign-in flows with strict bot checks may not work.
- Cloud gaming video streams use WebRTC and connect directly, not through C02.
- Fingerprint blocking doesn't hide your time zone or IP address.

## Terms

Using C02 means you accept the [Terms of Use](TERMS.md).

## Credits

- **Created by [PROWEN35](https://github.com/PROWEN35).** The idea, the name and look of C02, which features it has,
  and the testing and feedback that shaped it.
- **With help from Claude**, Anthropic's AI model, working in Claude Code. Claude wrote much
  of the code under that direction. C02 was not made entirely by an AI.
- Ad blocking: [uBlock Origin](https://github.com/gorhill/uBlock) filter lists,
  [EasyList and EasyPrivacy](https://easylist.to), run by the
  [Ghostery adblocker](https://github.com/ghostery/adblocker) engine (MPL-2.0).
- WebSockets: [ws](https://github.com/websockets/ws) (MIT).
- Logo font: [Great Vibes](https://fonts.google.com/specimen/Great+Vibes) (OFL).
