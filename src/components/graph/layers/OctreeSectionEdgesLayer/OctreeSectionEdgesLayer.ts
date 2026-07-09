import * as THREE from "three";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";
import { GraphLayerBase } from "../GraphLayerBase";

export type OctreeSectionEdgeSegment = {
  id: string;
  sourceId: string;
  targetId: string;
  creditScore: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
};

type SectionEdgeControls = {
  maxEdges: number;
  opacity: number;
  minCredit: number;
  lengthMul: number;
  startZoom: number;
  radiusMul: number;
  radiusMin: number;
  radiusMax: number;
  frontBias: number;
};

const CONTROL_PANEL_ID = "octreeSectionEdges";

const DEFAULT_CONTROLS: SectionEdgeControls = {
  maxEdges: 1200,
  opacity: 0.22,
  minCredit: 0,
  lengthMul: 1.0,
  startZoom: 1.06,
  radiusMul: 0.58,
  radiusMin: 14,
  radiusMax: 360,
  frontBias: -0.35,
};

const CONTROL_SCHEMA = [
  { id: "maxEdges", label: "max", kind: "slider" as const, min: 60, max: 4000, step: 10 },
  { id: "opacity", label: "alpha", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "minCredit", label: "score", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "lengthMul", label: "len", kind: "slider" as const, min: 0.2, max: 3, step: 0.01 },
  { id: "startZoom", label: "zOn", kind: "slider" as const, min: 0.8, max: 3.5, step: 0.01 },
  { id: "radiusMul", label: "rMul", kind: "slider" as const, min: 0.1, max: 2.2, step: 0.01 },
  { id: "radiusMin", label: "rMin", kind: "slider" as const, min: 4, max: 260, step: 1 },
  { id: "radiusMax", label: "rMax", kind: "slider" as const, min: 20, max: 1200, step: 1 },
  { id: "frontBias", label: "fBias", kind: "slider" as const, min: -1, max: 1, step: 0.01 },
];

export class OctreeSectionEdgesLayer extends GraphLayerBase {
  private controls: SectionEdgeControls = { ...DEFAULT_CONTROLS };
  private sourceSegments: OctreeSectionEdgeSegment[] = [];
  private baseMaxLength = 220;

  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.LineBasicMaterial | null = null;
  private lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;

  constructor(scene: THREE.Scene) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Section Edges" });
  }

  setScale(extent: number): void {
    this.baseMaxLength = clamp(extent * 0.28, 40, 1200);
    this.rebuild();
  }

  setSegments(segments: OctreeSectionEdgeSegment[]): void {
    this.sourceSegments = segments;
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
        maxEdges: this.controls.maxEdges,
        opacity: this.controls.opacity,
        minCredit: this.controls.minCredit,
        lengthMul: this.controls.lengthMul,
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
      case "maxEdges":
        this.controls.maxEdges = clampInt(toNumber(value, this.controls.maxEdges), 60, 4000);
        this.rebuild();
        return;
      case "opacity":
        this.controls.opacity = clamp(toNumber(value, this.controls.opacity), 0, 1);
        this.applyMaterial();
        return;
      case "minCredit":
        this.controls.minCredit = clamp(toNumber(value, this.controls.minCredit), 0, 1);
        this.rebuild();
        return;
      case "lengthMul":
        this.controls.lengthMul = clamp(toNumber(value, this.controls.lengthMul), 0.2, 3);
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
    if (this.sourceSegments.length === 0) return;
    const maxLength = this.baseMaxLength * this.controls.lengthMul;
    const filtered = this.sourceSegments
      .filter((segment) => segment.creditScore >= this.controls.minCredit)
      .filter((segment) => segmentLength(segment) <= maxLength)
      .sort((a, b) => b.creditScore - a.creditScore)
      .slice(0, this.controls.maxEdges);

    if (filtered.length === 0) return;

    const positions = new Float32Array(filtered.length * 6);
    for (let i = 0; i < filtered.length; i++) {
      const edge = filtered[i];
      const o = i * 6;
      positions[o] = edge.ax;
      positions[o + 1] = edge.ay;
      positions[o + 2] = edge.az;
      positions[o + 3] = edge.bx;
      positions[o + 4] = edge.by;
      positions[o + 5] = edge.bz;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    if (!this.material) {
      this.material = new THREE.LineBasicMaterial({
        color: 0x4f7788,
        transparent: true,
        opacity: this.controls.opacity,
        depthWrite: false,
        depthTest: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
      });
    }
    this.applyMaterial();

    this.lines = new THREE.LineSegments(this.geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 10.2;
    this.group.add(this.lines);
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

function segmentLength(edge: OctreeSectionEdgeSegment): number {
  const dx = edge.ax - edge.bx;
  const dy = edge.ay - edge.by;
  const dz = edge.az - edge.bz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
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
