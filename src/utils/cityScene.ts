import tracksUrl from '../assets/city-tracks.json?url';

/**
 * The welcome screen's picture of Zagreb: recorded ZET vehicles drawing the city
 * with the trails they leave behind (45 minutes, played 45× faster).
 *
 * Plain WebGL, no library. The camera orbits Trg bana Jelačića, which is the
 * origin; x points east, y north, one unit is 4 m, time is in seconds.
 */

export interface CityScene {
  destroy: () => void;
  /** Flies the camera down into the centre. */
  dive: () => void;
  setTheme: (theme: Theme) => void;
}

type Theme = 'dark' | 'light';

/** One vehicle: `[routeId, dx, dy, dt, dx, dy, dt, …]`, each point relative to the last. */
type Track = (number | string)[];

interface Tracks {
  buses: Track[];
  lines: number[][];
  stops: number[];
  trams: Track[];
}

interface Vehicle {
  /** Index of the segment the vehicle was on in the last frame. */
  at: number;
  bus: number;
  /** Flat x, y, t. */
  points: number[];
}

const TURN_SECONDS = 80;
const PLAYBACK_SPEED = 45;
/** How long a trail stays visible, in recorded seconds. */
const TRAIL = 330;
const RECORDING_END = 2690;
/** A moment with full trails; also the still picture for reduced motion. */
const START_AT = 320;
const STILL_AT = 900;
const INTRO_MS = 2600;
export const DIVE_MS = 1000;
const START_YAW = -0.32;
const PITCH = 1.02;

const MAX_PIXEL_RATIO = 2;
/** Frames averaged before deciding whether the device keeps up. */
const PROBE_FRAMES = 45;
const SLOW_FRAME_MS = 24;

const COLORS = {
  dark: { bus: [1, 0.6, 0.32], glow: 0.62, line: [0.36, 0.45, 1, 0.55], tram: [0.86, 0.9, 1] },
  light: { bus: [1, 0.72, 0.48], glow: 0.5, line: [0.78, 0.83, 1, 0.42], tram: [1, 1, 1] },
};

const FOG =
  'uniform float uFar; float fog(float w) { return clamp((uFar - w) / (uFar * .55), 0., 1.); }';

const TRAIL_VERTEX = `
attribute vec4 aPoint; // x, y, time, bus * 2 + top
uniform mat4 uMatrix; uniform float uTime, uTrail, uHeight;
varying float vAge, vTop, vBus, vDepth;
void main() {
  float age = uTime - aPoint.z;
  vBus = step(1.5, aPoint.w);
  vTop = aPoint.w - vBus * 2.;
  vAge = age / uTrail;
  float height = uHeight * mix(1., .42, vBus) * (1. - clamp(vAge, 0., 1.)) * smoothstep(0., 14., age);
  gl_Position = uMatrix * vec4(aPoint.xy, vTop * height, 1.);
  vDepth = gl_Position.w;
}`;
const TRAIL_FRAGMENT = `
precision mediump float;
uniform vec3 uTram, uBus; varying float vAge, vTop, vBus, vDepth; ${FOG}
void main() {
  if (vAge < 0. || vAge > 1.) discard;
  float body = mix(.74, 0., pow(max(vTop, 0.), .6)) + smoothstep(.07, 0., vTop) * .35;
  float a = pow(1. - vAge, 1.35) * body * mix(.86, .66, vBus) * fog(vDepth);
  gl_FragColor = vec4(mix(uTram, uBus, vBus) * a, a);
}`;

const LINE_VERTEX = `
attribute vec2 aPoint; uniform mat4 uMatrix; uniform float uReach; varying float vInside, vDepth;
void main() {
  gl_Position = uMatrix * vec4(aPoint, 0., 1.);
  vInside = (uReach - length(aPoint)) / 160.;
  vDepth = gl_Position.w;
}`;
const LINE_FRAGMENT = `
precision mediump float;
uniform vec4 uColor; varying float vInside, vDepth; ${FOG}
void main() {
  float a = uColor.a * clamp(vInside, 0., 1.) * fog(vDepth);
  gl_FragColor = vec4(uColor.rgb * a, a);
}`;

