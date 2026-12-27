// Fondo de píxeles: estrellas, relieve lunar en tres capas con paralaje de scroll,
// "bugs" a lo Space Invaders a la deriva y paquetes de datos cruzando la pantalla.
// Se pinta en un canvas de baja resolución y se escala sin suavizado.

const PX = 4;

const CRAB = [
  [
    '..#.....#..',
    '...#...#...',
    '..#######..',
    '.##.###.##.',
    '###########',
    '#.#######.#',
    '#.#.....#.#',
    '...##.##...',
  ],
  [
    '..#.....#..',
    '#..#...#..#',
    '#.#######.#',
    '###.###.###',
    '###########',
    '.#########.',
    '..#.....#..',
    '.#.......#.',
  ],
];
const SQUID = [
  [
    '...##...',
    '..####..',
    '.######.',
    '##.##.##',
    '########',
    '..#..#..',
    '.#.##.#.',
    '#.#..#.#',
  ],
  [
    '...##...',
    '..####..',
    '.######.',
    '##.##.##',
    '########',
    '.#.##.#.',
    '#......#',
    '.#....#.',
  ],
];

type RGB = [number, number, number];
const LIME: RGB = [195, 242, 59];
const MID: RGB = [125, 176, 43];
const DEEP: RGB = [90, 135, 33];

export function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// La puerta PLAY, el loader y la pantalla de apagado tapan todo: no se pinta debajo.
export function covered() {
  const c = document.documentElement.classList;
  return (
    c.contains('has-gate') || (c.contains('has-loader') && !c.contains('loaded')) || c.contains('is-off') || c.contains('is-shutdown')
  );
}

