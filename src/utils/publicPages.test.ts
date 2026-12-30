import { describe, expect, it } from 'vitest';

import type { Stop } from './gtfs';

import { findStationPlatform, isPublicPagePath, stationSlug } from './publicPages';

const stop = (id: string, name: string, extra: Partial<Stop> = {}): Stop => ({
  code: '',
  id,
  lat: 45.8,
  locationType: 0,
  lon: 15.9,
  name,
  parentStation: id.split('_')[0],
  ...extra,
});

describe('stationSlug', () => {
  it('drops Croatian accents, punctuation and case', () => {
    expect(stationSlug('Trg bana J. Jelačića')).toBe('trg-bana-j-jelacica');
    expect(stationSlug('Trg dr. F. Tuđmana')).toBe('trg-dr-f-tudmana');
    expect(stationSlug('Voćarska-Babonićeva')).toBe('vocarska-baboniceva');
  });
});

describe('findStationPlatform', () => {
  const stops = [
    stop('1043', 'Kvaternikov trg', { locationType: 1, parentStation: null }),
    stop('1043_53', 'Kvaternikov trg', { terminus: true }),
    stop('1043_24', 'Kvaternikov trg'),
    stop('100_1', 'Kralji'),
    stop('200_1', 'Kralji'),
    stop('492_23', 'Ulica Črnomerec 46'),
    stop('46_1', 'Ulica Črnomerec'),
    stop('300_1', 'Kraj', { terminus: true }),
  ];

  it('opens a platform, not the station, and skips one nothing departs from', () => {
    expect(findStationPlatform(stops, 'kvaternikov-trg')?.id).toBe('1043_24');
  });

  it('still opens a station that has only an end-of-line platform', () => {
    expect(findStationPlatform(stops, 'kraj')?.id).toBe('300_1');
  });

  it('tells distant namesakes apart by the station id at the end', () => {
    expect(findStationPlatform(stops, 'kralji-200')?.id).toBe('200_1');
  });

  it('does not mistake a number in the name for a station id', () => {
    expect(findStationPlatform(stops, 'ulica-crnomerec-46')?.id).toBe('492_23');
  });

  it('returns null for an unknown station', () => {
    expect(findStationPlatform(stops, 'nema-je')).toBeNull();
    expect(findStationPlatform(stops, 'kralji-999')).toBeNull();
  });
});

describe('isPublicPagePath', () => {
  it('matches station and line pages only', () => {
    expect(isPublicPagePath('/stanica/kvaternikov-trg')).toBe(true);
    expect(isPublicPagePath('/linija/11')).toBe(true);
    expect(isPublicPagePath('/stanica/')).toBe(false);
    expect(isPublicPagePath('/cycling')).toBe(false);
  });
});
