---
tags: [area/ux-ui, type/reference]
status: current
updated: 2026-12-30
---

# Navigation & modes

Kreni is one map: ZET trams and buses at `/`, rendered by `GTFSMode` (`src/pages/GTFSMode.tsx`). Its parameters live in `src/config/modes.ts` and reach leaf components through `GTFSModeContext`.

The train, cycling, driving and city maps were removed after 3.8.0. Their old addresses (`/train`, `/cycling`, `/driving`, `/city`) redirect to `/`, like every unknown path. Bajs stations stayed, on the transit map: see [[map-and-navigation]].

- The settings those maps kept (`showParkingZones`, `mapPlaceFavouritesCity`, …) are no longer read, but stay in a user's `kreni-settings` untouched. `mapPlaceFavouritesCycling` is still in use: it holds the starred Bajs stations.
- `/data-train` and `/static_data` are still published, because installed Android versions up to 3.8.0 load them from the web.

Saved state: `src/stores/settingsStore.ts` (theme, favourites, recents, reminders) and the URL (`?route=`, `?stop=`, `?bajs=`), see `useSelectionParams`.
