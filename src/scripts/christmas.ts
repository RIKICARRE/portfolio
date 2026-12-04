// Navidad en píxeles: una tira de luces con bolas colgando (arriba) y nieve cayendo (todo el
// viewport), más un montón de nieve al pie. Dos canvas de baja resolución escalados sin suavizado,
// igual que el fondo. Para quitarlo: borrar este archivo, christmas.css y sus dos usos en Home.astro.

import { mulberry } from './backdrop';

type RGB = [number, number, number];

// Excepción estacional a la regla de un solo matiz: sólo las bombillas y las bolas llevan color.
const BULBS: RGB[] = [
  [255, 77, 77],
  [255, 176, 0],
  [61, 242, 255],
  [255, 90, 209],
  [195, 242, 59],
];
const WIRE: RGB = [106, 156, 40];
const CAP: RGB = [134, 187, 45];
const BLOOM: RGB = [233, 255, 168];

const BODY = ['.#.', '###', '###', '.#.'];

function pixelCanvas(cls: string) {
  const canvas = document.createElement('canvas');
  canvas.className = cls;
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  return canvas;
}

// ---------- Luces y bolas ----------

function startLights(reduce: boolean, covered: () => boolean) {
  const canvas = pixelCanvas('xmas-lights');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const PX = 4;
  const ROWS = 38;
  let W = 0;
  let img: ImageData;
  let wireY: number[] = [];
  let bulbs: { x: number; y: number; c: RGB }[] = [];
  let balls: { x: number; len: number; r: number; c: RGB; kind: number; ph: number }[] = [];

  function set(x: number, y: number, c: RGB, a: number) {
    if (x < 0 || y < 0 || x >= W || y >= ROWS) return;
    const i = (y * W + x) * 4;
    const na = Math.min(255, a * 255);
    if (na > img.data[i + 3]) {
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = na;
    }
  }

  function layout() {
    const rnd = mulberry(2026);
    const small = innerWidth <= 820;
    W = Math.max(8, Math.ceil((innerWidth - 24) / PX));
    canvas.width = W;
    canvas.height = ROWS;
    canvas.style.width = W * PX + 'px';
    canvas.style.height = ROWS * PX + 'px';
    img = ctx!.createImageData(W, ROWS);

    // el cable cuelga en festones entre anclajes
    const swags = Math.max(2, Math.round((W * PX) / (small ? 220 : 300)));
    const sag = small ? 4 : 6;
    wireY = Array.from({ length: W }, (_, x) => {
      const u = ((x / W) * swags) % 1;
      return Math.round(1 + sag * (1 - (2 * u - 1) ** 2));
    });

    bulbs = [];
    for (let x = 4, i = 0; x < W - 3; x += 7, i++) bulbs.push({ x, y: wireY[x], c: BULBS[i % BULBS.length] });

    // el OSD (play, volumen, timecode) ocupa los extremos: ahí las bolas cuelgan largas, por debajo de él;
    // en el hueco central pueden colgar a cualquier altura
    const count = small ? 4 : Math.min(9, Math.max(5, Math.round(W / 42)));
    const freeFrom = small ? 0.68 : 0.58;
    const freeTo = small ? 1 : 0.84;
    balls = Array.from({ length: count }, (_, k) => {
      const x = Math.round(((k + 0.5 + (rnd() - 0.5) * 0.5) * W) / count);
      const free = x >= W * freeFrom && x <= W * freeTo;
      return {
        x: Math.min(W - 5, Math.max(4, x)),
        len: free ? 3 + Math.floor(rnd() * 11) : 12 + Math.floor(rnd() * 3),
        r: small || rnd() < 0.4 ? 3 : 4,
        c: BULBS[(k * 2 + 1) % BULBS.length],
        kind: k % 3,
        ph: rnd() * 6.28,
      };
    });
  }

  function bulb(b: (typeof bulbs)[number], lit: boolean) {
    const a = lit ? 1 : 0.28;
    set(b.x, b.y + 1, WIRE, 0.95);
    const cy = b.y + 4;
    BODY.forEach((row, ry) => {
      for (let rx = 0; rx < 3; rx++) if (row[rx] === '#') set(b.x - 1 + rx, b.y + 2 + ry, b.c, a);
    });
    if (!lit) return;
    set(b.x - 1, b.y + 3, BLOOM, 0.85);
    for (let dy = -3; dy <= 5; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.hypot(dx, dy * 0.9);
        if (d < 4.6) set(b.x + dx, cy + dy, b.c, 0.22 * (1 - d / 4.6));
      }
  }

  function ball(b: (typeof balls)[number], t: number) {
    const sway = reduce ? 0 : Math.round(Math.sin(t / 1100 + b.ph) * 1.6);
    const ay = wireY[b.x];
    const cx = b.x + sway;
    const cy = ay + b.len + 2 + b.r;
    for (let k = 1; k <= b.len; k++) set(b.x + Math.round((sway * k) / (b.len + b.r)), ay + k, WIRE, 0.9);
    for (let dx = -1; dx <= 1; dx++) set(cx + dx, ay + b.len + 1, CAP, 1);
    for (let dy = -b.r; dy <= b.r; dy++)
      for (let dx = -b.r; dx <= b.r; dx++) {
        if (dx * dx + dy * dy > b.r * b.r + b.r * 0.5) continue;
        let c = b.c;
        if (dx + dy > b.r * 0.6) c = [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6];
        if (b.kind === 1 && dy === 0) c = BLOOM;
        if (b.kind === 2 && dx % 2 === 0 && dy % 2 === 0 && dy !== 0) c = BLOOM;
        if (dx === -1 && dy === -b.r + 1) c = BLOOM;
        set(cx + dx, cy + dy, c, 0.96);
      }
  }

  function frame(t: number) {
    img.data.fill(0);
    const phase = reduce ? 0 : Math.floor(t / 650);
    const pattern = Math.floor(phase / 10) % 3;
    for (let x = 0; x < W; x++) set(x, wireY[x], WIRE, 0.95);
    bulbs.forEach((b, i) => {
      const lit =
        reduce ||
        (pattern === 0 ? (i + phase) % 3 !== 0 : pattern === 1 ? (i + phase) % 2 === 0 : i % 2 === 0 || phase % 2 === 0);
      bulb(b, lit);
    });
    balls.forEach((b) => ball(b, t));
    ctx!.putImageData(img, 0, 0);
  }

  layout();
  addEventListener('resize', () => {
    layout();
    frame(performance.now());
  });

  if (reduce) {
    frame(0);
    return;
  }
  // 10 fps bastan: los cambios son por pasos, como una tira de bombillas de verdad
  const loop = (t: number) => {
    if (!document.hidden && !covered()) frame(t);
    setTimeout(() => requestAnimationFrame(loop), 90);
  };
  requestAnimationFrame(loop);
}

