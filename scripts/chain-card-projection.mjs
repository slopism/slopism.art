const PROJECTION_CANDIDATES = 720;
const DEFAULT_PATH_BOX = { x: 82, y: 492, width: 1036, height: 46 };
const EPSILON = 1e-9;

function dot(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function length3(v) {
  return Math.hypot(v.x, v.y, v.z);
}

function normalize3(v) {
  const len = length3(v);
  if (len <= EPSILON) return null;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

function subtract3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function isWorldPoint(value) {
  return (
    value &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Number.isFinite(value.z)
  );
}

function canonicalNormal(normal) {
  if (
    normal.x < 0 ||
    (Math.abs(normal.x) <= EPSILON && normal.y < 0) ||
    (Math.abs(normal.x) <= EPSILON && Math.abs(normal.y) <= EPSILON && normal.z < 0)
  ) {
    return { x: -normal.x, y: -normal.y, z: -normal.z };
  }
  return normal;
}

function makeBasis(normal) {
  const n = normalize3(normal);
  if (!n) return null;
  const ref = Math.abs(n.z) < 0.88 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
  const u = normalize3(cross(ref, n));
  if (!u) return null;
  const v = normalize3(cross(n, u));
  if (!v) return null;
  return { u, v };
}

function makeCandidateNormals(points) {
  const normals = [];
  const seen = new Set();
  const push = (value) => {
    const normal = normalize3(value);
    if (!normal) return;
    const canonical = canonicalNormal(normal);
    const key = [canonical.x, canonical.y, canonical.z]
      .map((component) => component.toFixed(5))
      .join(",");
    if (seen.has(key)) return;
    seen.add(key);
    normals.push(canonical);
  };

  push({ x: 1, y: 0, z: 0 });
  push({ x: 0, y: 1, z: 0 });
  push({ x: 0, y: 0, z: 1 });
  push({ x: 1, y: 1, z: 1 });
  push({ x: 1, y: -1, z: 1 });
  push({ x: -1, y: 1, z: 1 });

  const vectors = [];
  for (let i = 0; i < points.length; i++) {
    if (length3(points[i]) > EPSILON) vectors.push(points[i]);
    for (let j = i + 1; j < points.length; j++) {
      const segment = subtract3(points[j], points[i]);
      if (length3(segment) > EPSILON) vectors.push(segment);
    }
  }
  for (let i = 0; i < vectors.length; i++) {
    for (let j = i + 1; j < vectors.length; j++) {
      push(cross(vectors[i], vectors[j]));
    }
  }

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < PROJECTION_CANDIDATES; i++) {
    const z = 1 - (2 * (i + 0.5)) / PROJECTION_CANDIDATES;
    const radius = Math.sqrt(Math.max(0, 1 - z * z));
    const theta = i * goldenAngle;
    push({ x: Math.cos(theta) * radius, y: Math.sin(theta) * radius, z });
  }

  return normals;
}

function projectPoints(points, normal) {
  const basis = makeBasis(normal);
  if (!basis) return [];
  return points.map((point) => ({
    x: dot(point, basis.u),
    y: dot(point, basis.v),
  }));
}

function cross2(origin, a, b) {
  return (a.x - origin.x) * (b.y - origin.y) - (a.y - origin.y) * (b.x - origin.x);
}

function convexHull(points) {
  if (points.length <= 2) return [...points];
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const lower = [];
  for (const point of sorted) {
    while (
      lower.length >= 2 &&
      cross2(lower[lower.length - 2], lower[lower.length - 1], point) <= EPSILON
    ) {
      lower.pop();
    }
    lower.push(point);
  }
  const upper = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const point = sorted[i];
    while (
      upper.length >= 2 &&
      cross2(upper[upper.length - 2], upper[upper.length - 1], point) <= EPSILON
    ) {
      upper.pop();
    }
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

function polygonArea(points) {
  if (points.length < 3) return 0;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
}

function getBounds2(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  };
}

function rotate2(point, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos,
  };
}

function orientProjection(points) {
  const mean = points.reduce(
    (sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }),
    { x: 0, y: 0 },
  );
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (const point of points) {
    const dx = point.x - mean.x;
    const dy = point.y - mean.y;
    xx += dx * dx;
    xy += dx * dy;
    yy += dy * dy;
  }

  const principalAngle = Number.isFinite(xx + yy)
    ? 0.5 * Math.atan2(2 * xy, xx - yy)
    : 0;
  let rotated = points.map((point) => rotate2(point, -principalAngle));
  let bounds = getBounds2(rotated);
  if (bounds.height > bounds.width) {
    rotated = rotated.map((point) => rotate2(point, Math.PI * 0.5));
    bounds = getBounds2(rotated);
  }
  return { points: rotated, hull: convexHull(rotated), bounds };
}

