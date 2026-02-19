/**
 * PCA shape descriptors per cluster. Pure math — no DB, no side effects.
 *
 * Computes principal component analysis on 3D positions to capture
 * the spatial shape of a cluster. Used by the client to generate
 * synthetic cloud particles from seeded RNG.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ShapeDescriptor {
  /** 3 principal axes, each [x, y, z], sorted by spread (largest first) */
  axes: number[][];
  /** Spread (sqrt of eigenvalue) along each axis */
  spreads: number[];
  /** Centroid of the cluster */
  centroid: Vec3;
}

/**
 * Compute PCA shape descriptor for a set of 3D positions.
 * Returns axes sorted by spread (largest eigenvalue first).
 */
export function computeShapeDescriptor(positions: Vec3[]): ShapeDescriptor {
  if (positions.length === 0) {
    return {
      axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      spreads: [0, 0, 0],
      centroid: { x: 0, y: 0, z: 0 },
    };
  }

  // Compute centroid
  let cx = 0, cy = 0, cz = 0;
  for (const p of positions) {
    cx += p.x;
    cy += p.y;
    cz += p.z;
  }
  const n = positions.length;
  cx /= n;
  cy /= n;
  cz /= n;

  if (n === 1) {
    return {
      axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
      spreads: [0, 0, 0],
      centroid: { x: cx, y: cy, z: cz },
    };
  }

  // Compute 3x3 covariance matrix (symmetric)
  let cov00 = 0, cov01 = 0, cov02 = 0;
  let cov11 = 0, cov12 = 0;
  let cov22 = 0;

  for (const p of positions) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const dz = p.z - cz;
    cov00 += dx * dx;
    cov01 += dx * dy;
    cov02 += dx * dz;
    cov11 += dy * dy;
    cov12 += dy * dz;
    cov22 += dz * dz;
  }

  const inv = 1 / (n - 1);
  cov00 *= inv;
  cov01 *= inv;
  cov02 *= inv;
  cov11 *= inv;
  cov12 *= inv;
  cov22 *= inv;

  // Eigendecomposition of 3x3 symmetric matrix using Jacobi iteration
  const { eigenvalues, eigenvectors } = symmetricEigen3x3(
    cov00, cov01, cov02,
    cov11, cov12,
    cov22,
  );

  // Sort by eigenvalue descending
  const indices = [0, 1, 2].sort((a, b) => eigenvalues[b] - eigenvalues[a]);

  const axes = indices.map((i) => eigenvectors[i]);
  const spreads = indices.map((i) =>
    Math.sqrt(Math.max(0, eigenvalues[i])),
  );

  return { axes, spreads, centroid: { x: cx, y: cy, z: cz } };
}

/**
 * Jacobi eigendecomposition for a 3x3 symmetric matrix.
 * Iterative method — converges in a few sweeps for 3x3.
 *
 * Input: upper triangle (a00, a01, a02, a11, a12, a22)
 * Output: 3 eigenvalues + 3 eigenvectors
 */
export function symmetricEigen3x3(
  a00: number, a01: number, a02: number,
  a11: number, a12: number,
  a22: number,
): { eigenvalues: number[]; eigenvectors: number[][] } {
  // Work on a mutable copy
  const a = [
    [a00, a01, a02],
    [a01, a11, a12],
    [a02, a12, a22],
  ];

  // Eigenvectors start as identity
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];

  const MAX_SWEEPS = 10; // 3x3 matrices converge in 3-5 sweeps
  const EPS = 1e-12;

  for (let sweep = 0; sweep < MAX_SWEEPS; sweep++) {
    // Sum of off-diagonal elements squared
    const offDiag =
      a[0][1] * a[0][1] + a[0][2] * a[0][2] + a[1][2] * a[1][2];
    if (offDiag < EPS) break;

    // Sweep through off-diagonal pairs
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as [number, number][]) {
      if (Math.abs(a[p][q]) < EPS) continue;
      jacobiRotation(a, v, p, q);
    }
  }

  return {
    eigenvalues: [a[0][0], a[1][1], a[2][2]],
    eigenvectors: [
      [v[0][0], v[1][0], v[2][0]],
      [v[0][1], v[1][1], v[2][1]],
      [v[0][2], v[1][2], v[2][2]],
    ],
  };
}

/** Apply a single Jacobi rotation to zero out a[p][q]. */
function jacobiRotation(
  a: number[][],
  v: number[][],
  p: number,
  q: number,
): void {
  const diff = a[q][q] - a[p][p];
  let t: number;

  if (Math.abs(a[p][q]) < 1e-15 * Math.abs(diff)) {
    t = a[p][q] / diff;
  } else {
    const phi = (0.5 * diff) / a[p][q];
    t = 1.0 / (Math.abs(phi) + Math.sqrt(phi * phi + 1));
    if (phi < 0) t = -t;
  }

  const c = 1.0 / Math.sqrt(t * t + 1);
  const s = t * c;
  const tau = s / (1.0 + c);

  const apq = a[p][q];
  a[p][q] = 0;
  a[p][p] -= t * apq;
  a[q][q] += t * apq;

  // Update remaining off-diagonal elements
  for (let r = 0; r < 3; r++) {
    if (r === p || r === q) continue;
    const arp = a[Math.min(r, p)][Math.max(r, p)];
    const arq = a[Math.min(r, q)][Math.max(r, q)];
    a[Math.min(r, p)][Math.max(r, p)] = arp - s * (arq + tau * arp);
    a[Math.min(r, q)][Math.max(r, q)] = arq + s * (arp - tau * arq);
  }

  // Update eigenvectors
  for (let r = 0; r < 3; r++) {
    const vrp = v[r][p];
    const vrq = v[r][q];
    v[r][p] = vrp - s * (vrq + tau * vrp);
    v[r][q] = vrq + s * (vrp - tau * vrq);
  }
}
