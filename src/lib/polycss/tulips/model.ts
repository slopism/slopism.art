import type { Vec3 } from "@layoutit/polycss";

export type Triangle = { vertices: Vec3[]; color: string };

// Coordinates are in gallery space. X is depth, Y runs along the wall, Z points up.
const { sin, cos, pow, PI } = Math,
  rad = PI / 180;
const plus = (p: Vec3, q: Vec3): Vec3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]],
  sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]],
  mul = (p: Vec3, k: number): Vec3 => [p[0] * k, p[1] * k, p[2] * k];
const cross = ([x, y, z]: Vec3, [a, b, c]: Vec3): Vec3 => [y * c - z * b, z * a - x * c, x * b - y * a];
const dot = (p: Vec3, q: Vec3) => p.reduce((s, n, i) => s + n * q[i], 0);
const unit = (p: Vec3) => mul(p, 1 / (Math.hypot(...p) || 1));
const mix = (p: Vec3, q: Vec3, t: number) => plus(mul(p, 1 - t), mul(q, t));
const color = (c: string): Vec3 => [
  parseInt(c.slice(0, 2), 16),
  parseInt(c.slice(2, 4), 16),
  parseInt(c.slice(4, 6), 16),
];
const hex = (c: number[]) =>
  "#" +
  c
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
const cubic = (t: number, a: number, b: number, c: number, d: number) =>
  a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
