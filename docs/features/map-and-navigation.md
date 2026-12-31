---
tags: [area/features, type/reference]
status: current
updated: 2026-07-04
---

# Map & navigation

## Map layers (`src/components/Map/`)

- `BaseMap.tsx` / `MapView.tsx` — the Leaflet map shell.
- `StopMarkers.tsx`, `ZoomBasedStops.tsx`, `ParentStationZoomController.tsx` — stop rendering, zoom-dependent visibility.
- `VehicleMarkers.tsx`, `AllVehicleMarkers.tsx`, `VehicleFollower.tsx` — live vehicle rendering and camera-follow, built on the GPS trust rules in [[gps-realtime-trust-model]].
- `mapCamera.ts`, `MapOverlayAnchor.tsx` — every camera move goes through `mapCamera.ts`, which aims at the part of the map left visible below the stop bar / route panel. The panels report their measured height with `useMapTopOverlay` (→ `mapOverlayStore`); nothing computes its own pan offset.
- **Following is implicit**: focusing a vehicle (map tap, stop board, line diagram) follows it, gliding in step with the marker's own easing. Dragging the map pauses following and shows a "Back to vehicle" pill; an open spiderfier fan or a selected stop holds the camera.
- `RouteShape.tsx` — route polyline rendering from `shapes/{id}.json`.
- `TrackedRouteAhead.tsx` / `routeAheadLine.ts` — lights drifting along the route ahead of the tracked vehicle, on an SVG path of its own (the map draws vectors on canvas). It runs only while the vehicle is under way (`useVehicleUnderWay`), the same condition as the light in the route panel's stop list; look and speed are `.route-ahead` in `index.css`.
- `CongestionHeatmap.tsx` — traffic congestion overlay.
- **Vehicles zoomed out**: `VehicleDotLayer.tsx` draws the whole fleet as dots on one canvas at zoom 14 and below, with line numbers at 14; `AllVehicleMarkers.tsx` draws full markers from zoom 15 (`MAP_ZOOM_VEHICLE_DOTS_MAX` in `mapZoomConstants.ts`). Stops appear one level later, at zoom 16.
- **Bajs stations**: `BikeStationLayer.tsx` draws them from zoom 16, with the number of rentable bikes from 17, under stops and vehicles and only while no line is open. `BikeStationBar.tsx` is the open station (`?bajs=<uid>`, over `?stop=` when opened from a stop, so Back returns there). Stops offer bikes within 300 m, a line's stop list marks those within 100 m (`utils/nearbyBikes.ts`). Stations are also a category in search and a group in the favourites; a star is kept in `mapPlaceFavouritesCycling` (`useBikeFavourites.ts`), the name the former cycling map gave it. On by default, switched off in Settings (`showBikesOnTransitMap`). All of it shares one request a minute, and none is made below zoom 16 with nothing open.
- **Spiderfier**: `SpiderfierManager.tsx`, `SpiderfierContext.tsx` — expands overlapping stops, vehicles and Bajs stations into a "spider" of individually-tappable points.
- `SelectedStopWatcher.tsx` — tells when the open stop was panned out of sight; `GTFSMode` then shows "Back to stop", in the same place as "Back to vehicle".

> [!warning] Nextbike terms
> Nextbike's live JSON is proxied without a formal agreement. Terms of use, rate limits and brand use remain an open risk for the store listing.

## Navigation (`src/components/Navigation/`)

- `AppMenu.tsx` — the button in the map's top right corner and the card under it: settings, theme, share, how Kreni works, feedback and, on the web, the Android app. Shown on the map only.
- `LocateButton.tsx` — "My location", beside the menu's button; green while it follows you.

Settings (`src/components/Settings/`) are one list at `/settings`, with pages under it: `/settings/advanced` (storage, diagnostics, refresh, delete all), `/settings/sources` and, on Android, `/settings/reminders`.

See [[navigation-and-modes]] for the page itself and its config.
