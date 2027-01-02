/**
 * The search screen's picture: Zagreb's day tram network as a diagram, lines at
 * 45° steps like a metro map, with one tram on every line running its real
 * route there and back. Only the middle of the network is in view, fading out
 * towards every edge.
 *
 * Plain 2D canvas. The network itself is in tramMapData.ts, one unit a grid
 * square, y growing north, Trg bana Jelačića the origin.
 */

export interface TramMapData {
  labels: { side: string; text: string; x: number; y: number }[];
  lines: { name: string; points: number[][] }[];
  /** Ends of lines and the two central stations: drawn as a ring. */
  rings: number[][];
  stretches: { points: number[][]; stops: number }[];
}

interface MeasuredPath {
  /** Distance from the start to each point. */
  lengths: number[];
  points: number[][];
  total: number;
}

/** Grid squares across the width of the picture. */
const SQUARES_ACROSS = 9.6;
const MAX_SQUARE_PX = 44;
/** The grid column shown in the middle, and the row at the top edge: just north of Trg bana Jelačića. */
const MIDDLE_COLUMN = 0.7;
const TOP_ROW = 1.5;
/** Rows the picture needs to show both named stations: it shrinks a little when it has less. */
const ROWS_NEEDED = 5.9;
/** The picture thins out towards every edge, over this many pixels at the top and the sides. */
const EDGE_FADE_PX = 34;
/** Grid squares a second. */
const TRAM_SPEED = 0.62;
const INTRO_SECONDS = 1.5;
const MARKER_RADIUS = 9;
/** Same pin as the map's vehicle marker (DIRECTIONAL_PIN_HALF_ANGLE_DEG). */
const PIN_HALF_ANGLE = (48 * Math.PI) / 180;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
/** The network is quieter than the trams on it, which take the mode colour. */
const LINE_COLOR = { dark: '#5f7dff', light: '#2337ff' };

/**
 * Whether a station name drawn at `anchor` with this alignment stays clear of
 * the faded edges: a name cut in half reads worse than no name.
 */
export function fitsAcross(
  anchor: number,
  textWidth: number,
  align: 'center' | 'left' | 'right',
  width: number,
  margin: number
): boolean {
  const left =
    align === 'left' ? anchor : align === 'right' ? anchor - textWidth : anchor - textWidth / 2;
  return left >= margin && left + textWidth <= width - margin;
}

export function measurePath(points: number[][]): MeasuredPath {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(
      lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    );
  }
  return { lengths, points, total: lengths[lengths.length - 1] };
}

export function pointOnPath({ lengths, points, total }: MeasuredPath, distance: number): number[] {
  const d = Math.max(0, Math.min(total, distance));
  let i = 1;
  while (i < lengths.length - 1 && lengths[i] < d) i++;
  const part = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
  const [a, b] = [points[i - 1], points[i]];
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}

/**
 * Starts drawing into `canvas` and returns the function that stops it. The
 * canvas takes its colours from the page: its own background and text colour,
 * and the mode variables for the trams. `bottomSpace` pixels at the bottom are
 * left to whatever lies over the picture there.
 */