const saturate = (t: number) => Math.max(0, Math.min(1, t));
const sun = unit([0.72, -0.58, 1.02]);
const halfVector = unit(plus(sun, [1, 0, 0]));
export const flowers = [
  {
    name: "red, in bloom",
    note: "no stripe",
    root: "641029",
    main: "e21128",
    edge: "ff6050",
    light: "ffb08d",
    open: 0.29,
    tilt: 18,
    lean: -12,
    turn: 25,
    size: 1.48,
    curve: 0.14,
    twist: 0.1,
  },
  {
    name: "white & red, open",
    note: "very striped",
    root: "feb939",
    main: "fff2cb",
    edge: "fffcdf",
    light: "ffffff",
    stripe: "e61030",
    open: 0.95,
    tilt: 47,
    lean: 11,
    turn: 10,
    size: 1.05,
    curve: -0.1,
    twist: 0.35,
  },
  {
    name: "yellow, bud",
    note: "no stripe",
    root: "9d9624",
    main: "ffae09",
    edge: "ffe750",
    light: "fff29d",
    open: 0.025,
    tilt: 7,
    lean: 20,
    turn: -28,
    size: 1.38,
    curve: -0.29,
    twist: 0.18,
  },
  {
    name: "pink, in bloom",
    note: "pale edge",
    root: "6e133b",
    main: "e61d61",
    edge: "ffd2dc",
    light: "ff94b1",
    open: 0.48,
    tilt: 32,
    lean: 15,
    turn: -16,
    size: 1.28,
    curve: -0.17,
    twist: -0.14,
  },
  {
    name: "white, opening",
    note: "no stripe",
    root: "9f9e48",
    main: "ffefdc",
    edge: "fffde7",
    light: "ffffff",
    open: 0.24,
    tilt: 15,
    lean: -17,
    turn: 66,
    size: 1.42,
    curve: 0.3,
    twist: 0.24,
  },
  {
    name: "orange, open",
    note: "striped",
    root: "7d2314",
    main: "ff7725",
    edge: "ffcf3d",
    light: "ffdf97",
    stripe: "d6191c",
    open: 0.82,
    tilt: 52,
    lean: -12,
    turn: -52,
    size: 1.06,
    curve: 0.13,
    twist: 0.25,
  },
];
export function bloom(f: (typeof flowers)[number], detail = false) {
  const polys: Triangle[] = [];
  const { size, open, tilt, lean, turn, curve, twist } = f;
  const a = tilt * rad,
    b = lean * rad;
  const up: Vec3 = [sin(a) * cos(b), sin(b), cos(a) * cos(b)],
    front: Vec3 = [cos(a), 0, -sin(a)],
    side: Vec3 = cross(up, front);
  const origin: Vec3 = [0.49 + open * 0.11, -sin(b) * size * 0.6, -0.56 + open * 0.29];
  const world = (x: number, y: number, z: number) =>
    plus(origin, plus(mul(front, x), plus(mul(side, y), mul(up, z))));
  const polar = (r: number, t: number, z: number) =>
    world(size * r * cos(t), size * r * sin(t), size * z);
  function face(p: Vec3, q: Vec3, r: Vec3, base: Vec3, two = false) {
    const n = unit(cross(sub(q, p), sub(r, p)));
    function paint(n: Vec3, vertices: Vec3[]) {
      // Diffuse and transmitted light give both sides of the thin petals colour.
      if (n[0] < -0.87) return;
      const lambert = dot(n, sun);
      const gain = 0.66 + 0.41 * Math.max(lambert, 0) + 0.07 * Math.max(-lambert, 0) + 0.07 * n[0];
      const gloss = pow(Math.max(0, dot(n, halfVector)), 11) * 26;
      polys.push({ vertices, color: hex(base.map((v, i) => v * gain + gloss * (1 - i * 0.1))) });
    }
    paint(n, [p, q, r]);
    if (two) paint(mul(n, -1), [p, r, q]);
  }
  function tube(
    fn: (t: number) => Vec3,
    radius: (t: number) => number,
    base: (t: number) => Vec3,
    n: number,
    segments: number,
  ) {
    let rows: Vec3[] = [];
    for (let j = 0; j <= segments; j++) {
      const t = j / segments,
        p = fn(t),
        axis = unit(sub(fn(t + 0.001), fn(t - 0.001)));
      const u = unit(cross(axis, [0, 1, 0])),
        v = cross(axis, u);
      const row = Array.from({ length: n }, (_, i) =>
        plus(p, mul(plus(mul(u, cos((2 * PI * i) / n)), mul(v, sin((2 * PI * i) / n))), radius(t))),
      );
      if (j)
        for (let i = 0; i < n; i++) {
          const k = (i + 1) % n;
          const c = base(t);
          face(rows[i], rows[k], row[i], c);
          face(row[i], rows[k], row[k], c);
        }
      rows = row;
    }
    for (let i = 1; i < n - 1; i++) face(rows[0], rows[i], rows[i + 1], base(1));
  }
  const stalk = (t: number): Vec3 => [
    cubic(t, 0.033, 0.22, origin[0] - 0.24 * sin(a), origin[0]),
    cubic(t, curve * 1.3, curve * 0.45, origin[1] - sin(b) * 0.36, origin[1]),
    cubic(t, -1.17, -0.87, origin[2] - 0.26, origin[2]),
  ];
  tube(
    stalk,
    (t) => 0.047 + 0.017 * t,
    (t) => mix([96, 125, 42], [175, 184, 80], t),
    8,
    6,
  );
  const base = color(f.root),
    mid = color(f.main),
    edge = color(f.edge),
    light = color(f.light),
    stripe = f.stripe && color(f.stripe);
  if (open > 0.42) {
    for (let k = 0; k < 6; k++) {
      const th = (k * PI) / 3 + turn * rad;
      tube(
        (t) => polar(0.05 + 0.098 * t, th, 0.04 + t * 0.39),
        () => 0.015,
        () => [222, 161, 39],
        4,
        1,
      );
      tube(
        (t) => polar(0.15 + 0.04 * t, th, 0.4 + t * 0.15),
        (t) => 0.033 - 0.008 * t,
        () => [54, 27, 34],
        5,
        1,
      );
    }
    tube(
      (t) => polar(0.001, 0, 0.03 + t * 0.49),
      (t) => 0.046 - 0.023 * t,
      () => [204, 208, 99],
      6,
      1,
    );
    for (let i = 0; i < 3; i++)
      tube(
        (t) => polar(0.06 * t, (i * 2 * PI) / 3, 0.51 + 0.026 * t),
        (t) => 0.022 + 0.008 * t,
        () => [255, 226, 100],
        4,
        1,
      );
  }
  const segments = detail ? 13 : 8,
    columns = detail ? 12 : 7;
  for (let k = 0; k < 6; k++) {
    const outer = k % 2,
      theta = (k * PI) / 3 + turn * rad,
      s = sin(k * 413.6 + turn);
    const flare = Math.max(0, open - 0.085 + 0.15 * outer + 0.056 * s);
    const height = (1 - 0.22 * flare ** 2) * (1 - 0.035 * outer + 0.035 * s);
    const tone = 1 + 0.045 * cos(3.21 * k);
    function point(t: number, u: number) {
      const ang =
        theta +
        twist * t +
        0.08 * s * t * t +
        u * (0.57 + 0.52 * pow(Math.max(0, sin(PI * pow(t, 0.74))), 0.48)) * (1 - 0.38 * flare * t);
      const r =
        cubic(t, 0.046, 0.47 + 0.28 * flare, 0.455 + 0.19 * flare, 0.186 + 0.76 * flare) *
          (0.88 + 0.13 * outer + 0.06 * s) *
          (1 - 0.095 * u * u) +
        0.009 * cos(6.7 * u + theta * 2) * t * t;
      const tip =
        pow(t, 4) *
        (0.044 * u ** 4 + 0.009 * cos(6 * u + theta) + 0.021 * u * s + flare * 0.013 * cos(14 * u + k));
      const h = cubic(t, 0.005, 0.072, 0.77, height) - tip + 0.02 * u * u * sin(PI * t);
      return polar(r, ang, h);
    }
    function dye(t: number, u: number) {
      let c = mix(base, mid, saturate(t * 2.7 + 0.05));
      c = mix(c, light, 0.24 * t + 0.082 * cos(u * 9 + k) + 0.12 * u * u);
      c = mix(c, edge, saturate((t - 0.75) * 3.35 + 0.32 * u * u));
      if (stripe) {
        const brush = u + 0.15 * sin(t * 4 + theta);
        const w = 0.85 - 0.78 * t + 0.11 * sin(k * 7 + u * 10) + 0.14 * sin(16 * u + theta);
        const strength =
          saturate((w - Math.abs(brush)) * 7) +
          0.63 * saturate((0.09 - Math.abs(brush + 0.58)) * 15) * t;
        c = mix(c, stripe, saturate(strength * saturate(t * 4)));
      }
      return mul(c, tone * (0.83 + 0.18 * Math.sqrt(t)) * (0.98 + 0.03 * cos(20 * u + k)));
    }
    let prev: Vec3[] = [];
    for (let j = 0; j <= segments; j++) {
      const row = Array.from({ length: columns + 1 }, (_, i) =>
        point(j / segments, (2 * i) / columns - 1),
      );
      if (j)
        for (let i = 0; i < columns; i++) {
          const c = dye((j - 0.5) / segments, (2 * i + 1) / columns - 1);
          face(prev[i], prev[i + 1], row[i], c, true);
          face(row[i], prev[i + 1], row[i + 1], c, true);
        }
      prev = row;
    }
  }
  return polys;
}
