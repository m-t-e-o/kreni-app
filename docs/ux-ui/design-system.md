---
tags: [area/ux-ui, type/reference]
status: current
updated: 2026-12-31
---

# Design system

## Styling — Tailwind CSS v4 + DaisyUI 5

Utility-first styling via Tailwind v4 (`@tailwindcss/vite` plugin, no separate PostCSS config needed at this version), themed with DaisyUI 5 component classes on top. See [[tech-stack]] for versions.

## Base colours: ink

The interface has no hue of its own. Colour on the map means a tram, bus or train, so everything else is ink on warm neutrals. Both themes are set at the top of `src/index.css`, over daisyUI's themes of the same name.

| Class                        | Use                                       | Light     | Dark      |
| ---------------------------- | ----------------------------------------- | --------- | --------- |
| `bg-page`                    | Behind panels, on pages without a map     | `#f5f4f1` | `#131312` |
| `bg-base-100`                | Panels and cards                          | `#ffffff` | `#1b1b1a` |
| `bg-base-200`                | Pressed rows, inset areas                 | `#f0efec` | `#262624` |
| `border-base-300`            | Borders and dividers                      | `#e3e2dd` | `#34332f` |
| `text-base-content`          | Text                                      | `#161616` | `#f1f1ee` |
| `text-quiet`                 | Second lines and values, 4.5:1 or more    | `#5f5e5a` | `#a8a69f` |
| `bg-primary`                 | The one main button on a screen, switches | `#161616` | `#ffffff` |
| `text-error`, `text-success` | Deleting and errors; live times           | red       | green     |

- One solid ink button per screen. On the map that is "Kamo ideš?".
- Over the map use `map-card` and `map-button`: panel colour, a border and one shadow, no blur. Behind an open menu or dialog, `scrim`.
- Lists of actions and settings are built from `src/components/common/List.tsx` (`ListGroup`, `ListRow`, `SwitchRow`, `Segmented`): 52px rows, one control or destination each, a second line only where the label leaves a question.
- What opens without a history entry calls `useDismiss`, so that Escape and Android's Back close it first.

## Transit colours

Tram, bus, train and night colours are CSS variables in `src/index.css`, one set per theme, and are defined nowhere else. `src/utils/routeStyle.ts` maps a route to its variable (`routeBadgeColor`, `routeTypeColor`, `routeSoftColor`). Layers drawn on canvas cannot read variables; `resolveColor` looks the current value up for them (see `RouteLine.tsx`).

| Variable         | Use                                                | Light     | Dark      |
| ---------------- | -------------------------------------------------- | --------- | --------- |
| `--mode-tram`    | Trams                                              | `#2337ff` | `#8ab0ff` |
| `--mode-bus`     | Buses                                              | `#c94700` | `#ff9a52` |
| `--mode-rail`    | Trains                                             | `#b3123f` | `#ff9bad` |
| `--mode-night`   | Night trams (31–34)                                | `#1b2150` | `#d3dcff` |
| `--mode-mixed`   | Mixed or unknown                                   | `#475569` | `#b4bfcd` |
| `--mode-*-soft`  | The selected line's other direction                | tint      | tint      |
| `--mode-ink`     | Text and glyphs on a mode colour (`text-mode-ink`) | `#ffffff` | `#14181d` |
| `--mode-outline` | Outline of solid marks, core of hollow ones        | `#ffffff` | `#14181d` |
| `--mark-amber`   | Alerts and favourites only                         | `#f59e0b` | `#f59e0b` |

Every mode colour holds at least 4.5:1 against its ink. Against the basemap, measure what is on screen, with real CARTO tiles: the dark tiles are dimmed and greyed in CSS (`.readable-dark-basemap`), so their files differ from the map. On the light map every mode colour holds 3:1 on streets, buildings, parks and water. On the dark map tram and bus hold 7:1 even on main roads (`#222327` on screen), the lightest thing there. Marks and lines still need their outline, to stay apart from each other. When changing a colour, check these, and check that tram and bus stay apart for red-green colour blindness.

**Solid is one vehicle, hollow is a stop or a group.** A vehicle is a filled disc or pin with its line number. A stop is a ring in the mode colour; a terminus adds a centre dot; a cluster is a ring around its count. Zoomed out (14 and below) a vehicle is a smaller plain disc, with its number only at zoom 14 and no direction or moon. The selected stop is the exception: filled, with a hollow centre and no number. A Bajs station is neither: a neutral rounded tag in the panel colour with a bike on it (`.bike-mark`), so colour on the map still means transit; faded and crossed out when it has no bikes.

**Outlines.** Every mark on the map has one crisp outline in `--mode-outline`, entirely outside its shape: 2px around solid marks (`SOLID_MARK_OUTLINE`) and clusters, just under 2px around stops. The tracked vehicle has a second ring in its own colour, outlined too. Stop rings are 2.5px, cluster rings 3px. Markers have no `filter`, shadow or transparency: a few hundred of them can move every frame.

**Night lines always carry the moon** as well as the night colour: `NightMoon` in badges, `MOON_PATH` in marker icons.

**Route lines** are 5px on a 9px outline, both opaque; the way of the tracked vehicle is 8px on 12px, and only the stops of its own trip are shown. The light on the route ahead uses `--mode-outline`, so it is white on the light theme's deep lines and dark on the dark theme's pale ones; the `--ahead-*` variables on `.route-ahead` tune it.

## Internationalization — i18next / react-i18next

Three locales in `src/i18n/locales/`: `hr.ts` (Croatian, primary/default), `en.ts`, `de.ts`. Setup entry point: `src/i18n/index.ts`. The language is picked in settings and on the welcome screen.

Croatian is the natural default given the domain (ZET, HŽPP, Zagreb city services all speak Croatian natively) — note that [[service-alerts]]' AI-parsing pipeline also works in Croatian, and stop/station names throughout are preserved in their original Croatian form rather than translated.

## Analytics

Google Analytics (`gtag.js`) is the only client-side analytics: `src/utils/analytics.ts` exposes `startAnalytics`, `trackEvent` and `trackPageView` (no-op if `window.gtag` is absent).

- The tag loads only on `https://kreni.app` and in the Android app (`https://localhost`), so the dev server, tests and previews are not counted (`index.html`).
- `startAnalytics` runs once in `main.tsx`. It sends the first page view with two user properties: `app_platform` (`android`, `pwa` or `web`) and `app_version`.
- `components/PageTracking.tsx` counts every later screen once. GA's own "page changes based on browser history events" must stay off: the map keeps the open stop and line in the address, so GA would count each tap as a page view.
- Where something was tapped goes in `placement`. GA4 reads `source`, `medium`, `campaign`, `term` and `content` as the origin of the visit, so `trackEvent` does not accept them.
- `pwa_installed` is an install. `pwa_install_outcome` is the answer to our own prompt, refusals included.

## Offline & PWA shell

`vite-plugin-pwa` (Workbox) precaches the app shell in production. Runtime caching: `StaleWhileRevalidate` for `/data/*.json` (7-day expiry, 500-entry cap — see [[gtfs-zet]]/[[gtfs-train]] for what's being cached), `CacheFirst` for CARTO/CyclOSM map tiles (30-day expiry, 600-entry cap each).
