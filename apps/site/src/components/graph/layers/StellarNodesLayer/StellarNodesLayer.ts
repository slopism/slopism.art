import * as THREE from "three";
import type { OctreeCellPosition } from "../../types";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";
import { GraphLayerBase } from "../GraphLayerBase";

type StellarNodesControls = {
  maxPoints: number;
  opacity: number;
  pointScale: number;
  boundaryBoost: number;
  twinkle: number;
  giantChance: number;
};

type StellarNodesUniforms = {
  uPointScale: { value: number };
  uOpacity: { value: number };
  uInnerColor: { value: THREE.Color };
  uOuterColor: { value: THREE.Color };
  uTwinkle: { value: number };
  uTime: { value: number };
};

type StellarNodesMaterial = THREE.ShaderMaterial & {
  uniforms: StellarNodesUniforms;
};

type SegmentPoint = { x: number; y: number; z: number };

const CONTROL_PANEL_ID = "stellarNodes";
const MAX_SOURCE_POINTS = 12_000;
const CHAIN_FOCUS_RATIO = 0.44;
const CHAIN_FOCUS_MIN_POINTS = 520;

const DEFAULT_CONTROLS: StellarNodesControls = {
  maxPoints: 12_000,
  opacity: 0.84,
  pointScale: 1.5,
  boundaryBoost: 1.35,
  twinkle: 1.2,
  giantChance: 0.12,
};

const CONTROL_SCHEMA = [
  { id: "maxPoints", label: "max", kind: "slider" as const, min: 600, max: 12000, step: 50 },
  { id: "opacity", label: "alpha", kind: "slider" as const, min: 0, max: 1.8, step: 0.01 },
  { id: "pointScale", label: "size", kind: "slider" as const, min: 0.2, max: 4.0, step: 0.01 },
  { id: "boundaryBoost", label: "bnd", kind: "slider" as const, min: 0.7, max: 3.2, step: 0.01 },
  { id: "twinkle", label: "twkl", kind: "slider" as const, min: 0, max: 1.2, step: 0.01 },
  { id: "giantChance", label: "big", kind: "slider" as const, min: 0, max: 0.12, step: 0.001 },
];

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute float aTone;
  uniform float uPointScale;
  uniform float uTwinkle;
  uniform float uTime;
  varying float vTone;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(length(mvPos.xyz), 0.0001);
    float pulse = 1.0 + sin(uTime * 0.8 + aSeed * 6.28318) * 0.35 * uTwinkle;
    gl_PointSize = max(aSize * pulse * (uPointScale / dist), 1.0);
    vTone = aTone;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  uniform float uOpacity;
  varying float vTone;
  out vec4 outColor;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float core = pow(smoothstep(1.0, 0.0, d), 2.2);
    float halo = pow(smoothstep(1.0, 0.0, d), 0.72);
    float alpha = (core * 1.58 + halo * 0.44) * uOpacity;
    vec3 color = mix(uOuterColor, uInnerColor, clamp(core * 1.15 + vTone * 0.2, 0.0, 1.0));
    color = mix(color, vec3(0.84, 0.92, 1.0), halo * 0.36);
    color = mix(color, vec3(1.0), core * 0.42);
    outColor = vec4(color * alpha, alpha);
  }
