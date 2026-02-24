import * as THREE from "three";
import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js";
import type { GraphAreaLabel, GraphTopologyData } from "../../types";

type Position3 = { x: number; y: number; z: number };
type FieldSeed = {
  x: number;
  y: number;
  z: number;
  radiusFactor: number;
  strength: number;
};

export type TopologyShellShapeTuning = {
  resolution: number;
  isolation: number;
  blur: number;
  fitPadding: number;
  connectorMinWeight: number;
  seedBudget: number;
  fallbackSeedBudget: number;
  radiusMul: number;
  strengthMul: number;
};

const MC_MAX_POLYS = 44_000;
const DEFAULT_SHAPE_TUNING: TopologyShellShapeTuning = {
  resolution: 34,
  isolation: 72,
  blur: 0.4,
  fitPadding: 0.16,
  connectorMinWeight: 0.22,
  seedBudget: 680,
  fallbackSeedBudget: 280,
  radiusMul: 1,
  strengthMul: 1,
};
const MIN_SEEDS_TO_BUILD = 8;
const SHELL_BASE_COLOR = new THREE.Color(0x978f7f);
const WIRE_BASE_COLOR = new THREE.Color(0xc4bba5);

export class TopologyShellLayer {
  private group = new THREE.Group();
  private visible = false;
  private shellMesh: THREE.Mesh | null = null;
  private shellGeometry: THREE.BufferGeometry | null = null;
  private shellMaterial: THREE.MeshBasicMaterial | null = null;
  private wireframe: THREE.LineSegments | null = null;
  private wireframeGeometry: THREE.WireframeGeometry | null = null;
  private wireframeMaterial: THREE.LineBasicMaterial | null = null;
  private shellOpacity = 0.24;
  private wireOpacity = 0.42;
  private fillVisible = true;
  private wireVisible = true;
  private shellBrightness = 1;
  private wireBrightness = 1;
  private shapeTuning: TopologyShellShapeTuning = { ...DEFAULT_SHAPE_TUNING };
  private lastTopology: GraphTopologyData | null = null;
  private lastAreas: GraphAreaLabel[] = [];
  private lastPositions: Position3[] = [];
  private lastSource: "topology" | "positions" | null = null;

