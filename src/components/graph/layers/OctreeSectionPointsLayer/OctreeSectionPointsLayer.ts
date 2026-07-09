import * as THREE from "three";
import type { OctreeCellPosition } from "../../types";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";
import { GraphLayerBase } from "../GraphLayerBase";

type SectionPointControls = {
  maxPoints: number;
  opacity: number;
  pointScale: number;
  boundaryBoost: number;
  startZoom: number;
  radiusMul: number;
  radiusMin: number;
  radiusMax: number;
  frontBias: number;
};

type SectionPointUniforms = {
  uPointScale: { value: number };
  uOpacity: { value: number };
  uColor: { value: THREE.Color };
};

type SectionPointMaterial = THREE.ShaderMaterial & {
  uniforms: SectionPointUniforms;
};

const CONTROL_PANEL_ID = "octreeSectionPoints";
const MAX_SOURCE_POINTS = 4_000;

const DEFAULT_CONTROLS: SectionPointControls = {
  maxPoints: 900,
  opacity: 0.56,
  pointScale: 1.0,
  boundaryBoost: 1.3,
  startZoom: 1.08,
  radiusMul: 0.58,
  radiusMin: 14,
  radiusMax: 360,
  frontBias: -0.35,
};

const CONTROL_SCHEMA = [
  { id: "maxPoints", label: "max", kind: "slider" as const, min: 120, max: 3000, step: 10 },
  { id: "opacity", label: "alpha", kind: "slider" as const, min: 0, max: 1.5, step: 0.01 },
  { id: "pointScale", label: "scale", kind: "slider" as const, min: 0.25, max: 4, step: 0.01 },
  { id: "boundaryBoost", label: "bBoost", kind: "slider" as const, min: 0.8, max: 3, step: 0.01 },
  { id: "startZoom", label: "zOn", kind: "slider" as const, min: 0.8, max: 3.5, step: 0.01 },
  { id: "radiusMul", label: "rMul", kind: "slider" as const, min: 0.1, max: 2.2, step: 0.01 },
  { id: "radiusMin", label: "rMin", kind: "slider" as const, min: 4, max: 260, step: 1 },
  { id: "radiusMax", label: "rMax", kind: "slider" as const, min: 20, max: 1200, step: 1 },
  { id: "frontBias", label: "fBias", kind: "slider" as const, min: -1, max: 1, step: 0.01 },
];

const vertexShader = /* glsl */ `
  attribute float aSize;
  uniform float uPointScale;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(length(mvPos.xyz), 0.0001);
    gl_PointSize = max(aSize * (uPointScale / dist), 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  out vec4 outColor;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float alpha = pow(smoothstep(1.0, 0.0, d), 1.6) * uOpacity;
    outColor = vec4(uColor * alpha, alpha);
  }
`;

export class OctreeSectionPointsLayer extends GraphLayerBase {
  private controls: SectionPointControls = { ...DEFAULT_CONTROLS };
  private basePointScale = 360;
  private source: OctreeCellPosition[] = [];

  private geometry: THREE.BufferGeometry | null = null;
  private material: SectionPointMaterial | null = null;
  private points: THREE.Points<THREE.BufferGeometry, SectionPointMaterial> | null = null;

  constructor(scene: THREE.Scene) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Section Points" });
  }

  setScale(extent: number): void {
    this.basePointScale = Math.max(160, extent * 0.22);
    this.applyUniforms();
  }

  setPoints(points: OctreeCellPosition[]): void {
    this.source = points.slice(0, MAX_SOURCE_POINTS);
    this.rebuild();
  }

  getSamplingSettings(): {
    startZoom: number;
    radiusMul: number;
    radiusMin: number;
    radiusMax: number;
    frontBias: number;
  } {
    return {
      startZoom: this.controls.startZoom,
      radiusMul: this.controls.radiusMul,
      radiusMin: this.controls.radiusMin,
      radiusMax: this.controls.radiusMax,
      frontBias: this.controls.frontBias,
    };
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
        startZoom: this.controls.startZoom,
        radiusMul: this.controls.radiusMul,
        radiusMin: this.controls.radiusMin,
        radiusMax: this.controls.radiusMax,
        frontBias: this.controls.frontBias,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "maxPoints":
        this.controls.maxPoints = clampInt(toNumber(value, this.controls.maxPoints), 120, 3000);
        this.rebuild();
        return;
      case "opacity":
        this.controls.opacity = clamp(toNumber(value, this.controls.opacity), 0, 1.5);
        this.applyUniforms();
        return;
      case "pointScale":
        this.controls.pointScale = clamp(toNumber(value, this.controls.pointScale), 0.25, 4);
        this.applyUniforms();
        return;
      case "boundaryBoost":
        this.controls.boundaryBoost = clamp(toNumber(value, this.controls.boundaryBoost), 0.8, 3);
        this.rebuild();
        return;
      case "startZoom":
        this.controls.startZoom = clamp(toNumber(value, this.controls.startZoom), 0.8, 3.5);
        return;
      case "radiusMul":
        this.controls.radiusMul = clamp(toNumber(value, this.controls.radiusMul), 0.1, 2.2);
        return;
      case "radiusMin":
        this.controls.radiusMin = clamp(toNumber(value, this.controls.radiusMin), 4, 260);
        if (this.controls.radiusMin > this.controls.radiusMax) {
          this.controls.radiusMax = this.controls.radiusMin;
        }
        return;
      case "radiusMax":
        this.controls.radiusMax = clamp(toNumber(value, this.controls.radiusMax), 20, 1200);
        if (this.controls.radiusMax < this.controls.radiusMin) {
          this.controls.radiusMin = this.controls.radiusMax;
        }
        return;
      case "frontBias":
        this.controls.frontBias = clamp(toNumber(value, this.controls.frontBias), -1, 1);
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
    const sorted = [...this.source].sort((a, b) => Number(b.isBoundary) - Number(a.isBoundary));
    const count = Math.min(sorted.length, this.controls.maxPoints);
    if (count <= 0) return;

    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const p = sorted[i];
      const o = i * 3;
      positions[o] = p.x;
      positions[o + 1] = p.y;
      positions[o + 2] = p.z;
      const boost = p.isBoundary ? this.controls.boundaryBoost : 1;
      sizes[i] = (p.isBoundary ? 3.1 : 2.0) * boost;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

    if (!this.material) {
      this.material = createMaterial();
    }
    this.applyUniforms();

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10.3;
    this.group.add(this.points);
  }

  private applyUniforms(): void {
    if (!this.material) return;
    this.material.uniforms.uOpacity.value = this.controls.opacity;
    this.material.uniforms.uPointScale.value = this.basePointScale * this.controls.pointScale;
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

function createMaterial(): SectionPointMaterial {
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
      uPointScale: { value: 360 },
      uOpacity: { value: 0.56 },
      uColor: { value: new THREE.Color(0x8cc6d4) },
    },
    vertexShader,
    fragmentShader,
    glslVersion: THREE.GLSL3,
  }) as SectionPointMaterial;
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