function findMaxContourProjection(worldPoints) {
  if (worldPoints.length < 2) return null;
  const center = worldPoints.reduce(
    (sum, point) => ({
      x: sum.x + point.x / worldPoints.length,
      y: sum.y + point.y / worldPoints.length,
      z: sum.z + point.z / worldPoints.length,
    }),
    { x: 0, y: 0, z: 0 },
  );
  const centered = worldPoints.map((point) => subtract3(point, center));
  const normals = makeCandidateNormals(centered);
  let best = null;

  for (const normal of normals) {
    const projected = projectPoints(centered, normal);
    if (projected.length < 2) continue;
    const hull = convexHull(projected);
    const area = polygonArea(hull);
    const bounds = getBounds2(projected);
    const spread = Math.hypot(bounds.width, bounds.height);
    if (
      !best ||
      area > best.area + EPSILON ||
      (Math.abs(area - best.area) <= EPSILON && spread > best.spread)
    ) {
      best = { area, spread, projected };
    }
  }

  return best ? orientProjection(best.projected) : null;
}

function fitProjectedPoints(points, box) {
  const bounds = getBounds2(points);
  const spanX = Math.max(bounds.width, EPSILON);
  const spanY = Math.max(bounds.height, EPSILON);
  const scale = Math.min(box.width / spanX, box.height / spanY) * 0.92;
  const centerX = (bounds.minX + bounds.maxX) * 0.5;
  const centerY = (bounds.minY + bounds.maxY) * 0.5;
  return {
    transform: (point) => ({
      x: box.x + box.width * 0.5 + (point.x - centerX) * scale,
      y: box.y + box.height * 0.5 - (point.y - centerY) * scale,
    }),
  };
}

function fmt(value) {
  return Number(value.toFixed(2)).toString();
}

function pathFromPoints(points, close = false) {
  if (points.length === 0) return "";
  const [first, ...rest] = points;
  const commands = [`M${fmt(first.x)} ${fmt(first.y)}`];
  for (const point of rest) commands.push(`L${fmt(point.x)} ${fmt(point.y)}`);
  if (close) commands.push("Z");
  return commands.join(" ");
}

export function getChainWorldPoints(chain, nodeMap) {
  return chain.nodes
    .map((entry) => nodeMap[entry.node.id])
    .filter(isWorldPoint)
    .map((point) => ({ x: point.x, y: point.y, z: point.z }));
}

export function renderProjectedChain(worldPoints, options = {}) {
  const projection = findMaxContourProjection(worldPoints);
  if (!projection) return "";
  const box = options.box ?? DEFAULT_PATH_BOX;
  const rotationRadians = options.rotationRadians ?? 0;
  const lineWidth = options.lineWidth ?? 2.2;
  const lineOpacity = options.lineOpacity ?? 0.42;
  const hullStrokeOpacity = options.hullStrokeOpacity ?? 0.11;
  const pointRadius = options.pointRadius ?? 4.3;
  const endpointRadius = options.endpointRadius ?? 5;
  const projectedPoints = rotationRadians
    ? projection.points.map((point) => rotate2(point, rotationRadians))
    : projection.points;
  const projectedHull = rotationRadians
    ? projection.hull.map((point) => rotate2(point, rotationRadians))
    : projection.hull;
  const { transform } = fitProjectedPoints(projectedPoints, box);
  const pathPoints = projectedPoints.map(transform);
  const hullPoints = projectedHull.map(transform);
  const hullPath = hullStrokeOpacity > 0 && hullPoints.length >= 3
    ? pathFromPoints(hullPoints, true)
    : "";
  const chainPath = pathFromPoints(pathPoints);
  const pointEls = pathPoints
    .map((point, index) => {
      const radius = index === 0 || index === pathPoints.length - 1 ? endpointRadius : pointRadius;
      return `<circle cx="${fmt(point.x)}" cy="${fmt(point.y)}" r="${radius}" fill="#d4a82a" opacity="0.9"/>`;
    })
    .join("\n  ");

  return `
  ${hullPath ? `<path d="${hullPath}" fill="none" stroke="#d4a82a" stroke-width="1" stroke-opacity="${hullStrokeOpacity}"/>` : ""}
  <path d="${chainPath}" fill="none" stroke="#d4a82a" stroke-width="${lineWidth}" stroke-linecap="round" stroke-linejoin="round" opacity="${lineOpacity}"/>
  ${pointEls}`;
}
