/**
 * Render stop markers on the map
 */

import L from 'leaflet';
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Marker, Polyline, useMap } from 'react-leaflet';

import { fetchStopTimetable, type Route, type Stop } from '../../utils/gtfs';
import { isNightRoute } from '../../utils/nightLines';
import { MARK_AMBER, MODE_OUTLINE, routeTypeColor } from '../../utils/routeStyle';
import {
  buildDirectionalPinPath,
  buildParentLabelGroups,
  estimateSpiderRouteBadgeRowWidth,
  MOON_PATH,
  SOLID_MARK_OUTLINE,
  SPIDER_TICKER_VISIBLE_PX,
  TERMINUS_DOT_RADIUS_RATIO,
  TERMINUS_RADIUS_SCALE,
} from '../../utils/stopMarkersMath';
import {
  MARKER_Z_STOP_DEFAULT,
  MARKER_Z_STOP_HIGHLIGHTED,
  MARKER_Z_STOP_PARENT_LABEL,
  MARKER_Z_STOP_SELECTED,
} from './mapMarkerZIndex';
import { useSpiderfierContext } from './SpiderfierContext';

/** The moon on night-line badges here, which are HTML strings and not React. */
const NIGHT_MOON_SVG =
  `<svg class="spider-route-moon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">` +
  `<path d="${MOON_PATH}"/></svg>`;

interface PlatformStopMarkerProps {
  color: string;
  effectiveFactor: number;
  /** When true, overlays a small warning badge (stop has an active service alert). */
  hasAlert: boolean;
  isHighlighted: boolean;
  isSelected: boolean;
  onStopClick: (id: string) => void;
  routesById: Map<string, Route>;
  stop: Stop;
}

interface StopMarkersProps {
  /** Stop ids (platform + parent) with an active ZET service alert — badged on the map. */
  alertStopIds: Set<string>;
  /** Colour of the selected route, so that its stops match its line. */
  highlightColor?: string;
  highlightStopIds: string[];
  isParentStationView: boolean;
  onStopClick: (stopId: string) => void;
  /** 0 or 1: hide non-selected stops at low zoom (transit); selected stops always stay at 1. */
  opacityFactor?: number;
  parentChildCounts: Map<string, number>; // platform-counts per parent station id
  /** Optional parent station list (used when individual mode wants parent labels/lines) */
  parentStations?: Stop[];
  routesById: Map<string, Route>;
  selectedStopId: null | string;
  /** When true, platform stop labels are rendered inside the DivIcon (used at max zoom) */
  showLabels?: boolean;
  stops: Stop[];
}

// ── Platform stop sub-component (registers with spiderfier) ────────────────

export function StopMarkers({
  alertStopIds,
  highlightColor,
  highlightStopIds,
  isParentStationView,
  onStopClick,
  opacityFactor = 1,
  parentChildCounts,
  parentStations,
  routesById,
  selectedStopId,
  showLabels = false,
  stops,
}: StopMarkersProps) {
  const highlightSet = new Set(highlightStopIds as string[]);

  // Build a lookup of parent stations by id for quick access
  const parentMap = new Map<string, Stop>();
  if (parentStations) parentStations.forEach((p) => parentMap.set(p.id, p));

  const parentLabelGroups =
    showLabels && parentStations
      ? buildParentLabelGroups(
          stops.filter((s) => s.locationType === 0),
          parentMap
        )
      : [];
  return (
    <>
      {stops.map((s) => {
        const stop = s as Stop;
        const id = stop.id;

        const isSelected = id === selectedStopId;
        const isHighlighted = highlightSet.has(id);
        const hasAlert = alertStopIds.has(id);

        // Render parent stations when in parent-station view
        if (isParentStationView && stop.locationType === 1) {
          const childCount = parentChildCounts.get(stop.id) || 0;
          const displayCount = childCount > 9 ? '9+' : childCount.toString();

          const icon = L.divIcon({
            className: 'parent-station-icon',
            html: `<div data-testid="stop-marker" class="parent-station-marker ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''}" style="position:relative;">
              <span class="count">${displayCount}</span>
              ${hasAlert ? STOP_ALERT_BADGE_CORNER : ''}
            </div>`,
            iconAnchor: [14, 14],
            iconSize: [28, 28],
          });

          return (
            <Marker
              eventHandlers={{
                click: () => onStopClick(stop.id),
              }}
              icon={icon}
              key={stop.id}
              position={[stop.lat, stop.lon]}
              zIndexOffset={
                isSelected
                  ? MARKER_Z_STOP_SELECTED
                  : isHighlighted
                    ? MARKER_Z_STOP_HIGHLIGHTED
                    : MARKER_Z_STOP_DEFAULT
              }
            />
          );
        }

        // Render regular platform stops
        // Selected stops always remain fully visible regardless of opacityFactor
        const effectiveFactor = isSelected ? 1 : opacityFactor;
        // Skip rendering when fully transparent (perf optimisation)
        if (effectiveFactor === 0) return null;

        return (
          <PlatformStopMarker
            color={(isHighlighted && highlightColor) || routeTypeColor(stop.routeType)}
            effectiveFactor={effectiveFactor}
            hasAlert={hasAlert}
            isHighlighted={isHighlighted}
            isSelected={isSelected}
            key={stop.id}
            onStopClick={onStopClick}
            routesById={routesById}
            stop={stop}
          />
        );
      })}
      {/* Render parent labels and connector lines when requested (individual-mode enhancement) */}
      {showLabels &&
        parentLabelGroups.map(({ children, label, lat, lon }, idx) => (
          <span key={`parent-label-${idx}`}>
            <Marker
              icon={L.divIcon({
                className: '',
                html: `<span class="parent-station-label">${String(label).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</span>`,
                iconAnchor: [0, 0],
                iconSize: [0, 0],
              })}
              interactive={false}
              position={[lat, lon]}
              zIndexOffset={MARKER_Z_STOP_PARENT_LABEL}
            />
            {children.map((c) => (
              <Polyline
                key={`line-${idx}-${c.id}`}
                pathOptions={{ color: '#9ca3af', dashArray: '3 4', opacity: 0.45, weight: 0.8 }}
                positions={[
                  [lat, lon],
                  [c.lat, c.lon],
                ]}
              />
            ))}
          </span>
        ))}
    </>
  );
}

