/**
 * Render route shape polylines on the map
 */

import { memo } from 'react';

import { routeBadgeColor, routeSoftColor } from '../../utils/routeStyle';
import { RouteLine } from './RouteLine';

interface RouteShapeProps {
  /** Shape of the direction being shown; the others are drawn softer, below it. */
  mainShapeId?: string;
  routeShortName?: string;
  routeType: null | number;
  shapes: Record<string, [number, number][]>;
  /** Whether the tracked vehicle runs along the main shape, which is then drawn thicker. */
  tracked?: boolean;
}

export const RouteShape = memo(function RouteShape({
  mainShapeId,
  routeShortName = '',
  routeType,
  shapes,
  tracked = false,
}: RouteShapeProps) {
  const route = { shortName: routeShortName, type: routeType };
  const hasMain = mainShapeId !== undefined && mainShapeId in shapes;
  const isMain = (shapeId: string) => !hasMain || shapeId === mainShapeId;
  const shapeIds = Object.keys(shapes).sort((a, b) => Number(isMain(a)) - Number(isMain(b)));

  return (
    <>
      {shapeIds.map((shapeId) => (
        <RouteLine
          color={isMain(shapeId) ? routeBadgeColor(route) : routeSoftColor(route)}
          // Canvas paints in the order lines were added: a line that changes
          // places is added again.
          key={`${shapeId}-${isMain(shapeId) ? 'main' : 'soft'}`}
          positions={shapes[shapeId]}
          tracked={tracked && hasMain && isMain(shapeId)}
        />
      ))}
    </>
  );
});
