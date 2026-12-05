import {
  boxPolygons,
  cylinderPolygons,
  ringPolygons,
  type BoxFace,
  type BoxFaceOptions,
  type Polygon,
  type Vec3,
} from "@layoutit/polycss";

export type BoxFacesOverride = Partial<Record<BoxFace, BoxFaceOptions | false>>;

export interface MiterStep {
  /** Offset outward from the opening inner edge (world units along Y and Z). */
  innerOffset: number;
  outerOffset: number;
  /** X depth of the inner rim (world +X faces viewer). */
  innerX: number;
  /** X depth of the outer rim. */
  outerX: number;
  /** Base hex color (#rrggbb) for this molding facet. */
  color: string;
}

/**
 * Create a single quad polygon from 4 world-space vertices in CCW order
 * looking at the outward-facing side.
 */
export function quad(
  v0: Vec3,
  v1: Vec3,
  v2: Vec3,
  v3: Vec3,
  color: string
): Polygon {
  return { vertices: [v0, v1, v2, v3], color };
}

/**
 * Create a single triangle polygon in outward CCW order.
 */
export function tri(v0: Vec3, v1: Vec3, v2: Vec3, color: string): Polygon {
  return { vertices: [v0, v1, v2], color };
}

/**
 * Axis-aligned 3D box using explicit world bounds `[x0..x1, y0..y1, z0..z1]`.
 * Remember PolyCSS world axes:
 *   +X = toward viewer, +Y = screen right, +Z = screen up.
 */
export function box(
  min: Vec3,
  max: Vec3,
  color: string,
  faces?: BoxFacesOverride
): Polygon[] {
  return boxPolygons({ min, max, color, faces });
}

/**
 * Translate every vertex in a polygon array by `[dx, dy, dz]`.
 */
export function translatePolys(polys: Polygon[], offset: Vec3): Polygon[] {
  const [dx, dy, dz] = offset;
  return polys.map((poly) => ({
    ...poly,
    vertices: poly.vertices.map(([x, y, z]): Vec3 => [x + dx, y + dy, z + dz]),
  }));
}

/**
 * Rotate polygons around world X, Y, Z axes (in degrees) around an optional pivot,
 * preserving outward CCW winding.
 */
export function rotatePolys(
  polys: Polygon[],
  deg: Vec3,
  pivot: Vec3 = [0, 0, 0]
): Polygon[] {
  const rx = (deg[0] * Math.PI) / 180;
  const ry = (deg[1] * Math.PI) / 180;
  const rz = (deg[2] * Math.PI) / 180;

  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  const [px, py, pz] = pivot;

  const rotPoint = ([x0, y0, z0]: Vec3): Vec3 => {
    let x = x0 - px;
    let y = y0 - py;
    let z = z0 - pz;

    if (rx !== 0) {
      const ny = y * cx - z * sx;
      const nz = y * sx + z * cx;
      y = ny;
      z = nz;
    }
    if (ry !== 0) {
      const nx = x * cy + z * sy;
      const nz = -x * sy + z * cy;
      x = nx;
      z = nz;
    }
    if (rz !== 0) {
      const nx = x * cz - y * sz;
      const ny = x * sz + y * cz;
      x = nx;
      y = ny;
    }

    return [x + px, y + py, z + pz];
  };

  return polys.map((poly) => ({
    ...poly,
    vertices: poly.vertices.map(rotPoint),
  }));
}

/**
 * Build a cylinder positioned at `center` with optional Euler rotation (degrees).
 */
export function cylinder(options: {
  radius: number;
  radiusTop?: number;
  height: number;
  radialSegments?: number;
  color: string;
  center: Vec3;
  rotation?: Vec3;
}): Polygon[] {
  const base = cylinderPolygons({
    radius: options.radius,
    radiusTop: options.radiusTop ?? options.radius,
    height: options.height,
    radialSegments: options.radialSegments ?? 10,
    color: options.color,
  });
  const rotated = options.rotation ? rotatePolys(base, options.rotation) : base;
  return translatePolys(rotated, options.center);
}

/**
 * Build a circular ring perpendicular to an axis (`0=X`, `1=Y`, `2=Z`) at `center`.
 * Emits both front and back faces when `doubleSided` is true.
 */