/** Amber "!" disc at the top-right corner of a marker with an active alert. */
const STOP_ALERT_BADGE_STYLE =
  `border-radius:50%;background:${MARK_AMBER};border:1.5px solid ${MODE_OUTLINE};color:var(--mark-amber-ink);` +
  `display:flex;align-items:center;justify-content:center;font:800 9px/1 system-ui,sans-serif;`;

/** Corner badge for the fixed-size parent-station marker (CSS-positioned). */
const STOP_ALERT_BADGE_CORNER = `<span style="position:absolute;top:-3px;right:-3px;width:12px;height:12px;${STOP_ALERT_BADGE_STYLE}">!</span>`;

/** Alert badge overlay for an SVG stop marker, on the shoulder of its body. */
function alertBadgeHtml(cx: number, radius: number): string {
  const size = 13;
  const left = cx + radius * 0.85 - size / 2;
  const top = cx - radius * 0.85 - size / 2;
  return (
    `<span style="position:absolute;left:${left.toFixed(1)}px;top:${top.toFixed(1)}px;` +
    `width:${size}px;height:${size}px;${STOP_ALERT_BADGE_STYLE}">!</span>`
  );
}

/**
 * Build a DivIcon for a platform stop marker.
 *
 * Stops are hollow — a ring in the mode colour around a panel-coloured core — so
 * they never compete with the vehicles, which are solid. The selected stop is
 * the one exception: it is filled in, with a hollow centre and no number.
 *
 * With a `bearing` the ring is drawn out into a pin pointing in the direction of
 * travel. `terminus` stops are a ring with a centre dot instead — nothing
 * continues past them, so a direction of travel would be misleading.
 */
function makeStopIcon({
  bearing,
  color,
  hasAlert,
  isSelected,
  opacity,
  r,
  size,
  terminus,
}: {
  bearing: number | undefined;
  color: string;
  hasAlert: boolean;
  isSelected: boolean;
  opacity: number;
  r: number;
  size: number;
  terminus: boolean;
}): L.DivIcon {
  const cx = size / 2;
  const radius = terminus && !isSelected ? r * TERMINUS_RADIUS_SCALE : r;
  const dot = (dotRadius: number, fill: string) =>
    `<circle cx="${cx}" cy="${cx}" r="${dotRadius.toFixed(2)}" fill="${fill}"/>`;

  const shape = (attributes: string) =>
    terminus || bearing === undefined
      ? `<circle cx="${cx}" cy="${cx}" r="${radius.toFixed(2)}" ${attributes}/>`
      : `<path d="${buildDirectionalPinPath(cx, radius)}" transform="rotate(${bearing} ${cx} ${cx})" ${attributes}/>`;
  const body = isSelected
    ? shape(`fill="${color}" ${SOLID_MARK_OUTLINE}`)
    : shape(
        `fill="${MODE_OUTLINE}" stroke="${MODE_OUTLINE}" stroke-width="6" stroke-linejoin="round"`
      ) + shape(`fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"`);
  const centre =
    (isSelected ? dot(radius * (terminus ? 0.62 : 0.4), MODE_OUTLINE) : '') +
    (terminus ? dot(radius * (isSelected ? 0.3 : TERMINUS_DOT_RADIUS_RATIO), color) : '');

  // Only a stop with a badge needs a wrapper to place it in.
  const root = 'data-testid="stop-marker" class="stop-marker-pin"';
  const svg = (attributes: string, style: string) =>
    `<svg ${attributes} xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block;overflow:visible;${style}">` +
    `${body}${centre}</svg>`;
  const html = hasAlert
    ? `<div ${root} style="position:relative;width:${size}px;height:${size}px;opacity:${opacity};">` +
      `${svg('', '')}${alertBadgeHtml(cx, radius)}</div>`
    : svg(root, `opacity:${opacity};`);
  return L.divIcon({ className: '', html, iconAnchor: [cx, cx], iconSize: [size, size] });
}