// ---------- Nieve ----------

function startSnow(reduce: boolean, covered: () => boolean) {
  const canvas = pixelCanvas('xmas-snow');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const S = 3;
  let W = 0;
  let H = 0;
  let drift: ImageData;
  let flakes: { x: number; y: number; z: number; v: number; ph: number; amp: number; fr: number }[] = [];
  const rnd = mulberry(1225);

  function resize() {
    W = Math.max(1, Math.ceil(innerWidth / S));
    H = Math.max(1, Math.ceil(innerHeight / S));
    canvas.width = W;
    canvas.height = H;

    // montón de nieve al pie, por encima del bisel
    drift = ctx!.createImageData(W, H);
    const px = (x: number, y: number, a: number) => {
      if (y < 0 || y >= H) return;
      const i = (y * W + x) * 4;
      drift.data[i] = BLOOM[0];
      drift.data[i + 1] = BLOOM[1];
      drift.data[i + 2] = BLOOM[2];
      drift.data[i + 3] = a * 255;
    };
    for (let x = 0; x < W; x++) {
      const h = 2 + Math.round(((Math.sin(x * 0.09) + Math.sin(x * 0.23 + 2) + 2) / 4) * 2);
      const top = H - 4 - h;
      px(x, top, 0.85);
      for (let y = top + 1; y < H; y++) if ((x + y) % 2 === 0) px(x, y, 0.5);
    }

    const count = innerWidth <= 820 ? 55 : 110;
    flakes = Array.from({ length: count }, () => {
      const r = rnd();
      const z = r < 0.55 ? 0 : r < 0.88 ? 1 : 2;
      return {
        x: rnd() * W,
        y: rnd() * H,
        z,
        v: [11, 19, 30][z] * (0.8 + rnd() * 0.4),
        ph: rnd() * 6.28,
        amp: 1 + rnd() * 2.5,
        fr: 0.6 + rnd() * 0.9,
      };
    });
  }

  const ALPHA = [0.45, 0.75, 0.95];
  function draw(t: number, dt: number) {
    ctx!.putImageData(drift, 0, 0);
    for (const f of flakes) {
      if (!reduce) {
        f.y += f.v * dt;
        f.x += (2 + f.z * 1.5) * dt;
        if (f.y > H - 4) {
          f.y = -3;
          f.x = rnd() * W;
        }
        if (f.x > W + 2) f.x = -2;
      }
      const x = Math.round(f.x + (reduce ? 0 : Math.sin((t / 1000) * f.fr + f.ph) * f.amp));
      const y = Math.round(f.y);
      ctx!.fillStyle = `rgba(233,255,168,${ALPHA[f.z]})`;
      if (f.z === 2) {
        ctx!.fillRect(x, y - 1, 1, 3);
        ctx!.fillRect(x - 1, y, 3, 1);
      } else ctx!.fillRect(x, y, 1, 1);
    }
  }

  resize();
  addEventListener('resize', () => {
    resize();
    draw(0, 0);
  });

  if (reduce) {
    draw(0, 0);
    return;
  }
  let last = performance.now();
  const loop = (t: number) => {
    const dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (!document.hidden && !covered()) draw(t, dt);
    setTimeout(() => requestAnimationFrame(loop), 33);
  };
  requestAnimationFrame(loop);
}

export function startChristmas(reduce: boolean) {
  const root = document.documentElement;
  // la puerta PLAY, el loader y la pantalla de apagado tapan todo: no se pinta debajo
  const covered = () =>
    root.classList.contains('has-gate') ||
    (root.classList.contains('has-loader') && !root.classList.contains('loaded')) ||
    root.classList.contains('is-off') ||
    root.classList.contains('is-shutdown');
  startLights(reduce, covered);
  startSnow(reduce, covered);
}
