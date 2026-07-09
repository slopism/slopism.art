import * as THREE from "three";
import type { GraphTopologyData, OctreeCellPosition } from "../../types";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";
import { GraphLayerBase } from "../GraphLayerBase";
import { chainInfluence, prioritizeByChainProximity, type SegmentPoint } from "./chainFocus";

type StellarLinksControls = {
  opacity: number;
  maxBundleSegments: number;
  bundleWeightMin: number;
  maxLocalSegments: number;
  localNodeBudget: number;
  localDistanceMul: number;
  localEnabled: boolean;
  goldMix: number;
};

const CONTROL_PANEL_ID = "stellarLinks";

const DEFAULT_CONTROLS: StellarLinksControls = {
  opacity: 0.23,
  maxBundleSegments: 12_000,
  bundleWeightMin: 0.00,
  maxLocalSegments: 20_000,
  localNodeBudget: 6_200,
  localDistanceMul: 1.1,
  localEnabled: true,
  goldMix: 0.08,
};

const CONTROL_SCHEMA = [
  { id: "opacity", label: "alpha", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "maxBundleSegments", label: "bMax", kind: "slider" as const, min: 200, max: 12000, step: 50 },
  { id: "bundleWeightMin", label: "bMin", kind: "slider" as const, min: 0, max: 0.5, step: 0.001 },
  { id: "localEnabled", label: "lOn", kind: "toggle" as const },
  { id: "maxLocalSegments", label: "lMax", kind: "slider" as const, min: 0, max: 20000, step: 50 },
  { id: "localNodeBudget", label: "lNod", kind: "slider" as const, min: 400, max: 9000, step: 50 },
  { id: "localDistanceMul", label: "lDst", kind: "slider" as const, min: 0.2, max: 2.8, step: 0.01 },
  { id: "goldMix", label: "gold", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
];

export class StellarLinksLayer extends GraphLayerBase {
  private controls: StellarLinksControls = { ...DEFAULT_CONTROLS };
  private topology: GraphTopologyData | null = null;
  private points: OctreeCellPosition[] = [];
  private baseLocalDistance = 70;
  private chainPath: SegmentPoint[] = [];
  private chainFocusRadius = 28;

  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.LineBasicMaterial | null = null;
  private lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;

  constructor(scene: THREE.Scene) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Stellar Links" });
  }

  setScale(extent: number): void {
    this.baseLocalDistance = clamp(extent * 0.12, 22, 260);
    this.chainFocusRadius = clamp(this.baseLocalDistance * 1.05, 14, 120);
    this.rebuild();
  }

  setTopologyData(topology: GraphTopologyData | null): void {
    this.topology = topology;
    this.rebuild();
  }

  setPoints(points: OctreeCellPosition[]): void {
    this.points = points;
    this.rebuild();
  }

  setChainPath(path: SegmentPoint[]): void {
    this.chainPath = path;
    this.rebuild();
  }

  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        opacity: this.controls.opacity,
        maxBundleSegments: this.controls.maxBundleSegments,
        bundleWeightMin: this.controls.bundleWeightMin,
        localEnabled: this.controls.localEnabled,
        maxLocalSegments: this.controls.maxLocalSegments,
        localNodeBudget: this.controls.localNodeBudget,
        localDistanceMul: this.controls.localDistanceMul,
        goldMix: this.controls.goldMix,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "opacity":
        this.controls.opacity = clamp(toNumber(value, this.controls.opacity), 0, 1);
        this.applyMaterial();
        return;
      case "maxBundleSegments":
        this.controls.maxBundleSegments = clampInt(
          toNumber(value, this.controls.maxBundleSegments),
          200,
          12000,
        );
        this.rebuild();
        return;
      case "bundleWeightMin":
        this.controls.bundleWeightMin = clamp(toNumber(value, this.controls.bundleWeightMin), 0, 0.5);
        this.rebuild();
        return;
      case "localEnabled":
        this.controls.localEnabled = Boolean(value);
        this.rebuild();
        return;
      case "maxLocalSegments":
        this.controls.maxLocalSegments = clampInt(
          toNumber(value, this.controls.maxLocalSegments),
          0,
          20000,
        );
        this.rebuild();
        return;
      case "localNodeBudget":
        this.controls.localNodeBudget = clampInt(
          toNumber(value, this.controls.localNodeBudget),
          400,
          9000,
        );
        this.rebuild();
        return;
      case "localDistanceMul":
        this.controls.localDistanceMul = clamp(toNumber(value, this.controls.localDistanceMul), 0.2, 2.8);
        this.rebuild();
        return;
      case "goldMix":
        this.controls.goldMix = clamp(toNumber(value, this.controls.goldMix), 0, 1);
        this.rebuild();
        return;
      default:
        return;
    }
  }

  resetControls(): void {
    this.controls = { ...DEFAULT_CONTROLS };
    this.applyMaterial();
    this.rebuild();
  }

  dispose(): void {
    this.clear();
    this.material?.dispose();
    this.material = null;
    super.dispose();
  }

  private rebuild(): void {
    this.clear();
    const positions: number[] = [];
    const colors: number[] = [];

    this.appendBundleSegments(positions, colors);
    this.appendLocalSegments(positions, colors);
    if (positions.length === 0) return;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    this.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

    if (!this.material) {
      this.material = new THREE.LineBasicMaterial({
        color: 0x6e9dff,
        vertexColors: true,
        transparent: true,
        opacity: this.controls.opacity,
        depthWrite: false,
        depthTest: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
      });
    }
    this.applyMaterial();

    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 8.5;
    this.group.add(this.lines);
  }

  private appendBundleSegments(positions: number[], colors: number[]): void {
    const bundles = this.topology?.bundles ?? [];
    if (bundles.length === 0 || this.controls.maxBundleSegments <= 0) return;
    let maxWeight = 0;
    for (const bundle of bundles) {
      if (bundle.weight > maxWeight) maxWeight = bundle.weight;
    }
    const sorted = [...bundles].sort((a, b) => b.weight - a.weight);
    let segCount = 0;
    const maxSegments = this.controls.maxBundleSegments;

    for (const bundle of sorted) {
      if (segCount >= maxSegments) break;
      const wNorm = maxWeight > 0 ? bundle.weight / maxWeight : 0;
      if (wNorm < this.controls.bundleWeightMin) continue;
      const p0 = bundle.path[0];
      const p1 = bundle.path[1];
      const p2 = bundle.path[2];
      const color = mixColor(0x4875d7, 0xd4a82a, Math.pow(wNorm, 1.4) * this.controls.goldMix);
      pushSegment(positions, colors, p0, p1, color);
      segCount += 1;
      if (segCount >= maxSegments) break;
      pushSegment(positions, colors, p1, p2, color);
      segCount += 1;
      if (segCount >= maxSegments) break;
      if (wNorm > 0.64 && segCount < maxSegments) {
        const diagColor = mixColor(0x68a2ff, 0xd4a82a, Math.pow(wNorm, 1.6) * this.controls.goldMix);
        pushSegment(positions, colors, p0, p2, diagColor);
        segCount += 1;
      }
    }
  }

  private appendLocalSegments(positions: number[], colors: number[]): void {
    if (!this.controls.localEnabled || this.controls.maxLocalSegments <= 0 || this.points.length < 2) {
      return;
    }
    const maxDist = this.baseLocalDistance * this.controls.localDistanceMul;
    const maxDist2 = maxDist * maxDist;
    const sampledRaw = stableSamplePoints(this.points, this.controls.localNodeBudget);
    const focusRadius = Math.max(this.chainFocusRadius, maxDist * 1.15);
    const focusRadius2 = focusRadius * focusRadius;
    const sampled = this.chainPath.length > 1
      ? prioritizeByChainProximity(sampledRaw, this.chainPath, focusRadius2)
      : sampledRaw;
    if (sampled.length < 2) return;

    const cellSize = maxDist * 0.7;
    const cells = new Map<string, OctreeCellPosition>();
    let segCount = 0;

    for (const point of sampled) {
      if (segCount >= this.controls.maxLocalSegments) break;
      const key = gridKey(point, cellSize);
      const focus = chainInfluence(point, this.chainPath, focusRadius);
      const dynamicMaxDist2 = maxDist2 * (0.36 + (1 - focus) * 0.64);
      const best = findNearestCellAnchor(cells, point, cellSize, dynamicMaxDist2);
      if (best) {
        const localTone = point.isBoundary ? 0.9 : 0.44 + focus * 0.4;
        const c = mixColor(0x1b2c5e, 0xd8ecff, localTone);
        pushSegment(positions, colors, point, best, c);
        segCount += 1;
      }
      const prev = cells.get(key);
      if (!prev || hashId(point.id) < hashId(prev.id)) {
        cells.set(key, point);
      }
    }
  }

  private applyMaterial(): void {
    if (!this.material) return;
    this.material.opacity = this.controls.opacity;
    this.material.needsUpdate = true;
  }

  private clear(): void {
    if (this.lines) {
      this.group.remove(this.lines);
      this.lines = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
  }
}