export function ring(options: {
  axis: 0 | 1 | 2;
  radius: number;
  halfThickness: number;
  segments?: number;
  color: string;
  center: Vec3;
  rotation?: Vec3;
  doubleSided?: boolean;
}): Polygon[] {
  const base = ringPolygons({
    axis: options.axis,
    radius: options.radius,
    halfThickness: options.halfThickness,
    segments: options.segments ?? 14,
    color: options.color,
  });
  const withBack = options.doubleSided
    ? [
        ...base,
        ...base.map((p) => ({
          ...p,
          vertices: [...p.vertices].reverse(),
        })),
      ]
    : base;
  const rotated = options.rotation
    ? rotatePolys(withBack, options.rotation)
    : withBack;
  return translatePolys(rotated, options.center);
}

/**
 * Build a clean 45-degree mitered 3D picture-frame molding around an upright
 * opening facing +X, centered at `[0, cy, cz]` with opening width `innerW` (along Y)
 * and height `innerH` (along Z).
 *
 * Each step in `profile` defines a beveled/flat band from `(innerOffset, innerX)`
 * to `(outerOffset, outerX)`. Every quad is guaranteed coplanar with outward CCW
 * winding and zero corner overlap.
 */
export function buildMiteredFrame(options: {
  innerW: number;
  innerH: number;
  cy: number;
  cz: number;
  profile: MiterStep[];
  /** Optional recessed outer rim thickness extending backward to `backX`. */
  backX?: number;
  sideColor?: string;
}): Polygon[] {
  const polys: Polygon[] = [];
  const halfW = options.innerW / 2;
  const halfH = options.innerH / 2;
  const { cy, cz } = options;

  const corners = (offset: number, x: number): [Vec3, Vec3, Vec3, Vec3] => {
    const yL = cy - halfW - offset;
    const yR = cy + halfW + offset;
    const zB = cz - halfH - offset;
    const zT = cz + halfH + offset;
    // [bottom-left, bottom-right, top-right, top-left] looking from +X toward -X
    return [
      [x, yL, zB],
      [x, yR, zB],
      [x, yR, zT],
      [x, yL, zT],
    ];
  };

  for (const step of options.profile) {
    const [iBL, iBR, iTR, iTL] = corners(step.innerOffset, step.innerX);
    const [oBL, oBR, oTR, oTL] = corners(step.outerOffset, step.outerX);

    // Bottom rail: outward normal has +X / -Z component
    // (oBR - oBL) = +Y; (iBR - oBR) = +Z -> +Y x +Z = +X (outward!)
    polys.push(quad(oBL, oBR, iBR, iBL, step.color));

    // Top rail: (iTR - iTL) = +Y; (oTR - iTR) = +Z -> +Y x +Z = +X (outward!)
    polys.push(quad(iTL, iTR, oTR, oTL, step.color));

    // Left rail: (iBL - oBL) = +Y; (iTL - iBL) = +Z -> +Y x +Z = +X (outward!)
    polys.push(quad(oBL, iBL, iTL, oTL, step.color));

    // Right rail: (oBR - iBR) = +Y; (oTR - oBR) = +Z -> +Y x +Z = +X (outward!)
    polys.push(quad(iBR, oBR, oTR, iTR, step.color));
  }

  // Outer return sides back to gallery wall (`backX`)
  if (options.backX !== undefined && options.profile.length > 0) {
    const outer = options.profile[options.profile.length - 1];
    const sideColor = options.sideColor ?? outer.color;
    const [fBL, fBR, fTR, fTL] = corners(outer.outerOffset, outer.outerX);
    const [bBL, bBR, bTR, bTL] = corners(outer.outerOffset, options.backX);

    // Left outer side (-Y outward): (fBL - bBL) = +X; (fTL - fBL) = +Z -> +X x +Z = -Y!
    polys.push(quad(bBL, fBL, fTL, bTL, sideColor));
    // Right outer side (+Y outward): (bBR - fBR) = -X; (bTR - bBR) = +Z -> -X x +Z = +Y!
    polys.push(quad(fBR, bBR, bTR, fTR, sideColor));
    // Top outer side (+Z outward): (fTR - fTL) = +Y; (bTR - fTR) = -X -> +Y x -X = +Z!
    polys.push(quad(fTL, fTR, bTR, bTL, sideColor));
    // Bottom outer side (-Z outward): (bBR - bBL) = +Y; (fBR - bBR) = +X -> +Y x +X = -Z!
    polys.push(quad(bBL, bBR, fBR, fBL, sideColor));
    // Back face (-X outward) so deep orbit never reveals a hollow interior
    polys.push(quad(bBR, bBL, bTL, bTR, sideColor));
  }

  return polys;
}