`;

export class StellarNodesLayer extends GraphLayerBase {
  private controls: StellarNodesControls = { ...DEFAULT_CONTROLS };
  private basePointScale = 520;
  private chainFocusRadius = 26;
  private chainPath: SegmentPoint[] = [];
  private source: OctreeCellPosition[] = [];
  private geometry: THREE.BufferGeometry | null = null;
  private material: StellarNodesMaterial | null = null;
  private points: THREE.Points<THREE.BufferGeometry, StellarNodesMaterial> | null = null;

  constructor(scene: THREE.Scene) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Stellar Nodes" });
  }

  setScale(extent: number): void {
    this.basePointScale = Math.max(220, extent * 0.28);
    this.chainFocusRadius = clamp(extent * 0.075, 12, 86);
    this.applyUniforms();
  }

  setPoints(points: OctreeCellPosition[]): void {
    this.source = points.slice(0, MAX_SOURCE_POINTS);
    this.rebuild();
  }

  setChainPath(path: SegmentPoint[]): void {
    this.chainPath = path;
    this.rebuild();
  }

  animate(delta: number): void {
    if (!this.material) return;
    this.material.uniforms.uTime.value += delta;
  }

  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        maxPoints: this.controls.maxPoints,
        opacity: this.controls.opacity,
        pointScale: this.controls.pointScale,
        boundaryBoost: this.controls.boundaryBoost,
        twinkle: this.controls.twinkle,
        giantChance: this.controls.giantChance,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "maxPoints":
        this.controls.maxPoints = clampInt(toNumber(value, this.controls.maxPoints), 600, 12000);
        this.rebuild();
        return;
      case "opacity":
        this.controls.opacity = clamp(toNumber(value, this.controls.opacity), 0, 1.8);
        this.applyUniforms();
        return;
      case "pointScale":
        this.controls.pointScale = clamp(toNumber(value, this.controls.pointScale), 0.2, 4.0);
        this.applyUniforms();
        return;
      case "boundaryBoost":
        this.controls.boundaryBoost = clamp(toNumber(value, this.controls.boundaryBoost), 0.7, 3.2);
        this.rebuild();
        return;
      case "twinkle":
        this.controls.twinkle = clamp(toNumber(value, this.controls.twinkle), 0, 1.2);
        this.applyUniforms();
        return;
      case "giantChance":
        this.controls.giantChance = clamp(toNumber(value, this.controls.giantChance), 0, 0.12);
        this.rebuild();
        return;
      default:
        return;
    }
  }

  resetControls(): void {
    this.controls = { ...DEFAULT_CONTROLS };
    this.applyUniforms();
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
    if (this.source.length === 0) return;
    const sampled = sampleWithChainFocus(
      this.source,
      this.controls.maxPoints,
      this.chainPath,
      this.chainFocusRadius,
    );
    if (sampled.length === 0) return;

    const positions = new Float32Array(sampled.length * 3);
    const sizes = new Float32Array(sampled.length);
    const seeds = new Float32Array(sampled.length);
    const tones = new Float32Array(sampled.length);

    for (let i = 0; i < sampled.length; i++) {
      const p = sampled[i];
      const o = i * 3;
      positions[o] = p.x;
      positions[o + 1] = p.y;
      positions[o + 2] = p.z;
      const h = hashId(`star:${p.id}`) / 4294967295;
      const giant = h > 1 - this.controls.giantChance
        ? 1.6 + h * 3.0
        : 0;
      const chainBoost = chainInfluence(p, this.chainPath, this.chainFocusRadius * 1.15);
      const boundaryBase = p.isBoundary ? 1.6 * this.controls.boundaryBoost : 1.0;
      sizes[i] = (1.2 + giant) * boundaryBase * (1 + chainBoost * 0.9);
      seeds[i] = h;
      const baseTone = p.isBoundary ? 0.9 : 0.2 + h * 0.55;
      tones[i] = clamp(baseTone + chainBoost * 0.5, 0, 1);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    this.geometry.setAttribute("aTone", new THREE.BufferAttribute(tones, 1));

    if (!this.material) this.material = createMaterial();
    this.applyUniforms();

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8.7;
    this.group.add(this.points);
  }

  private applyUniforms(): void {
    if (!this.material) return;
    this.material.uniforms.uOpacity.value = this.controls.opacity;
    this.material.uniforms.uPointScale.value = this.basePointScale * this.controls.pointScale;
    this.material.uniforms.uTwinkle.value = this.controls.twinkle;
  }

  private clear(): void {
    if (this.points) {
      this.group.remove(this.points);
      this.points = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
  }
}

function createMaterial(): StellarNodesMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      uPointScale: { value: 520 },
      uOpacity: { value: 0.9 },
      uInnerColor: { value: new THREE.Color(0xeaf4ff) },
      uOuterColor: { value: new THREE.Color(0x4f8dff) },
      uTwinkle: { value: 0.16 },
      uTime: { value: 0 },
    },
    vertexShader,
    fragmentShader,
    glslVersion: THREE.GLSL3,
  }) as StellarNodesMaterial;
}

function stableSample(points: OctreeCellPosition[], maxCount: number): OctreeCellPosition[] {
  if (points.length <= maxCount) return points;
  return points
    .map((p) => ({ p, key: hashId(`node:${p.id}`) }))
    .sort((a, b) => a.key - b.key)
    .slice(0, maxCount)
    .map((entry) => entry.p);
}

function sampleWithChainFocus(
  points: OctreeCellPosition[],
  maxCount: number,
  chainPath: SegmentPoint[],
  focusRadius: number,
): OctreeCellPosition[] {
  if (points.length <= maxCount) return points;
  if (chainPath.length < 2 || focusRadius <= 0) {
    return stableSample(points, maxCount);
  }

  const focusRadius2 = Math.pow(focusRadius * 1.4, 2);
  const focusBudget = Math.min(
    maxCount,
    Math.max(CHAIN_FOCUS_MIN_POINTS, Math.round(maxCount * CHAIN_FOCUS_RATIO)),
  );

  const focused = points
    .map((point) => ({
      point,
      d2: distanceToPath2(point, chainPath),
      key: hashId(`focus:${point.id}`),
    }))
    .filter((entry) => entry.d2 <= focusRadius2)
    .sort((a, b) => {
      if (a.d2 === b.d2) return a.key - b.key;
      return a.d2 - b.d2;
    })
    .slice(0, focusBudget)
    .map((entry) => entry.point);

  if (focused.length >= maxCount) {
    return focused.slice(0, maxCount);
  }

  const focusedIds = new Set(focused.map((point) => point.id));
  const remainder = stableSample(
    points.filter((point) => !focusedIds.has(point.id)),
    maxCount - focused.length,
  );
  return focused.concat(remainder);
}

function chainInfluence(
  point: SegmentPoint,
  chainPath: SegmentPoint[],
  radius: number,
): number {
  if (chainPath.length < 2 || radius <= 0) return 0;
  const d2 = distanceToPath2(point, chainPath);
  const radius2 = radius * radius;
  if (d2 >= radius2) return 0;
  const t = 1 - Math.sqrt(d2) / radius;
  return t * t;
}

function distanceToPath2(point: SegmentPoint, chainPath: SegmentPoint[]): number {
  if (chainPath.length < 2) return Number.POSITIVE_INFINITY;
  let best = Number.POSITIVE_INFINITY;

  for (let i = 0; i < chainPath.length - 1; i++) {
    const a = chainPath[i];
    const b = chainPath[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abz = b.z - a.z;
    const apx = point.x - a.x;
    const apy = point.y - a.y;
    const apz = point.z - a.z;
    const len2 = abx * abx + aby * aby + abz * abz;
    const t = len2 > 1e-6
      ? clamp((apx * abx + apy * aby + apz * abz) / len2, 0, 1)
      : 0;
    const dx = apx - abx * t;
    const dy = apy - aby * t;
    const dz = apz - abz * t;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < best) best = d2;
  }

  return best;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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
