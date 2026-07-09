import * as THREE from "three";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";
import { GraphLayerBase } from "../GraphLayerBase";

type CutawayControls = {
  radiusMul: number;
  taper: number;
  radialSegments: number;
  showDebug: boolean;
  debugOpacity: number;
};

const CONTROL_PANEL_ID = "chainCutaway";
const DEFAULT_CONTROLS: CutawayControls = {
  radiusMul: 1,
  taper: 0.7,
  radialSegments: 8,
  showDebug: false,
  debugOpacity: 0.16,
};

const CONTROL_SCHEMA = [
  { id: "radiusMul", label: "radius", kind: "slider" as const, min: 0.2, max: 4, step: 0.01 },
  { id: "taper", label: "taper", kind: "slider" as const, min: 0.2, max: 1.2, step: 0.01 },
  { id: "radialSegments", label: "radial", kind: "slider" as const, min: 4, max: 24, step: 1 },
  { id: "showDebug", label: "debug", kind: "toggle" as const },
  { id: "debugOpacity", label: "dbgOp", kind: "slider" as const, min: 0.02, max: 0.6, step: 0.01 },
];

const UP = new THREE.Vector3(0, 1, 0);

export class ChainCutawayMaskLayer extends GraphLayerBase {
  private controls: CutawayControls = { ...DEFAULT_CONTROLS };
  private material = new THREE.MeshBasicMaterial({
    color: 0x33c6c0,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    depthTest: true,
    fog: false,
    toneMapped: false,
  });
  private segmentMeshes: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>[] = [];
  private path: THREE.Vector3[] = [];
  private baseRadius = 2.2;

  constructor(scene: THREE.Scene) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Chain Cutaway" });
    this.applyMaterialState();
  }

  setScale(extent: number): void {
    this.baseRadius = clamp(extent * 0.014, 0.9, 26);
    this.rebuildMeshes();
  }

  setChainPath(positions: Array<{ x: number; y: number; z: number }>): void {
    this.path = positions.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    this.rebuildMeshes();
  }

  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        radiusMul: this.controls.radiusMul,
        taper: this.controls.taper,
        radialSegments: this.controls.radialSegments,
        showDebug: this.controls.showDebug,
        debugOpacity: this.controls.debugOpacity,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "radiusMul":
        this.controls.radiusMul = clamp(toNumber(value, this.controls.radiusMul), 0.2, 4);
        this.rebuildMeshes();
        return;
      case "taper":
        this.controls.taper = clamp(toNumber(value, this.controls.taper), 0.2, 1.2);
        this.rebuildMeshes();
        return;
      case "radialSegments":
        this.controls.radialSegments = clampInt(toNumber(value, this.controls.radialSegments), 4, 24);
        this.rebuildMeshes();
        return;
      case "showDebug":
        this.controls.showDebug = Boolean(value);
        this.applyMaterialState();
        return;
      case "debugOpacity":
        this.controls.debugOpacity = clamp(toNumber(value, this.controls.debugOpacity), 0.02, 0.6);
        this.applyMaterialState();
        return;
      default:
        return;
    }
  }

  resetControls(): void {
    this.controls = { ...DEFAULT_CONTROLS };
    this.applyMaterialState();
    this.rebuildMeshes();
  }

  dispose(): void {
    this.clearMeshes();
    this.material.dispose();
    super.dispose();
  }

  private rebuildMeshes(): void {
    this.clearMeshes();
    if (this.path.length < 2) return;

    const segmentCount = this.path.length - 1;
    const radialSegments = clampInt(this.controls.radialSegments, 4, 24);
    const radiusBase = this.baseRadius * this.controls.radiusMul;

    for (let i = 0; i < segmentCount; i++) {
      const a = this.path[i];
      const b = this.path[i + 1];
      const dir = new THREE.Vector3().subVectors(b, a);
      const length = dir.length();
      if (length < 0.001) continue;

      const t = segmentCount <= 1 ? 0.5 : (i + 0.5) / segmentCount;
      const endBlend = smoothstep(0.0, 0.32, t) * smoothstep(0.0, 0.32, 1 - t);
      const radius = radiusBase * THREE.MathUtils.lerp(this.controls.taper, 1, endBlend);

      const geometry = new THREE.CylinderGeometry(
        radius,
        radius,
        length,
        radialSegments,
        1,
        false,
      );
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.frustumCulled = false;
      mesh.position.copy(a).add(b).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
      mesh.renderOrder = 8.8;
      this.group.add(mesh);
      this.segmentMeshes.push(mesh);
    }
  }

  private clearMeshes(): void {
    for (const mesh of this.segmentMeshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.segmentMeshes = [];
  }

  private applyMaterialState(): void {
    if (this.controls.showDebug) {
      this.material.colorWrite = true;
      this.material.transparent = true;
      this.material.opacity = this.controls.debugOpacity;
      this.material.depthWrite = true;
      this.material.depthTest = true;
      this.material.needsUpdate = true;
      return;
    }

    this.material.colorWrite = false;
    this.material.transparent = false;
    this.material.opacity = 1;
    this.material.depthWrite = true;
    this.material.depthTest = true;
    this.material.needsUpdate = true;
  }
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}
