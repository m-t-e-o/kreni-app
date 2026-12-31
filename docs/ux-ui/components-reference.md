---
tags: [area/ux-ui, type/reference]
status: current
updated: 2026-07-04
---

# Components reference

A pointer map to the key UI components, not a full catalog — use Storybook (`yarn storybook`, `:6006`) for the visual/interactive reference, and [[components-reference]]'s linked feature docs for behavior specs.

## Stop view

- `StopModal.tsx` (full-screen) and `StopInfoBar.tsx` (compact bar) — both consume the single `useStopDepartures.ts` hook (unified in commit `c80d9b0`, replacing the older split `ApproachingVehicleCard`/`TimetableDepartureCard`/`StopTabSelector` components).
- `DepartureCard.tsx` — the presentation layer for a single departure row. Full behavior spec: [[stop-departures]].

## Planned trip

- `PlanTripButton.tsx` opens `DirectionsModal.tsx`, which lists trips in `search/TripResults.tsx`. One trip is open at a time (`search/TripRow.tsx`): its steps run down one line, headed by how many stops away its own vehicle is. `useTripApproach.ts` finds that vehicle by trip, not by line, and shows nothing while its position is unknown.
- `TripStrip.tsx` — the trip picked there, shown inside the stop's card, the stop's full view and the line's or vehicle's card: where to get on and off, in how many stops, and the next line. Its header goes back to the same results; the X ends the trip.
- `GTFSMode` keeps the picked trip (`openTrip`) until its card is closed or another line is picked by name. What a vehicle means for the trip is worked out in `src/utils/openTrip.ts`: stops away while its position can be trusted, otherwise timetable times. Departures that turn back before the stop to get off at are dimmed in both stop views (`useShortRuns`).

## Map layer components

See [[map-and-navigation]] for the full `src/components/Map/` inventory (markers, clustering, spiderfier, route shapes, layer panels).

## Navigation

See [[map-and-navigation]] for the menu, the location button and settings.

## Service alerts

`src/components/common/ServiceAlerts.tsx` — badge + full-screen panel, styled per GTFS-RT `Alert.Effect`. See [[service-alerts]] for both alert pipelines it can display.

## Storybook coverage

Component stories live both in `src/stories/` and colocated next to their components (e.g. `BadgeWithPanel.stories.tsx`). Every story is also run as a Vitest test via `@storybook/addon-vitest` — see [[testing]].