const DOT_VERTEX = `
attribute vec3 aPoint; // x, y, bus
uniform mat4 uMatrix; uniform float uSize, uReach; varying float vBus, vDepth;
void main() {
  gl_Position = uMatrix * vec4(aPoint.xy, 3., 1.);
  float size = clamp(uSize * mix(1., .62, aPoint.z) / gl_Position.w, 1.6, 260.);
  gl_PointSize = length(aPoint.xy) > uReach ? 0. : size;
  vBus = aPoint.z;
  vDepth = gl_Position.w;
}`;
const DOT_FRAGMENT = `
precision mediump float;
uniform vec3 uTram, uBus; uniform float uGlow, uAlpha; varying float vBus, vDepth; ${FOG}
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float g = max(0., 1. - d);
  float a = mix(1. - smoothstep(.78, 1., d), g * g * g, uGlow) * uAlpha * fog(vDepth);
  gl_FragColor = vec4(mix(uTram, uBus, vBus) * a, a * (1. - uGlow * .7));
}`;

/**
 * Starts drawing into `canvas`. Resolves to `null` when the device cannot draw
 * it (no WebGL, no data); `onLost` fires if the picture disappears later.
 */
export async function startCityScene(
  canvas: HTMLCanvasElement,
  options: { onLost: () => void; signal: AbortSignal; still: boolean; theme: Theme }
): Promise<CityScene | null> {
  const { onLost, signal, still } = options;
  let gl: null | WebGLRenderingContext = null;
  try {
    gl = canvas.getContext('webgl', { antialias: true, depth: false });
  } catch {
    // Treated like a missing context below.
  }
  if (!gl) return null;

  let data: Tracks;
  try {
    const response = await fetch(tracksUrl, { signal });
    if (!response.ok) return null;
    data = (await response.json()) as Tracks;
  } catch {
    return null;
  }
  if (signal.aborted || gl.isContextLost()) return null;
  return createScene(canvas, gl, data, { onLost, still, theme: options.theme });
}

function buildLines(lines: number[][]): Float32Array {
  const out: number[] = [];
  for (const line of lines) {
    for (let i = 2; i < line.length; i += 2) {
      const [ax, ay, bx, by] = line.slice(i - 2, i + 2);
      const scale = 2.6 / (Math.hypot(bx - ax, by - ay) || 1);
      const ox = (ay - by) * scale;
      const oy = (bx - ax) * scale;
      out.push(ax + ox, ay + oy, ax - ox, ay - oy, bx + ox, by + oy);
      out.push(bx + ox, by + oy, ax - ox, ay - oy, bx - ox, by - oy);
    }
  }
  return new Float32Array(out);
}

/** Segments ordered by start time, so each frame draws only the stretch still visible. */
function buildTrails(vehicles: Vehicle[]) {
  const segments: { bus: number; i: number; points: number[]; start: number }[] = [];
  let longest = 0;
  for (const { bus, points } of vehicles) {
    for (let i = 3; i < points.length; i += 3) {
      segments.push({ bus, i, points, start: points[i - 1] });
      longest = Math.max(longest, points[i + 2] - points[i - 1]);
    }
  }
  segments.sort((a, b) => a.start - b.start);

  const vertices = new Int16Array(segments.length * 6 * 4);
  let n = 0;
  for (const { bus, i, points } of segments) {
    for (const [from, top] of [
      [i - 3, 0],
      [i - 3, 1],
      [i, 0],
      [i, 0],
      [i - 3, 1],
      [i, 1],
    ]) {
      vertices[n++] = points[from];
      vertices[n++] = points[from + 1];
      vertices[n++] = points[from + 2];
      vertices[n++] = bus * 2 + top;
    }
  }
  const starts = segments.map((s) => s.start);
  return { longest, starts, vertices };
}

