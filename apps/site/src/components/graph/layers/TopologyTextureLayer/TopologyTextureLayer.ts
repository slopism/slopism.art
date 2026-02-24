import * as THREE from "three";
import { MarchingCubes } from "three/examples/jsm/objects/MarchingCubes.js";
import type { GraphAreaLabel, GraphTopologyData } from "../../types";
import {
  createTopologyTextureMaterial,
  type TopologyTextureMaterial,
} from "./topologyTextureShaders";
import { buildHoleFillSeeds } from "./holeFill";

type Position3 = { x: number; y: number; z: number };
type FieldSeed = {
  x: number;
  y: number;
  z: number;
  radiusFactor: number;
  strength: number;
};

const MC_RESOLUTION = 34;
const MC_MAX_POLYS = 44_000;
const MC_ISOLATION = 68;
const TOPOLOGY_MAX_SEEDS = 680;
const FALLBACK_MAX_SEEDS = 280;
const MIN_SEEDS_TO_BUILD = 8;
const FIT_PADDING = 0.25;
const CONNECTOR_MIN_WEIGHT = 0.22;

export class TopologyTextureLayer {
  private group = new THREE.Group();
  private visible = false;
  private shellMesh: THREE.Mesh | null = null;
  private shellGeometry: THREE.BufferGeometry | null = null;
  private shellMaterial: TopologyTextureMaterial | null = null;
  private textureOpacity = 0.94;
  private noiseScale = 0.013;
  private microScale = 5.4;
  private flow = new THREE.Vector3(0.01, -0.006, 0.004);
  private flowSpeed = 0.18;
  private coverageMin = 0.22;
  private coverageMax = 0.82;
  private rimStrength = 0.16;
  private cavityStrength = 0.58;
  private ridgeStrength = 0.24;

  constructor(private scene: THREE.Scene) {
    this.group.visible = this.visible;
    this.scene.add(this.group);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  setTextureOpacity(opacity: number): void {
    this.textureOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uOpacity.value = this.textureOpacity;
    }
  }