const PlatformStopMarker = memo(function PlatformStopMarker({
  color,
  effectiveFactor,
  hasAlert,
  isHighlighted,
  isSelected,
  onStopClick,
  routesById,
  stop,
}: PlatformStopMarkerProps) {
  const map = useMap();
  const ctx = useSpiderfierContext();

  // Compute icon before hooks/effects so iconRef always holds the latest value
  // `size` is the tap area, `r` the radius of the drawn body.
  const size = isSelected ? 64 : isHighlighted ? 38 : 32;
  const r = isSelected ? 14 : isHighlighted ? 7.5 : 7;
  // Rail stations render as plain dots — the directional bearing pin looks off
  // for the sparse, non-platform HŽ network, so drop the bearing for rail.
  const bearing = stop.routeType === 2 ? undefined : stop.bearing;
  const terminus = stop.terminus === true;
  const icon = useMemo(
    () =>
      makeStopIcon({
        bearing,
        color,
        hasAlert,
        isSelected,
        opacity: effectiveFactor,
        r,
        size,
        terminus,
      }),
    [bearing, color, hasAlert, isSelected, effectiveFactor, r, size, terminus]
  );
  const iconRef = useRef(icon);
  useLayoutEffect(() => {
    iconRef.current = icon;
  }, [icon]);

  useEffect(() => {
    if (!ctx) return;

    // Resolve a more descriptive label on-demand (e.g. including route info)
    const resolveLabel = async () => {
      try {
        const timetable = await fetchStopTimetable(stop.id);
        const routes = Object.keys(timetable)
          .map((rid) => routesById.get(rid))
          .filter((r): r is Route => !!r)
          .sort((a, b) => {
            const numA = parseInt(a.shortName, 10);
            const numB = parseInt(b.shortName, 10);
            if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
            return a.shortName.localeCompare(b.shortName);
          });

        if (routes.length === 0) return stop.name;

        const renderedBadges = routes
          .map((r) => {
            // Night lines take their own class instead of the route-type one —
            // the night colour replaces the tram blue rather than tinting it.
            const typeClass = isNightRoute(r)
              ? 'is-night'
              : r.type === 0
                ? 'is-tram'
                : r.type === 3
                  ? 'is-bus'
                  : 'is-mixed';
            // These badges are an HTML string inside a Leaflet DivIcon, so the
            // moon is an inline SVG rather than the lucide React component the
            // rest of the app uses (RouteBadge). Same glyph, drawn by hand.
            const moon = isNightRoute(r) ? NIGHT_MOON_SVG : '';
            return `<span class="spider-route-badge ${typeClass}">${r.shortName}${moon}</span>`;
          })
          .join('');

        const estimatedWidth = estimateSpiderRouteBadgeRowWidth(routes.map((r) => r.shortName));

        const badgeContent =
          estimatedWidth <= SPIDER_TICKER_VISIBLE_PX
            ? // Fits — plain static row, no animation, no mask, no duplication
              `<div class="spider-route-badges">${renderedBadges}</div>`
            : // Overflows — scrolling ticker with seamless doubled content
              `<div class="spider-route-ticker"><div class="spider-route-ticker-inner">${renderedBadges}${renderedBadges}</div></div>`;

        return `<div class="spider-label-content"><span class="stop-name">${stop.name}</span>${badgeContent}</div>`;
      } catch (err) {
        console.error('Failed to resolve routes for stop', stop.id, err);
        return stop.name;
      }
    };

    ctx.register({
      getIcon: () => iconRef.current,
      id: stop.id,
      label: stop.name,
      lat: stop.lat,
      lon: stop.lon,
      onClick: () => onStopClick(stop.id),
      resolveLabel,
    });
    return () => ctx.unregister(stop.id);
  }, [stop.id, stop.lat, stop.lon, stop.name, onStopClick, ctx, routesById]);

  // Hide when the SpiderfierManager is rendering this marker in the fan
  if (ctx?.isHidden(stop.id)) return null;

  return (
    <Marker
      eventHandlers={{
        click: (e) => {
          e.originalEvent.stopPropagation();
          if (ctx) {
            ctx.triggerSpiderfy(stop.id, map);
          } else {
            onStopClick(stop.id);
          }
        },
      }}
      icon={icon}
      position={[stop.lat, stop.lon]}
      zIndexOffset={isSelected ? 10000 : isHighlighted ? 500 : 0}
    />
  );
});