/**
 * Column-major projection × view. Pitch 0 looks straight down; `shift` moves the
 * whole picture on screen, away from the text.
 */
function cameraMatrix(
  aspect: number,
  view: { distance: number; pitch: number; shift: number[]; target: number[]; yaw: number }
): Float32Array {
  const { distance, pitch, shift, target, yaw } = view;
  const [cy, sy] = [Math.cos(yaw), Math.sin(yaw)];
  const [cp, sp] = [Math.cos(pitch), Math.sin(pitch)];
  const near = 10;
  const far = 12000;
  const fy = 1 / Math.tan(0.42);
  const fx = fy / aspect;
  const pz = (far + near) / (near - far);
  const column = (x: number, y: number, z: number, w: number) => [
    fx * x - shift[0] * z,
    fy * y - shift[1] * z,
    pz * z + w * ((2 * far * near) / (near - far)),
    -z,
  ];
  const [tx, ty] = target;
  return new Float32Array([
    ...column(cy, -sy * cp, -sy * sp, 0),
    ...column(sy, cy * cp, -cy * sp, 0),
    ...column(0, sp, cp, 0),
    ...column(
      -(cy * tx + sy * ty),
      sy * cp * tx - cy * cp * ty,
      sy * sp * tx + cy * sp * ty - distance,
      1
    ),
  ]);
}

function createProgram(gl: WebGLRenderingContext, vertex: string, fragment: string) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  // Every program has one attribute; keeping it at 0 means it is enabled once.
  gl.bindAttribLocation(program, 0, 'aPoint');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

  const uniforms = new Map<string, null | WebGLUniformLocation>();
  const at = (name: string) => {
    if (!uniforms.has(name)) uniforms.set(name, gl.getUniformLocation(program, name));
    return uniforms.get(name) ?? null;
  };
  return { at, program };
}