export function startBackdrop(canvas: HTMLCanvasElement, reduce: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let W = 0;
  let H = 0;
  let img: ImageData;
  let small = false;
  let mask = new Float32Array(0);
  const rnd = mulberry(1987);

  const stars = Array.from({ length: 110 }, () => ({
    x: rnd(),
    y: rnd(),
    d: 0.2 + rnd() * 0.8,
    ph: rnd() * 6.28,
    big: rnd() > 0.88,
  }));

  const bugs = Array.from({ length: 7 }, (_, i) => ({
    kind: i % 2 ? SQUID : CRAB,
    x: rnd(),
    y: rnd() * 0.7,
    vx: (rnd() - 0.5) * 0.012,
    vy: 0.002 + rnd() * 0.004,
    a: 0.22 + rnd() * 0.2,
  }));

  const packets = Array.from({ length: 5 }, () => ({
    y: 0.12 + rnd() * 0.6,
    x: rnd(),
    v: 0.03 + rnd() * 0.06,
    len: 4 + Math.floor(rnd() * 6),
  }));

  const layers = [
    { base: 0.2, amp: 0.1, k: 0.012, speed: 0.02, color: DEEP, fill: 0.18, line: 0.45, seed: rnd() * 100 },
    { base: 0.13, amp: 0.09, k: 0.02, speed: 0.05, color: MID, fill: 0.26, line: 0.6, seed: rnd() * 100 },
    { base: 0.06, amp: 0.07, k: 0.034, speed: 0.1, color: LIME, fill: 0.34, line: 0.8, seed: rnd() * 100 },
  ].map((L) => ({ ...L, relief: relief(L.k, L.seed) }));

  // El perfil de cada capa se repite cada 20π/k columnas (2.3 y 5.1 dan ciclos enteros ahí):
  // se calcula una vez, entre 0 y 1, y luego sólo se consulta.
  function relief(k: number, seed: number) {
    const n = Math.round((20 * Math.PI) / k);
    return Float32Array.from({ length: n }, (_, x) => {
      const u = x * k;
      const h = Math.sin(u + seed) * 0.5 + Math.sin(u * 2.3 + seed * 1.7) * 0.3 + Math.sin(u * 5.1 + seed * 0.6) * 0.2;
      return h * 0.5 + 0.5;
    });
  }

  // se lee fuera del bucle: scrollHeight fuerza un layout si el DOM cambió en el mismo frame
  let scrollMax = 1;
  const measure = () => {
    scrollMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  };

  function resize() {
    measure();
    // el tamaño sale del canvas (100vh) y no de innerHeight: en móvil éste cambia al esconderse la barra
    const w = Math.max(1, Math.ceil(canvas.clientWidth / PX));
    const h = Math.max(1, Math.ceil(canvas.clientHeight / PX));
    if (w === W && h === H) return;
    W = w;
    H = h;
    canvas.width = W;
    canvas.height = H;
    img = ctx!.createImageData(W, H);
    small = innerWidth <= 820;
    // atenúa el relieve donde va el texto (mitad izquierda en escritorio, todo en móvil)
    mask = Float32Array.from({ length: W }, (_, x) =>
      small ? 0.5 : 0.35 + 0.65 * Math.min(1, Math.max(0, (x / W - 0.3) / 0.3)),
    );
  }

  function set(x: number, y: number, c: RGB, a: number) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    const na = Math.min(255, a * 255);
    if (na > img.data[i + 3]) {
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = na;
    }
  }

  function sprite(frames: string[][], f: number, ox: number, oy: number, a: number) {
    const rows = frames[f];
    for (let y = 0; y < rows.length; y++)
      for (let x = 0; x < rows[y].length; x++) if (rows[y][x] === '#') set(ox + x, oy + y, LIME, a);
  }

  function frame(t: number) {
    img.data.fill(0);
    const sy = scrollY / PX;
    const prog = scrollY / scrollMax;

    for (const s of stars) {
      const y = (((s.y * H - sy * s.d * 0.06) % H) + H) % H;
      const tw = 0.5 + 0.5 * Math.sin(t * 0.0015 + s.ph);
      const a = (0.15 + 0.45 * s.d) * (0.5 + 0.5 * tw);
      const x = s.x * W;
      set(x, y, LIME, a);
      if (s.big) {
        set(x - 1, y, LIME, a * 0.6);
        set(x + 1, y, LIME, a * 0.6);
        set(x, y - 1, LIME, a * 0.6);
        set(x, y + 1, LIME, a * 0.6);
      }
    }

    for (const b of bugs) {
      const x = (((b.x * W + t * b.vx * 0.06 * W * 0.1 + sy * 0.02) % (W + 24)) + W + 24) % (W + 24) - 12;
      const y = (((b.y * H + t * b.vy * 0.01 * H) % (H * 0.85)) + H * 0.85) % (H * 0.85);
      sprite(b.kind, Math.floor(t / 520) % 2, x, y, b.a * mask[Math.min(W - 1, Math.max(0, Math.round(x + 5)))] * (small ? 0.5 : 1));
    }

    for (const p of packets) {
      const x = (((p.x * W + t * p.v * 0.05 * W * 0.2) % (W + 20)) + W + 20) % (W + 20) - 10;
      const y = p.y * H;
      for (let i = 0; i < p.len; i++) set(x - i, y, LIME, 0.75 * (1 - i / p.len));
    }

    layers.forEach((L, li) => {
      const n = L.relief.length;
      const off = Math.round(scrollY * L.speed * 0.06 + t * 0.004 * (li + 1));
      for (let x = 0; x < W; x++) {
        const edge = Math.floor(H - H * (L.base + L.amp * L.relief[(((x + off) % n) + n) % n]));
        const m = mask[x];
        set(x, edge, L.color, L.line * m);
        // trama en damero: de dos en dos, empezando en la primera fila que toca
        for (let y = edge + 1 + ((x + edge + 1 + li) & 1); y < H; y += 2) {
          if ((y - edge) % 3 !== 0) set(x, y, L.color, L.fill * m * (1 - (y - edge) / (H * 0.5)));
        }
      }
    });

    // un destello al cruzar la capa física (final de la página)
    if (prog > 0.9) {
      const k = (prog - 0.9) / 0.1;
      for (let x = 0; x < W; x += 2) set(x, H - 1 - (x % 3), LIME, 0.25 * k);
    }

    ctx!.putImageData(img, 0, 0);
  }

  resize();
  addEventListener('resize', () => {
    resize();
    frame(performance.now());
  });

  if (reduce) {
    frame(0);
    addEventListener('scroll', () => frame(0), { passive: true });
    return;
  }

  // el relieve y los bugs van lentos: unos 16 fps con scroll y 12 en reposo bastan
  // el temporizador evita despertar a la página en cada refresco de pantalla (60-144 Hz)
  const STEP = 50;
  const STEP_IDLE = 75;
  let lastY = scrollY;
  const loop = (t: number) => {
    const moving = scrollY !== lastY;
    lastY = scrollY;
    if (!document.hidden && !covered()) frame(t);
    setTimeout(() => requestAnimationFrame(loop), moving ? STEP : STEP_IDLE);
  };
  requestAnimationFrame(loop);
  addEventListener('load', measure);
  addEventListener('hashchange', measure);
}