function pushSegment(
  positions: number[],
  colors: number[],
  a: SegmentPoint,
  b: SegmentPoint,
  color: THREE.Color,
): void {
  positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
  colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
}

function stableSamplePoints(points: OctreeCellPosition[], maxCount: number): OctreeCellPosition[] {
  if (points.length <= maxCount) return points;
  return points
    .map((point) => ({ point, key: hashId(`link:${point.id}`) }))
    .sort((a, b) => a.key - b.key)
    .slice(0, maxCount)
    .map((entry) => entry.point);
}

function findNearestCellAnchor(
  cells: Map<string, OctreeCellPosition>,
  point: OctreeCellPosition,
  cellSize: number,
  maxDist2: number,
): OctreeCellPosition | null {
  const gx = Math.floor(point.x / cellSize);
  const gy = Math.floor(point.y / cellSize);
  const gz = Math.floor(point.z / cellSize);
  let best: OctreeCellPosition | null = null;
  let bestD2 = Number.POSITIVE_INFINITY;

  for (let dz = -1; dz <= 1; dz++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const candidate = cells.get(`${gx + dx}|${gy + dy}|${gz + dz}`);
        if (!candidate) continue;
        const d2 = distance2(point, candidate);
        if (d2 <= maxDist2 && d2 < bestD2) {
          bestD2 = d2;
          best = candidate;
        }
      }
    }
  }
  return best;
}

function gridKey(point: SegmentPoint, cellSize: number): string {
  const x = Math.floor(point.x / cellSize);
  const y = Math.floor(point.y / cellSize);
  const z = Math.floor(point.z / cellSize);
  return `${x}|${y}|${z}`;
}

function distance2(a: SegmentPoint, b: SegmentPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mixColor(aHex: number, bHex: number, t: number): THREE.Color {
  const a = new THREE.Color(aHex);
  const b = new THREE.Color(bHex);
  return a.lerp(b, clamp(t, 0, 1));
}

function toNumber(value: LayerControlValue, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(clamp(value, min, max));
}
