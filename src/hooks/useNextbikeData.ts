import { GTFS_API_KEY, GTFS_PROXY_URL } from '../config';

export interface BajsStation {
  active_place: number;
  bike_racks: number;
  /** Nextbike `bike_types`: type id → count at dock (Zagreb hd: 196 classic, 409 child seat). */
  bike_types?: Record<string, number>;
  bikes: number;
  bikes_available_to_rent: number;
  free_racks: number;
  lat: number;
  lng: number;
  maintenance: boolean;
  name: string;
  /** Nextbike station `number` (public id), e.g. for support. */
  place_number?: number;
  uid: number;
}

/** How long Nextbike data is considered fresh; also the poll interval when the hook is enabled. */
export const NEXTBIKE_CACHE_TTL_MS = 60 * 1000;

const NEXTBIKE_ENDPOINT = 'nextbike';

export async function fetchNextbikeFromNetwork(): Promise<BajsStation[]> {
  if (!GTFS_PROXY_URL) {
    throw new Error('GTFS proxy URL is not configured. Set VITE_GTFS_PROXY_URL in your .env file.');
  }

  const nextbikeUrl = `${GTFS_PROXY_URL}/?endpoint=${NEXTBIKE_ENDPOINT}`;
  const headers: Record<string, string> = {};
  if (GTFS_API_KEY) {
    headers['X-API-Key'] = GTFS_API_KEY;
  }

  // API sends Cache-Control: max-age=86400; without this, the browser disk cache
  // can serve stale JSON and polls never see live updates.
  const response = await fetch(nextbikeUrl, { cache: 'no-store', headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch nextbike data: ${response.status}`);
  }

  const payload = await response.json();

  let newStations: BajsStation[] = [];
  if (payload.countries?.[0]?.cities?.[0]) {
    const places = payload.countries[0].cities[0].places || [];
    newStations = places.map((p: Record<string, unknown>) => normalizeBajsPlace(p));
  }

  return newStations;
}

function normalizeBajsPlace(raw: Record<string, unknown>): BajsStation {
  const bikeTypesRaw = raw.bike_types;
  let bike_types: Record<string, number> | undefined;
  if (bikeTypesRaw && typeof bikeTypesRaw === 'object' && !Array.isArray(bikeTypesRaw)) {
    const entries = Object.entries(bikeTypesRaw as Record<string, unknown>)
      .map(([k, v]): [string, number] | null => {
        const n = typeof v === 'number' ? v : Number(v);
        return Number.isFinite(n) && n > 0 ? [k, n] : null;
      })
      .filter((e): e is [string, number] => e !== null);
    if (entries.length > 0) bike_types = Object.fromEntries(entries);
  }

  const placeNo =
    typeof raw.number === 'number' && Number.isFinite(raw.number)
      ? raw.number
      : typeof raw.place_number === 'number' && Number.isFinite(raw.place_number)
        ? raw.place_number
        : undefined;

  return {
    active_place: toInt(raw.active_place),
    bike_racks: toInt(raw.bike_racks),
    bike_types,
    bikes: toInt(raw.bikes),
    bikes_available_to_rent: toInt(raw.bikes_available_to_rent),
    free_racks: toInt(raw.free_racks),
    lat: toFloat(raw.lat),
    lng: toFloat(raw.lng),
    maintenance: Boolean(raw.maintenance),
    name: typeof raw.name === 'string' ? raw.name : '',
    place_number: placeNo,
    uid: toInt(raw.uid),
  };
}

function toFloat(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function toInt(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}