export function startTramMap(
  canvas: HTMLCanvasElement,
  data: TramMapData,
  bottomSpace: number
): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const network = document.createElement('canvas');
  const trams = data.lines.map((line, k) => ({
    headStart: (k * 0.37) % 1,
    name: line.name,
    path: measurePath(line.points),
  }));
  const stretches = data.stretches.map((s) => ({ path: measurePath(s.points), stops: s.stops }));

  let [width, height, free, ratio, square, originX, originY] = [0, 0, 0, 1, 16, 0, 0];
  let colors = { ink: '', line: '', mark: '', outline: '', panel: '', text: '' };
  let began = 0;
  let request = 0;
  const x = (gridX: number) => originX + gridX * square;
  const y = (gridY: number) => originY - gridY * square;

  const layout = () => {
    const css = getComputedStyle(canvas);
    const variable = (name: string, fallback: string) =>
      css.getPropertyValue(name).trim() || fallback;
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    colors = {
      ink: variable('--mode-ink', '#ffffff'),
      line: dark ? LINE_COLOR.dark : LINE_COLOR.light,
      mark: variable('--mode-tram', '#2337ff'),
      outline: variable('--mode-outline', '#ffffff'),
      panel: css.backgroundColor,
      text: css.color,
    };
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    free = height - bottomSpace;
    square = Math.min(width / SQUARES_ACROSS, MAX_SQUARE_PX, Math.max(24, free / ROWS_NEEDED));
    originX = width / 2 - MIDDLE_COLUMN * square;
    originY = TOP_ROW * square;
    for (const c of [canvas, network]) {
      c.width = Math.round(width * ratio);
      c.height = Math.round(height * ratio);
    }
    paintNetwork();
  };

  /** Everything that does not move, drawn once. */
  const paintNetwork = () => {
    const c = network.getContext('2d');
    if (!c) return;
    const stroke = lineWidth();
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = colors.line;
    c.lineWidth = stroke;
    for (const { path } of stretches) {
      const p = path.points;
      c.beginPath();
      c.moveTo(x(p[0][0]), y(p[0][1]));
      for (let i = 1; i < p.length - 1; i++) {
        c.arcTo(x(p[i][0]), y(p[i][1]), x(p[i + 1][0]), y(p[i + 1][1]), square * 0.5);
      }
      c.lineTo(x(p[p.length - 1][0]), y(p[p.length - 1][1]));
      c.stroke();
    }

    // Ordinary stops: small marks along each stretch.
    c.fillStyle = colors.panel;
    for (const { path, stops } of stretches) {
      const count = Math.min(stops, Math.floor(path.total / 0.55) - 1);
      for (let i = 1; i <= count; i++) {
        const [px, py] = pointOnPath(path, (path.total * i) / (count + 1));
        c.beginPath();
        c.arc(x(px), y(py), stroke * 0.28, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (const [rx, ry] of data.rings) {
      c.beginPath();
      c.arc(x(rx), y(ry), stroke * 1.25, 0, Math.PI * 2);
      c.fillStyle = colors.panel;
      c.fill();
      c.lineWidth = stroke * 0.6;
      c.stroke();
    }

    c.font = `500 12px ${FONT}`;
    c.fillStyle = colors.text;
    c.textBaseline = 'middle';
    const gap = stroke * 1.5 + 5;
    for (const { side, text, x: lx, y: ly } of data.labels) {
      let [tx, ty] = [x(lx), y(ly)];
      let align: 'center' | 'left' | 'right' = 'left';
      if (side === 'r') tx += gap;
      else if (side === 'l') {
        tx -= gap;
        align = 'right';
      } else {
        ty += side[0] === 'a' ? -gap * 1.15 : gap * 1.25;
        align = side[1] === 'l' ? 'right' : side[1] === 'c' ? 'center' : 'left';
        tx += side[1] === 'l' ? gap * 0.5 : side[1] === 'r' ? -gap * 0.5 : 0;
      }
      if (!fitsAcross(tx, c.measureText(text).width, align, width, EDGE_FADE_PX * 0.7)) continue;
      c.textAlign = align;
      c.fillText(text, tx, ty);
    }
  };

  const lineWidth = () => Math.max(2.2, square * 0.17);

  /** The map's vehicle marker, smaller: a disc drawn out into a pin that points ahead. */
  const drawTram = (px: number, py: number, heading: number, name: string, alpha: number) => {
    const r = MARKER_RADIUS;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(px, py);
    ctx.save();
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.moveTo(0, -r / Math.cos(PIN_HALF_ANGLE));
    ctx.lineTo(-r * Math.sin(PIN_HALF_ANGLE), -r * Math.cos(PIN_HALF_ANGLE));
    ctx.arc(0, 0, r, -Math.PI / 2 - PIN_HALF_ANGLE, -Math.PI / 2 + PIN_HALF_ANGLE, true);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = colors.outline;
    ctx.stroke();
    ctx.fillStyle = colors.mark;
    ctx.fill();
    ctx.restore();
    ctx.font = `bold ${name.length > 1 ? 10 : 11}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colors.ink;
    ctx.fillText(name, 0, 0.5);
    ctx.restore();
  };

  const draw = (now: number) => {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) layout();
    if (!width || !height) return;
    const moving = !still.matches;
    const seconds = moving ? Math.max(0, (now - began) / 1000) : 40;
    const intro = moving ? Math.min(1, seconds / INTRO_SECONDS) : 1;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    if (intro < 1) {
      // The network opens out from Trg bana Jelačića.
      ctx.beginPath();
      ctx.arc(x(0), y(0), (1 - (1 - intro) ** 3) * Math.hypot(width, height), 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = Math.min(1, intro * 2);
    }
    ctx.drawImage(network, 0, 0, width, height);
    ctx.restore();

    const shown = moving ? Math.max(0, Math.min(1, (seconds - 0.9) / 0.9)) : 1;
    if (shown > 0) {
      for (const tram of trams) {
        const at = tramOnPath(tram.path, seconds, TRAM_SPEED, tram.headStart);
        const [px, py] = [x(at.x), y(at.y)];
        if (px < -16 || px > width + 16 || py < -16 || py > free + 16) continue;
        drawTram(px, py, at.heading, tram.name, shown);
      }
    }

    // The picture thins out towards every edge: at the bottom towards what lies
    // over it there, elsewhere so that no line ends at a hard cut.
    ctx.globalCompositeOperation = 'destination-in';
    const down = ctx.createLinearGradient(0, 0, 0, free + 10);
    down.addColorStop(0, 'rgba(0,0,0,0)');
    down.addColorStop(Math.min(0.3, EDGE_FADE_PX / (free + 10)), '#000');
    down.addColorStop(0.84, '#000');
    down.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = down;
    ctx.fillRect(0, 0, width, height);
    const across = ctx.createLinearGradient(0, 0, width, 0);
    const side = Math.min(0.2, EDGE_FADE_PX / width);
    across.addColorStop(0, 'rgba(0,0,0,0)');
    across.addColorStop(side, '#000');
    across.addColorStop(1 - side, '#000');
    across.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  };

  const frame = (now: number) => {
    draw(now);
    if (!still.matches) request = requestAnimationFrame(frame);
  };
  const restart = () => {
    cancelAnimationFrame(request);
    began = performance.now();
    request = requestAnimationFrame(frame);
  };
  // Without motion the picture is drawn once, and again when its size changes.
  const resize = new ResizeObserver(() => {
    if (still.matches) request = requestAnimationFrame(frame);
  });
  resize.observe(canvas);
  still.addEventListener('change', restart);
  restart();

  return () => {
    cancelAnimationFrame(request);
    resize.disconnect();
    still.removeEventListener('change', restart);
  };
}

/**
 * Where a tram is `seconds` into its run there and back, and which way it is
 * going (radians clockwise from north). `headStart` is the share of the whole
 * round trip it has already done at the start.
 */
export function tramOnPath(
  path: MeasuredPath,
  seconds: number,
  speed: number,
  headStart: number
): { heading: number; x: number; y: number } {
  const round = 2 * path.total;
  const along = (headStart * round + seconds * speed) % round;
  const out = along <= path.total;
  const distance = out ? along : round - along;
  const way = out ? 1 : -1;
  const [px, py] = pointOnPath(path, distance);
  // The direction just around the tram, so it turns with the corner.
  const [ax, ay] = pointOnPath(path, distance - 0.18);
  const [bx, by] = pointOnPath(path, distance + 0.18);
  return { heading: Math.atan2((bx - ax) * way, (by - ay) * way), x: px, y: py };
}