  constructor(private scene: THREE.Scene) {
    this.group.visible = this.visible;
    this.scene.add(this.group);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  setShellOpacity(opacity: number): void {
    this.shellOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
    if (this.shellMaterial) this.shellMaterial.opacity = this.shellOpacity;
  }

  setWireOpacity(opacity: number): void {
    this.wireOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
    if (this.wireframeMaterial) this.wireframeMaterial.opacity = this.wireOpacity;
  }

  setFillVisible(visible: boolean): void {
    this.fillVisible = visible;
    if (this.shellMesh) this.shellMesh.visible = this.fillVisible;
  }

  setWireVisible(visible: boolean): void {
    this.wireVisible = visible;
    if (this.wireframe) this.wireframe.visible = this.wireVisible;
  }

  setShellBrightness(brightness: number): void {
    this.shellBrightness = THREE.MathUtils.clamp(brightness, 0, 2.5);
    if (this.shellMaterial) {
      this.shellMaterial.color.copy(SHELL_BASE_COLOR).multiplyScalar(this.shellBrightness);
    }
  }

  setWireBrightness(brightness: number): void {
    this.wireBrightness = THREE.MathUtils.clamp(brightness, 0, 2.5);
    if (this.wireframeMaterial) {
      this.wireframeMaterial.color.copy(WIRE_BASE_COLOR).multiplyScalar(this.wireBrightness);
    }
  }

  setShapeTuning(next: Partial<TopologyShellShapeTuning>): void {
    this.shapeTuning = {
      ...this.shapeTuning,
      ...next,
      resolution: clampInt(next.resolution ?? this.shapeTuning.resolution, 20, 64),
      isolation: clampFloat(next.isolation ?? this.shapeTuning.isolation, 40, 120),
      blur: clampFloat(next.blur ?? this.shapeTuning.blur, 0, 1),
      fitPadding: clampFloat(next.fitPadding ?? this.shapeTuning.fitPadding, 0, 0.6),
      connectorMinWeight: clampFloat(
        next.connectorMinWeight ?? this.shapeTuning.connectorMinWeight,
        0.02,
        0.9,
      ),
      seedBudget: clampInt(next.seedBudget ?? this.shapeTuning.seedBudget, 120, 2800),
      fallbackSeedBudget: clampInt(
        next.fallbackSeedBudget ?? this.shapeTuning.fallbackSeedBudget,
        60,
        1600,
      ),
      radiusMul: clampFloat(next.radiusMul ?? this.shapeTuning.radiusMul, 0.3, 3),
      strengthMul: clampFloat(next.strengthMul ?? this.shapeTuning.strengthMul, 0.3, 3),
    };
    this.rebuildFromCachedSource();
  }

  getShapeTuning(): TopologyShellShapeTuning {
    return { ...this.shapeTuning };
  }

  buildFromTopology(topology: GraphTopologyData | null, areas: GraphAreaLabel[]): void {
    this.lastSource = "topology";
    this.lastTopology = topology;
    this.lastAreas = [...areas];
    const seeds = buildTopologySeeds(topology, areas, this.shapeTuning);
    this.rebuildFromSeeds(seeds);
  }

  buildFromPositions(positions: Position3[]): void {
    this.lastSource = "positions";
    this.lastPositions = [...positions];
    const seeds = buildFallbackSeeds(positions, this.shapeTuning.fallbackSeedBudget);
    this.rebuildFromSeeds(seeds);
  }

  private rebuildFromSeeds(seeds: FieldSeed[]): void {
    if (seeds.length < MIN_SEEDS_TO_BUILD) {
      this.disposeShell();
      return;
    }

    const bounds = computeSeedBounds(seeds, this.shapeTuning.fitPadding);
    if (!bounds) {
      this.disposeShell();
      return;
    }

    const marching = new MarchingCubes(
      this.shapeTuning.resolution,
      new THREE.MeshBasicMaterial(),
      false,
      false,
      MC_MAX_POLYS,
    );
    marching.isolation = this.shapeTuning.isolation;
    marching.reset();

    const extents = {
      x: Math.max(bounds.maxX - bounds.minX, 1),
      y: Math.max(bounds.maxY - bounds.minY, 1),
      z: Math.max(bounds.maxZ - bounds.minZ, 1),
    };
    for (const seed of seeds) {
      const nx = (seed.x - bounds.minX) / extents.x;
      const ny = (seed.y - bounds.minY) / extents.y;
      const nz = (seed.z - bounds.minZ) / extents.z;
      if (nx <= 0 || nx >= 1 || ny <= 0 || ny >= 1 || nz <= 0 || nz >= 1) {
        continue;
      }

      const radiusNorm = THREE.MathUtils.clamp(
        seed.radiusFactor * this.shapeTuning.radiusMul,
        0.008,
        0.28,
      );
      const strength = THREE.MathUtils.clamp(
        seed.strength * this.shapeTuning.strengthMul,
        0.12,
        1.6,
      );
      const subtract = strength / (radiusNorm * radiusNorm);
      marching.addBall(nx, ny, nz, strength, subtract);
    }

    if (this.shapeTuning.blur > 0) {
      marching.blur(this.shapeTuning.blur);
    }
    marching.update();

    const sourceGeometry = marching.geometry;
    const drawCount = sourceGeometry.drawRange.count;
    if (drawCount <= 0) {
      sourceGeometry.dispose();
      (marching.material as THREE.Material).dispose();
      this.disposeShell();
      return;
    }

    const srcPos = sourceGeometry.getAttribute("position");
    const srcNormal = sourceGeometry.getAttribute("normal");
    const pos = new Float32Array(drawCount * 3);
    const normal = new Float32Array(drawCount * 3);
    pos.set((srcPos.array as Float32Array).subarray(0, drawCount * 3));
    normal.set((srcNormal.array as Float32Array).subarray(0, drawCount * 3));

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geometry.computeBoundingSphere();

    sourceGeometry.dispose();
    (marching.material as THREE.Material).dispose();

    const center = new THREE.Vector3(
      (bounds.minX + bounds.maxX) * 0.5,
      (bounds.minY + bounds.maxY) * 0.5,
      (bounds.minZ + bounds.maxZ) * 0.5,
    );
    const scale = new THREE.Vector3(extents.x * 0.5, extents.y * 0.5, extents.z * 0.5);

    const shellMaterial = new THREE.MeshBasicMaterial({
      color: SHELL_BASE_COLOR.clone().multiplyScalar(this.shellBrightness),
      transparent: true,
      opacity: this.shellOpacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    const shellMesh = new THREE.Mesh(geometry, shellMaterial);
    shellMesh.frustumCulled = false;
    shellMesh.position.copy(center);
    shellMesh.scale.copy(scale);
    shellMesh.renderOrder = 9;

    const wireGeometry = new THREE.WireframeGeometry(geometry);
    const wireMaterial = new THREE.LineBasicMaterial({
      color: WIRE_BASE_COLOR.clone().multiplyScalar(this.wireBrightness),
      transparent: true,
      opacity: this.wireOpacity,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.SrcAlphaFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
    });
    const wireframe = new THREE.LineSegments(wireGeometry, wireMaterial);
    wireframe.frustumCulled = false;
    wireframe.position.copy(center);
    wireframe.scale.copy(scale);
    wireframe.renderOrder = 10;

    this.disposeShell();

    this.shellGeometry = geometry;
    this.shellMaterial = shellMaterial;
    this.shellMesh = shellMesh;
    this.wireframeGeometry = wireGeometry;
    this.wireframeMaterial = wireMaterial;
    this.wireframe = wireframe;

    this.group.add(shellMesh);
    this.group.add(wireframe);
    shellMesh.visible = this.fillVisible;
    wireframe.visible = this.wireVisible;
    this.group.visible = this.visible;
  }

  private rebuildFromCachedSource(): void {
    if (this.lastSource === "topology") {
      const seeds = buildTopologySeeds(
        this.lastTopology,
        this.lastAreas,
        this.shapeTuning,
      );
      this.rebuildFromSeeds(seeds);
      return;
    }
    if (this.lastSource === "positions") {
      const seeds = buildFallbackSeeds(
        this.lastPositions,
        this.shapeTuning.fallbackSeedBudget,
      );
      this.rebuildFromSeeds(seeds);
    }
  }

  private disposeShell(): void {
    if (this.shellMesh) {
      this.group.remove(this.shellMesh);
      this.shellMesh = null;
    }
    if (this.wireframe) {
      this.group.remove(this.wireframe);
      this.wireframe = null;
    }
    this.shellGeometry?.dispose();
    this.shellMaterial?.dispose();
    this.wireframeGeometry?.dispose();
    this.wireframeMaterial?.dispose();
    this.shellGeometry = null;
    this.shellMaterial = null;
    this.wireframeGeometry = null;
    this.wireframeMaterial = null;
  }

  dispose(): void {
    this.disposeShell();
    this.scene.remove(this.group);
  }
}

function buildTopologySeeds(
  topology: GraphTopologyData | null,
  areas: GraphAreaLabel[],
  tuning: TopologyShellShapeTuning,
): FieldSeed[] {
  if (!topology) return [];
  const anchorSeeds: FieldSeed[] = [];
  const detailSeeds: FieldSeed[] = [];
  const bundles = [...(topology.bundles ?? [])].sort((a, b) => b.weight - a.weight);
  const weightMax = Math.max(0.0001, bundles[0]?.weight ?? 1);
  const areaCountMax = Math.max(1, ...areas.map((area) => area.nodeCount));

  for (const area of areas) {
    const density = Math.sqrt(Math.max(area.nodeCount, 1) / areaCountMax);
    anchorSeeds.push({
      x: area.x,
      y: area.y,
      z: area.z,
      radiusFactor: 0.06 + density * 0.13,
      strength: 0.7 + density * 0.45,
    });
  }

  const maxBundles = bundles.length;
  for (let i = 0; i < bundles.length && i < maxBundles; i++) {
    const bundle = bundles[i];
    const w = bundle.weight / weightMax;
    const samples = THREE.MathUtils.clamp(Math.round(5 + w * 13), 5, 18);

    const connectorWeight = Math.max(w, tuning.connectorMinWeight);
    for (const t of [0, 0.5, 1]) {
      const p = sampleQuadraticBezier(bundle.path[0], bundle.path[1], bundle.path[2], t);
      anchorSeeds.push({
        x: p.x,
        y: p.y,
        z: p.z,
        radiusFactor: 0.022 + connectorWeight * 0.058,
        strength: 0.42 + connectorWeight * 0.82,
      });
    }

    for (let s = 0; s < samples; s++) {
      const t = samples === 1 ? 0 : s / (samples - 1);
      const p = sampleQuadraticBezier(bundle.path[0], bundle.path[1], bundle.path[2], t);
      const blend = 1 - Math.abs(0.5 - t) * 2;
      detailSeeds.push({
        x: p.x,
        y: p.y,
        z: p.z,
        radiusFactor: 0.018 + w * 0.048 + blend * 0.016,
        strength: 0.28 + w * 0.82,
      });
    }
  }

  // Keep low-weight strands meshed as real connectors so components do not
  // appear disconnected after marching-cubes extraction.
  for (let i = 0; i < bundles.length && i < maxBundles; i++) {
    const bundle = bundles[i];
    const w = bundle.weight / weightMax;
    if (w >= 0.24) continue;
    const reinforceSamples = THREE.MathUtils.clamp(
      Math.round(5 + (0.24 - w) * 18),
      5,
      11,
    );
    for (let s = 1; s < reinforceSamples - 1; s++) {
      const t = s / (reinforceSamples - 1);
      const p = sampleQuadraticBezier(bundle.path[0], bundle.path[1], bundle.path[2], t);
      const weakBoost = Math.max(0, 0.24 - w);
      detailSeeds.push({
        x: p.x,
        y: p.y,
        z: p.z,
        radiusFactor: 0.022 + weakBoost * 0.04,
        strength: 0.32 + weakBoost * 0.65,
      });
    }
  }

  for (let i = 0; i < topology.scaffoldPoints.length; i += 2) {
    const point = topology.scaffoldPoints[i];
    detailSeeds.push({
      x: point.x,
      y: point.y,
      z: point.z,
      radiusFactor: 0.014,
      strength: 0.22,
    });
  }

  const allSeeds = [...anchorSeeds, ...detailSeeds];
  if (allSeeds.length <= tuning.seedBudget) return allSeeds;

  if (anchorSeeds.length >= tuning.seedBudget) {
    return downsampleSeeds(anchorSeeds, tuning.seedBudget);
  }

  const detailBudget = tuning.seedBudget - anchorSeeds.length;
  return [...anchorSeeds, ...downsampleSeeds(detailSeeds, detailBudget)];
}

function buildFallbackSeeds(positions: Position3[], budget: number): FieldSeed[] {
  if (positions.length === 0) return [];
  const stride = Math.max(1, Math.ceil(positions.length / budget));
  const seeds: FieldSeed[] = [];
  for (let i = 0; i < positions.length && seeds.length < budget; i += stride) {
    const p = positions[i];
    seeds.push({
      x: p.x,
      y: p.y,
      z: p.z,
      radiusFactor: 0.03,
      strength: 0.34,
    });
  }
  return seeds;
}

function computeSeedBounds(seeds: FieldSeed[], fitPadding: number): {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
} | null {
  if (seeds.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const seed of seeds) {
    if (seed.x < minX) minX = seed.x;
    if (seed.y < minY) minY = seed.y;
    if (seed.z < minZ) minZ = seed.z;
    if (seed.x > maxX) maxX = seed.x;
    if (seed.y > maxY) maxY = seed.y;
    if (seed.z > maxZ) maxZ = seed.z;
  }

  const dx = Math.max(maxX - minX, 1);
  const dy = Math.max(maxY - minY, 1);
  const dz = Math.max(maxZ - minZ, 1);

  return {
    minX: minX - dx * fitPadding,
    minY: minY - dy * fitPadding,
    minZ: minZ - dz * fitPadding,
    maxX: maxX + dx * fitPadding,
    maxY: maxY + dy * fitPadding,
    maxZ: maxZ + dz * fitPadding,
  };
}

function sampleQuadraticBezier(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  c: { x: number; y: number; z: number },
  t: number,
): { x: number; y: number; z: number } {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  return {
    x: uu * a.x + 2 * u * t * b.x + tt * c.x,
    y: uu * a.y + 2 * u * t * b.y + tt * c.y,
    z: uu * a.z + 2 * u * t * b.z + tt * c.z,
  };
}

function downsampleSeeds(seeds: FieldSeed[], target: number): FieldSeed[] {
  if (target <= 0 || seeds.length === 0) return [];
  if (seeds.length <= target) return [...seeds];
  const stride = Math.ceil(seeds.length / target);
  const sampled: FieldSeed[] = [];
  for (let i = 0; i < seeds.length && sampled.length < target; i += stride) {
    sampled.push(seeds[i]);
  }
  return sampled;
}

function clampFloat(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(clampFloat(value, min, max));
}
