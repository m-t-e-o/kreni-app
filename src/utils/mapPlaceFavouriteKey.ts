/** Stable id for persistence and deduplication. Prefer sourceId when the dataset provides one. */
export function makeMapPlaceFavouriteId(
  scope: string,
  layerId: string,
  lng: number,
  lat: number,
  sourceId?: null | string
): string {
  if (sourceId != null && sourceId !== '') {
    return `${scope}:${layerId}:src:${sourceId}`;
  }
  return `${scope}:${layerId}:${normCoord(lng)}:${normCoord(lat)}`;
}

function normCoord(n: number): string {
  return n.toFixed(5);
}