/**
 * Build a 3D triangular-prism acoustic foam wedge strip mounted on a vertical wall.
 * `facing`: `"+X"` (back studio wall facing viewer) or `"+Y"` (left booth wing facing right).
 */
export function buildAcousticWedge(options: {
  facing: "+X" | "+Y";
  x: number;
  y: number;
  z0: number;
  z1: number;
  width: number;
  depth: number;
  colorA: string;
  colorB: string;
  capColor: string;
}): Polygon[] {
  const { facing, x, y, z0, z1, width, depth, colorA, colorB, capColor } = options;
  const hw = width / 2;

  if (facing === "+X") {
    const bL: Vec3 = [x, y - hw, z0];
    const bR: Vec3 = [x, y + hw, z0];
    const bApex: Vec3 = [x + depth, y, z0];
    const tL: Vec3 = [x, y - hw, z1];
    const tR: Vec3 = [x, y + hw, z1];
    const tApex: Vec3 = [x + depth, y, z1];

    return [
      // Left facet (+X, -Y outward)
      quad(bL, bApex, tApex, tL, colorA),
      // Right facet (+X, +Y outward)
      quad(bApex, bR, tR, tApex, colorB),
      // Top cap (+Z outward)
      tri(tL, tApex, tR, capColor),
      // Bottom cap (-Z outward)
      tri(bR, bApex, bL, capColor),
    ];
  }

  // facing === "+Y" (mounted on left wall at y = options.y, protruding toward +Y)
  const bBack: Vec3 = [x - hw, y, z0];
  const bFront: Vec3 = [x + hw, y, z0];
  const bApex: Vec3 = [x, y + depth, z0];
  const tBack: Vec3 = [x - hw, y, z1];
  const tFront: Vec3 = [x + hw, y, z1];
  const tApex: Vec3 = [x, y + depth, z1];

  return [
    // Front-facing facet (+X, +Y outward)
    quad(bFront, bApex, tApex, tFront, colorA),
    // Back-facing facet (-X, +Y outward)
    quad(bApex, bBack, tBack, tApex, colorB),
    // Top cap (+Z outward)
    tri(tFront, tApex, tBack, capColor),
    // Bottom cap (-Z outward)
    tri(bBack, bApex, bFront, capColor),
  ];
}

/**
 * Build a minimalist dark architectural scale figure (standing or seated)
 * for museum maquettes so human scale reads immediately.
 */
export function buildScaleVisitor(options: {
  x: number;
  y: number;
  floorZ: number;
  height: number;
  color: string;
  headColor?: string;
  seated?: boolean;
}): Polygon[] {
  const { x, y, floorZ, height, color, seated = false } = options;
  const headColor = options.headColor ?? color;
  const polys: Polygon[] = [];

  if (seated) {
    // Seated figure facing -X (toward the monumental back wall)
    const seatZ = floorZ + height * 0.35;
    polys.push(
      ...box([x - 0.12, y - 0.11, floorZ], [x - 0.03, y - 0.02, seatZ], color, {
        bottom: false,
      }),
      ...box([x - 0.12, y + 0.02, floorZ], [x - 0.03, y + 0.11, seatZ], color, {
        bottom: false,
      }),
      ...box([x - 0.12, y - 0.12, seatZ - 0.05], [x + 0.13, y + 0.12, seatZ + 0.07], color),
      ...box(
        [x + 0.01, y - 0.13, seatZ + 0.05],
        [x + 0.17, y + 0.13, seatZ + height * 0.42],
        color
      ),
      ...box(
        [x + 0.03, y - 0.075, seatZ + height * 0.44],
        [x + 0.16, y + 0.075, seatZ + height * 0.56],
        headColor
      )
    );
    return polys;
  }

  // Standing architectural figure (slim gallery maquette silhouette facing -X)
  const legH = height * 0.48;
  const torsoTop = floorZ + height * 0.84;
  const headTop = floorZ + height;

  polys.push(
    ...box([x - 0.05, y - 0.11, floorZ], [x + 0.05, y - 0.02, floorZ + legH], color, {
      bottom: false,
    }),
    ...box([x - 0.03, y + 0.02, floorZ], [x + 0.07, y + 0.11, floorZ + legH], color, {
      bottom: false,
    }),
    ...box([x - 0.075, y - 0.145, floorZ + legH - 0.03], [x + 0.085, y + 0.145, torsoTop], color),
    ...box([x - 0.06, y - 0.075, torsoTop + 0.03], [x + 0.075, y + 0.075, headTop], headColor)
  );

  return polys;
}
