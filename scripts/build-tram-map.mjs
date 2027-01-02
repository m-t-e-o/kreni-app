/**
 * Draws the day tram network as a diagram for the search screen
 * (src/components/common/search/TramMap.tsx) and writes src/utils/tramMapData.ts.
 *
 * The stretches, the number of stops on each and the way every line runs come
 * from the timetable data; where a junction or an end of a line sits on the
 * 45° grid is decided by hand, in PLACED below. Run it again when the network
 * changes:
 *
 *   yarn build:tram-map <folder with initial.json and route_parent_stops.json>
 *
 * It names every junction that has no place yet.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';

const dataDir = process.argv[2] ?? 'public/data';
const read = (name) => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
const initial = read('initial.json');
const lineStops = read('route_parent_stops.json');

const DAY_LINES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '11', '12', '13', '14', '15', '17'];

/**
 * Station id → [x, y, label, side]. One step is one grid square, y grows north,
 * Trg bana Jelačića is the origin. A label sits right (r), left (l), above (a)
 * or below (b) its station; the second letter says which way the text runs.
 */
const PLACED = {
  98: [-9, 0, 'Črnomerec', 'ar'],
  103: [-5, 0],
  105: [-2, 0],
  106: [0, 0, 'Trg bana Jelačića', 'al'],
  109: [0, -3, 'Glavni kolodvor', 'br'],
  111: [2, -3],
  112: [4, -3],
  113: [5, -4],
  114: [5, -5],
  122: [2, -2],
  124: [2, 0],
  134: [1, 6, 'Gračansko dolje', 'r'],
  163: [5, -1],
  176: [1, 4, 'Mihaljevac', 'r'],
  178: [1, -9, 'Sopot', 'bc'],
  190: [-5, -4],
  192: [9, -1, 'Borongaj', 'r'],
  205: [12, 1, 'Dubec', 'al'],
  208: [10, 1, 'Dubrava', 'bc'],
  224: [-3, -3],
  244: [-9, -5, 'Ljubljanica', 'br'],
  259: [-9, -7, 'Prečko', 'br'],
  271: [-4, -9, 'Savski most', 'l'],
  286: [-4, -8],
  288: [-3, -4],
  299: [3, -1],
  314: [-3, -5],
  316: [-6, -1, 'Zapadni kol.', 'bl'],
  1043: [6, 0],
  1375: [-1, -5],
  1428: [-3, -7],
  1757: [10, -5, 'Žitnjak', 'r'],
  1760: [10, -7, 'Savišće', 'r'],
  1780: [4, -9, 'Zapruđe', 'al'],
  1783: [8, 1],
  2118: [5, -10, 'Kamenarka', 'r'],
};
/** Tržnica Kvatrić is the same square as Kvaternikov trg. */
const SAME_AS = { 303: '1043' };
/** Line 4 reaches Savski most past the student hall. */
const VIA = { '1428-271': '286' };
/** A stretch that is neither straight nor diagonal bends once; the diagonal part starts here. */
const DIAGONAL_AT = {
  '103-224': '103',
  '105-224': '224',
  '106-299': '106',
  '122-112': '112',
  '124-176': '124',
  '190-244': '190',
  '224-190': '190',
  '286-178': '286',
  '286-259': '286',
  '1043-1783': '1043',
  '1780-114': '1780',
};
/** Junctions drawn as ordinary stops: Mašićeva is one only because of the Kvatrić pair. */
const ORDINARY = ['247'];
/** Stations drawn with a ring although no line ends there. */
const ALSO_RINGED = ['106', '109'];

const nameOf = new Map(initial.stops.map((s) => [s.id, s.name]));
const real = (id) => SAME_AS[id] ?? id;
const placed = (id) => PLACED[real(id)] !== undefined;
const sequences = DAY_LINES.map((line) => lineStops[line]['0']);

// Every junction and end of a line needs a place, or the drawing skips it silently.
const neighbours = new Map();
for (const sequence of sequences) {
  sequence.forEach((id, k) => {
    if (!k) return;
    for (const [a, b] of [
      [sequence[k - 1], id],
      [id, sequence[k - 1]],
    ]) {
      neighbours.set(a, (neighbours.get(a) ?? new Set()).add(b));
    }
  });
}
const ends = new Set(sequences.flatMap((s) => [s[0], s[s.length - 1]]).map(real));
const unplaced = [...neighbours]
  .filter(
    ([id, others]) => (others.size !== 2 || ends.has(id)) && !placed(id) && !ORDINARY.includes(id)
  )
  .map(([id]) => `${id} ${nameOf.get(id)}`);

const unruled = new Set();
const stretch = (a, b) => {
  const [ax, ay] = PLACED[a];
  const [bx, by] = PLACED[b];
  const [dx, dy] = [bx - ax, by - ay];
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  if (!diagonal || Math.abs(dx) === Math.abs(dy)) {
    return [
      [ax, ay],
      [bx, by],
    ];
  }
  const from = DIAGONAL_AT[`${a}-${b}`] ?? DIAGONAL_AT[`${b}-${a}`];
  if (!from) unruled.add(`${a}-${b} ${nameOf.get(a)} — ${nameOf.get(b)}`);
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)];
  const bend =
    from === b
      ? [bx - sx * diagonal, by - sy * diagonal]
      : [ax + sx * diagonal, ay + sy * diagonal];
  return [[ax, ay], bend, [bx, by]];
};
const path = (a, b) => {
  const via = VIA[`${a}-${b}`] ?? VIA[`${b}-${a}`];
  return via ? [...stretch(a, via), ...stretch(via, b).slice(1)] : stretch(a, b);
};

/** Stops between two placed stations, keyed by the pair. */
const between = new Map();
const lines = sequences.map((sequence) => {
  const points = [];
  let last = null;
  let skipped = 0;
  for (const raw of sequence) {
    const id = real(raw);
    if (!placed(id)) {
      skipped++;
      continue;
    }
    if (last && last !== id) {
      const key = last < id ? `${last}-${id}` : `${id}-${last}`;
      between.set(key, Math.max(between.get(key) ?? 0, skipped));
      for (const point of path(last, id)) {
        const previous = points[points.length - 1];
        if (!previous || previous[0] !== point[0] || previous[1] !== point[1]) points.push(point);
      }
    }
    last = id;
    skipped = 0;
  }
  return points;
});

const map = {
  labels: Object.values(PLACED)
    .filter((place) => place[2])
    .map(([x, y, text, side]) => ({ side, text, x, y })),
  lines: DAY_LINES.map((name, k) => ({ name, points: lines[k] })),
  rings: Object.entries(PLACED)
    .filter(([id]) => ends.has(id) || ALSO_RINGED.includes(id))
    .map(([, [x, y]]) => [x, y]),
  stretches: [...between]
    .filter(([key]) => !VIA[key] && !VIA[key.split('-').reverse().join('-')])
    .map(([key, stops]) => {
      const [a, b] = key.split('-');
      return { points: stretch(a, b), stops };
    }),
};

if (unplaced.length) console.warn(`No place yet for: ${unplaced.join(', ')}`);
if (unruled.size) console.warn(`No bend rule for: ${[...unruled].join('; ')}`);
const target = 'src/utils/tramMapData.ts';
const source = `/** Written by scripts/build-tram-map.mjs: change the script, not this file. */
import type { TramMapData } from './tramMap';

export const TRAM_MAP: TramMapData = ${JSON.stringify(map)};
`;
writeFileSync(target, await format(source, { ...(await resolveConfig(target)), filepath: target }));
console.log(
  `${map.stretches.length} stretches, ${map.lines.length} lines → src/utils/tramMapData.ts`
);