  setNoiseScale(scale: number): void {
    this.noiseScale = THREE.MathUtils.clamp(scale, 0.003, 0.08);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uNoiseScale.value = this.noiseScale;
    }
  }

  setMicroScale(scale: number): void {
    this.microScale = THREE.MathUtils.clamp(scale, 1, 14);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uMicroScale.value = this.microScale;
    }
  }

  setFlow(flow: { x: number; y: number; z: number }): void {
    this.flow.set(flow.x, flow.y, flow.z);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uFlow.value.copy(this.flow);
    }
  }

  setFlowSpeed(speed: number): void {
    this.flowSpeed = THREE.MathUtils.clamp(speed, 0, 1.2);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uFlowSpeed.value = this.flowSpeed;
    }
  }

  setCoverageRange(min: number, max: number): void {
    this.coverageMin = THREE.MathUtils.clamp(min, 0, 0.95);
    this.coverageMax = THREE.MathUtils.clamp(max, this.coverageMin + 0.01, 1);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uCoverageMin.value = this.coverageMin;
      this.shellMaterial.uniforms.uCoverageMax.value = this.coverageMax;
    }
  }

  setRimStrength(strength: number): void {
    this.rimStrength = THREE.MathUtils.clamp(strength, 0, 1);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uRimStrength.value = this.rimStrength;
    }
  }

  setCavityStrength(strength: number): void {
    this.cavityStrength = THREE.MathUtils.clamp(strength, 0, 1.5);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uCavityStrength.value = this.cavityStrength;
    }
  }

  setRidgeStrength(strength: number): void {
    this.ridgeStrength = THREE.MathUtils.clamp(strength, 0, 1.5);
    if (this.shellMaterial) {
      this.shellMaterial.uniforms.uRidgeStrength.value = this.ridgeStrength;
    }
  }

  animate(delta: number): void {
    if (!this.shellMaterial) return;
    this.shellMaterial.uniforms.uTime.value += delta;
  }

  buildFromTopology(topology: GraphTopologyData | null, areas: GraphAreaLabel[]): void {
    const seeds = buildTopologySeeds(topology, areas);
    this.rebuildFromSeeds(seeds);
  }

  buildFromPositions(positions: Position3[]): void {
    const seeds = buildFallbackSeeds(positions);
    this.rebuildFromSeeds(seeds);
  }

  private rebuildFromSeeds(seeds: FieldSeed[]): void {
    if (seeds.length < MIN_SEEDS_TO_BUILD) {
      this.disposeShell();
      return;
    }

    const bounds = computeSeedBounds(seeds);
    if (!bounds) {
      this.disposeShell();
      return;
    }

    const marching = new MarchingCubes(
      MC_RESOLUTION,
      new THREE.MeshBasicMaterial(),
      false,
      false,
      MC_MAX_POLYS,
    );
    marching.isolation = MC_ISOLATION;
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

      const radiusNorm = THREE.MathUtils.clamp(seed.radiusFactor, 0.016, 0.24);
      const strength = THREE.MathUtils.clamp(seed.strength, 0.22, 1.35);
      const subtract = strength / (radiusNorm * radiusNorm);
      marching.addBall(nx, ny, nz, strength, subtract);
    }

    marching.blur(0.56);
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

    const shellMaterial = createTopologyTextureMaterial();
    shellMaterial.uniforms.uOpacity.value = this.textureOpacity;
    shellMaterial.uniforms.uNoiseScale.value = this.noiseScale;
    shellMaterial.uniforms.uMicroScale.value = this.microScale;
    shellMaterial.uniforms.uFlow.value.copy(this.flow);
    shellMaterial.uniforms.uFlowSpeed.value = this.flowSpeed;
    shellMaterial.uniforms.uCoverageMin.value = this.coverageMin;
    shellMaterial.uniforms.uCoverageMax.value = this.coverageMax;
    shellMaterial.uniforms.uRimStrength.value = this.rimStrength;
    shellMaterial.uniforms.uCavityStrength.value = this.cavityStrength;
    shellMaterial.uniforms.uRidgeStrength.value = this.ridgeStrength;
    shellMaterial.uniforms.uShellCenter.value.copy(center);
    const shellMesh = new THREE.Mesh(geometry, shellMaterial);
    shellMesh.frustumCulled = false;
    shellMesh.position.copy(center);
    shellMesh.scale.copy(scale);
    shellMesh.renderOrder = 11;

    this.disposeShell();

    this.shellGeometry = geometry;
    this.shellMaterial = shellMaterial;
    this.shellMesh = shellMesh;

    this.group.add(shellMesh);
    this.group.visible = this.visible;
  }

  private disposeShell(): void {
    if (this.shellMesh) {
      this.group.remove(this.shellMesh);
      this.shellMesh = null;
    }
    this.shellGeometry?.dispose();
    this.shellMaterial?.dispose();
    this.shellGeometry = null;
    this.shellMaterial = null;
  }

  dispose(): void {
    this.disposeShell();
    this.scene.remove(this.group);
  }
}

function buildTopologySeeds(
  topology: GraphTopologyData | null,
  areas: GraphAreaLabel[],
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

    const connectorWeight = Math.max(w, CONNECTOR_MIN_WEIGHT);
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

  const holeFillSeeds = buildHoleFillSeeds([...anchorSeeds, ...detailSeeds]);
  anchorSeeds.push(...holeFillSeeds);

  const allSeeds = [...anchorSeeds, ...detailSeeds];
  if (allSeeds.length <= TOPOLOGY_MAX_SEEDS) return allSeeds;

  if (anchorSeeds.length >= TOPOLOGY_MAX_SEEDS) {
    return downsampleSeeds(anchorSeeds, TOPOLOGY_MAX_SEEDS);
  }

  const detailBudget = TOPOLOGY_MAX_SEEDS - anchorSeeds.length;
  return [...anchorSeeds, ...downsampleSeeds(detailSeeds, detailBudget)];
}

function buildFallbackSeeds(positions: Position3[]): FieldSeed[] {
  if (positions.length === 0) return [];
  const stride = Math.max(1, Math.ceil(positions.length / FALLBACK_MAX_SEEDS));
  const seeds: FieldSeed[] = [];
  for (let i = 0; i < positions.length && seeds.length < FALLBACK_MAX_SEEDS; i += stride) {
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

function computeSeedBounds(seeds: FieldSeed[]): {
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
    minX: minX - dx * FIT_PADDING,
    minY: minY - dy * FIT_PADDING,
    minZ: minZ - dz * FIT_PADDING,
    maxX: maxX + dx * FIT_PADDING,
    maxY: maxY + dy * FIT_PADDING,
    maxZ: maxZ + dz * FIT_PADDING,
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