function createScene(
  canvas: HTMLCanvasElement,
  gl: WebGLRenderingContext,
  data: Tracks,
  options: { onLost: () => void; still: boolean; theme: Theme }
): CityScene | null {
  const { onLost, still } = options;
  let theme = options.theme;

  const trailProgram = createProgram(gl, TRAIL_VERTEX, TRAIL_FRAGMENT);
  const lineProgram = createProgram(gl, LINE_VERTEX, LINE_FRAGMENT);
  const dotProgram = createProgram(gl, DOT_VERTEX, DOT_FRAGMENT);
  if (!trailProgram || !lineProgram || !dotProgram) return null;

  const vehicles = [...readVehicles(data.buses, 1), ...readVehicles(data.trams, 0)];
  const trails = buildTrails(vehicles);
  const lines = buildLines(data.lines);
  const stopCount = data.stops.length / 2;
  const stops = new Float32Array(stopCount * 3);
  for (let i = 0; i < stopCount; i++) stops.set(data.stops.slice(i * 2, i * 2 + 2), i * 3);
  const heads = new Float32Array(vehicles.length * 3);

  const upload = (content: Float32Array | Int16Array, usage: number) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, content, usage);
    return buffer;
  };
  const trailBuffer = upload(trails.vertices, gl.STATIC_DRAW);
  const lineBuffer = upload(lines, gl.STATIC_DRAW);
  const stopBuffer = upload(stops, gl.STATIC_DRAW);
  const headBuffer = upload(heads, gl.DYNAMIC_DRAW);

  gl.enableVertexAttribArray(0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  let time = still ? STILL_AT : START_AT;
  let yaw = START_YAW;
  let yawTarget = yaw;
  let pitch = PITCH;
  let pitchTarget = pitch;
  let intro = still ? 1 : 0;
  let diveProgress = 0;
  let diving = false;
  let drag: null | { pitch: number; x: number; y: number; yaw: number } = null;
  let request = 0;
  let last = 0;
  let onScreen = true;
  let probed = 0;
  let probedMs = 0;

  /** Puts every vehicle where it was at `time`; returns how many are out. */
  const placeHeads = () => {
    let n = 0;
    for (const vehicle of vehicles) {
      const { bus, points } = vehicle;
      if (time < points[2] || time > points[points.length - 1]) continue;
      let i = vehicle.at;
      if (points[i + 2] > time) i = 0;
      while (i + 6 < points.length && points[i + 5] < time) i += 3;
      vehicle.at = i;
      const k = Math.min(1, (time - points[i + 2]) / (points[i + 5] - points[i + 2] || 1));
      heads[n++] = points[i] + (points[i + 3] - points[i]) * k;
      heads[n++] = points[i + 1] + (points[i + 4] - points[i + 1]) * k;
      heads[n++] = bus;
    }
    return n / 3;
  };

  const draw = () => {
    const width = Math.round(canvas.clientWidth * pixelRatio);
    const height = Math.round(canvas.clientHeight * pixelRatio);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const wide = width > height;
    const eased = 1 - Math.pow(1 - intro, 3.4);
    const grown = Math.min(1, intro * 1.9);
    const reach = grown * 3800;
    const near = diveProgress * diveProgress * (3 - 2 * diveProgress);
    const away = 1 - near;
    const distance = (wide ? 3000 : 3300) * (1.28 - 0.28 * eased) * away + 170 * near;
    const matrix = cameraMatrix(width / height, {
      distance,
      pitch: (pitch + 0.16 * Math.sin(eased * Math.PI)) * away + 0.1 * near,
      shift: wide ? [0.34 * away, 0.12 * away] : [0.02 * away, 0.42 * away],
      target: wide ? [-80 * away, 150 * away] : [0, -60 * away],
      yaw: yaw * away,
    });
    const colors = COLORS[theme];
    const activate = (p: typeof dotProgram) => {
      gl.useProgram(p.program);
      gl.uniformMatrix4fv(p.at('uMatrix'), false, matrix);
      gl.uniform1f(p.at('uFar'), distance * 2.3 + 900);
    };

    activate(lineProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(lineProgram.at('uReach'), reach);
    gl.uniform4fv(lineProgram.at('uColor'), colors.line);
    gl.drawArrays(gl.TRIANGLES, 0, lines.length / 2);

    activate(trailProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, trailBuffer);
    gl.vertexAttribPointer(0, 4, gl.SHORT, false, 0, 0);
    gl.uniform1f(trailProgram.at('uTime'), time);
    gl.uniform1f(trailProgram.at('uTrail'), TRAIL);
    gl.uniform1f(trailProgram.at('uHeight'), (wide ? 160 : 195) * (1 - 0.8 * near) * grown);
    gl.uniform3fv(trailProgram.at('uTram'), colors.tram);
    gl.uniform3fv(trailProgram.at('uBus'), colors.bus);
    const first = lowerBound(trails.starts, time - TRAIL - trails.longest);
    const end = lowerBound(trails.starts, time);
    if (end > first) gl.drawArrays(gl.TRIANGLES, first * 6, (end - first) * 6);

    activate(dotProgram);
    gl.uniform1f(dotProgram.at('uReach'), reach);
    gl.uniform3fv(dotProgram.at('uTram'), colors.tram);
    gl.uniform3fv(dotProgram.at('uBus'), colors.bus);
    const scale = height * (wide ? 1 : 0.88);
    const dots = (count: number, size: number, glow: number, alpha: number) => {
      gl.uniform1f(dotProgram.at('uSize'), scale * size);
      gl.uniform1f(dotProgram.at('uGlow'), glow);
      gl.uniform1f(dotProgram.at('uAlpha'), alpha);
      gl.drawArrays(gl.POINTS, 0, count);
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, stopBuffer);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    dots(stopCount, 14, 0, 0.5 * away);
    const out = placeHeads();
    gl.bindBuffer(gl.ARRAY_BUFFER, headBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, heads);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    dots(out, 150, 1, colors.glow * (1 - near * 0.6));
    dots(out, 32, 0, 1);
  };

  /** Lowers the resolution, never the motion, on devices that cannot keep up. */
  const probe = (elapsed: number) => {
    // Long gaps are the page being busy or hidden, not slow drawing.
    if (elapsed > 200 || pixelRatio <= 1) return;
    probedMs += elapsed;
    if (++probed < PROBE_FRAMES) return;
    if (probedMs / probed > SLOW_FRAME_MS) pixelRatio = Math.max(1, pixelRatio * 0.75);
    probed = 0;
    probedMs = 0;
  };

  const frame = (now: number) => {
    request = requestAnimationFrame(frame);
    const elapsed = last ? now - last : 0;
    last = now;
    probe(elapsed);
    const dt = Math.min(0.05, elapsed / 1000);
    time += dt * PLAYBACK_SPEED;
    if (time > RECORDING_END + TRAIL) time = 0;
    intro = Math.min(1, intro + (dt * 1000) / INTRO_MS);
    if (diving) diveProgress = Math.min(1, diveProgress + elapsed / DIVE_MS);
    else if (!drag) {
      const turn = ((Math.PI * 2) / TURN_SECONDS) * dt * intro;
      yaw += turn;
      yawTarget += turn;
    }
    const follow = 1 - Math.exp(-dt * 4.4);
    yaw += (yawTarget - yaw) * follow;
    pitch += (pitchTarget - pitch) * follow;
    draw();
  };

  const run = () => {
    cancelAnimationFrame(request);
    last = 0;
    if (still) draw();
    else if (onScreen) request = requestAnimationFrame(frame);
  };

  const onDown = (e: PointerEvent) => {
    if (still || diving) return;
    drag = { pitch: pitchTarget, x: e.clientX, y: e.clientY, yaw: yawTarget };
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    yawTarget = drag.yaw + (e.clientX - drag.x) * 0.004;
    // A finger moving up or down scrolls the page.
    if (e.pointerType === 'mouse') {
      pitchTarget = Math.max(0.35, Math.min(1.2, drag.pitch - (e.clientY - drag.y) * 0.003));
    }
  };
  const onUp = () => {
    drag = null;
  };
  const lost = () => {
    cancelAnimationFrame(request);
    onLost();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('webglcontextlost', lost);

  // Nothing is drawn once the visitor scrolls on to the sections below.
  const visibility = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    run();
  });
  visibility.observe(canvas);
  const resize = new ResizeObserver(() => still && draw());
  resize.observe(canvas);
  run();

  return {
    destroy: () => {
      cancelAnimationFrame(request);
      visibility.disconnect();
      resize.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('webglcontextlost', lost);
      for (const b of [trailBuffer, lineBuffer, stopBuffer, headBuffer]) gl.deleteBuffer(b);
      for (const p of [trailProgram, lineProgram, dotProgram]) gl.deleteProgram(p.program);
    },
    dive: () => {
      // Unwind whole turns, so the camera takes the short way round to north.
      const turns = Math.round(yaw / (Math.PI * 2)) * Math.PI * 2;
      yaw -= turns;
      yawTarget = yaw;
      drag = null;
      diving = true;
    },
    setTheme: (next) => {
      theme = next;
      if (still) draw();
    },
  };
}

/** Index of the first value in a sorted list that is not below `value`. */
function lowerBound(sorted: number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (sorted[mid] < value) low = mid + 1;
    else high = mid;
  }
  return low;
}

function readVehicles(tracks: Track[], bus: number): Vehicle[] {
  return tracks.map((track) => {
    const points: number[] = [];
    let [x, y, t] = [0, 0, 0];
    for (let i = 1; i < track.length; i += 3) {
      x += Number(track[i]);
      y += Number(track[i + 1]);
      t += Number(track[i + 2]);
      points.push(x, y, t);
    }
    return { at: 0, bus, points };
  });
}
