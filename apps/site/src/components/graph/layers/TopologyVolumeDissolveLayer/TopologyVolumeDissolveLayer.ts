import * as THREE from "three";
import type { GraphTopologyHeatData, OctreeCellPosition } from "../../types";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";
import type { GraphVolumeLighting, GraphVolumeTuning } from "../../graphDebugTypes";
import {
  DEFAULT_GRAPH_VOLUME_LIGHTING,
  DEFAULT_GRAPH_VOLUME_TUNING,
} from "../../graphDebugTypes";
import { GraphLayerBase } from "../GraphLayerBase";
import {
  buildHeatGrid,
  computeSeedBounds,
  type Bounds3,
  type HeatSeed,
} from "../TopologyVolumeLayer/heatField";
import {
  createTopologyVolumeDissolveMaterial,
  MAX_CHAIN_SEGMENTS,
  type TopologyVolumeDissolveMaterial,
} from "./topologyVolumeDissolveShaders";
import {
  clamp,
  createVolumeTexture,
  downsampleUniform,
  toNumber,
} from "./volumeDissolveData";
const MAX_SOURCE_CELLS = 12_000;
const FALLBACK_SOURCE_POINTS = 3_600;
const MIN_GRID_SIZE = 16;
const MAX_GRID_SIZE = 44;
const FALLBACK_GRID_SIZE = 24;
const CONTROL_PANEL_ID = "topologyVolumeDissolve";
type DissolveControls = {
  enabled: boolean;
  radius: number;
  softness: number;
  strength: number;
  glow: number;
};
const DEFAULT_DISSOLVE_CONTROLS: DissolveControls = {
  enabled: true,
  radius: 0.04,
  softness: 2.2,
  strength: 0.8,
  glow: 0.52,
};
const CONTROL_SCHEMA = [
  { id: "enabled", label: "lit", kind: "toggle" as const },
  { id: "opacity", label: "op", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "densityMul", label: "den", kind: "slider" as const, min: 0.3, max: 2.5, step: 0.01 },
  { id: "stepMul", label: "step", kind: "slider" as const, min: 0.5, max: 1.6, step: 0.01 },
  { id: "dissolveEnabled", label: "dOn", kind: "toggle" as const },
  { id: "dissolveRadius", label: "dRad", kind: "slider" as const, min: 0.008, max: 0.16, step: 0.001 },
  { id: "dissolveSoftness", label: "dSoft", kind: "slider" as const, min: 1.05, max: 5, step: 0.01 },
  { id: "dissolveStrength", label: "dCut", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "dissolveGlow", label: "dGlow", kind: "slider" as const, min: 0, max: 1.5, step: 0.01 },
];
export class TopologyVolumeDissolveLayer extends GraphLayerBase {
  private mesh: THREE.Mesh<THREE.BoxGeometry, TopologyVolumeDissolveMaterial> | null = null;
  private geometry: THREE.BoxGeometry | null = null;
  private material: TopologyVolumeDissolveMaterial | null = null;
  private texture: THREE.Data3DTexture | null = null;
  private viewProj = new THREE.Matrix4();
  private tmpCameraWorld = new THREE.Vector3();
  private tmpAheadWorld = new THREE.Vector3();
  private tmpCameraLocal = new THREE.Vector3();
  private tmpAheadLocal = new THREE.Vector3();
  private tmpForwardWorld = new THREE.Vector3();
  private tmpForwardLocal = new THREE.Vector3(0, 0, -1);
  private lighting: GraphVolumeLighting = DEFAULT_GRAPH_VOLUME_LIGHTING;
  private tuning: GraphVolumeTuning = DEFAULT_GRAPH_VOLUME_TUNING;
  private dissolve: DissolveControls = DEFAULT_DISSOLVE_CONTROLS;
  private autoDensityBoost = 2.2;
  private autoStepCount = 84;
  private chainWorldPath: THREE.Vector3[] = [];
  constructor(
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Volume Dissolve" });
  }
  setScale(extent: number): void {
    this.autoDensityBoost = clamp(220 / Math.max(extent, 1), 1.6, 3.0);
    this.autoStepCount = extent > 800 ? 78 : 90;
    this.applyTuningUniforms();
  }
  setChainPath(positions: Array<{ x: number; y: number; z: number }>): void {
    this.chainWorldPath = positions.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    this.syncChainUniforms();
  }
  setLighting(next: Partial<GraphVolumeLighting>): void {
    this.lighting = {
      ...this.lighting,
      ...next,
      ambient: clamp(next.ambient ?? this.lighting.ambient, 0, 1.4),
      key: clamp(next.key ?? this.lighting.key, 0, 1.4),
      rim: clamp(next.rim ?? this.lighting.rim, 0, 0.5),
      spec: clamp(next.spec ?? this.lighting.spec, 0, 2),
    };
    this.applyLightingUniforms();
  }
  getLighting(): GraphVolumeLighting {
    return { ...this.lighting };
  }
  setTuning(next: Partial<GraphVolumeTuning>): void {
    this.tuning = {
      ...this.tuning,
      ...next,
      densityMul: clamp(next.densityMul ?? this.tuning.densityMul, 0.3, 2.5),
      stepMul: clamp(next.stepMul ?? this.tuning.stepMul, 0.5, 1.6),
      opacity: clamp(next.opacity ?? this.tuning.opacity, 0, 1),
      threshold: clamp(next.threshold ?? this.tuning.threshold, 0.001, 0.08),
      noiseScale: clamp(next.noiseScale ?? this.tuning.noiseScale, 4, 70),
      noiseContrast: clamp(next.noiseContrast ?? this.tuning.noiseContrast, 0.5, 3),
      dotScale: clamp(next.dotScale ?? this.tuning.dotScale, 20, 260),
      dotStrength: clamp(next.dotStrength ?? this.tuning.dotStrength, 0, 1.5),
      strandScale: clamp(next.strandScale ?? this.tuning.strandScale, 8, 120),
      strandStrength: clamp(next.strandStrength ?? this.tuning.strandStrength, 0, 1.5),
      flowX: clamp(next.flowX ?? this.tuning.flowX, -0.05, 0.05),
      flowY: clamp(next.flowY ?? this.tuning.flowY, -0.05, 0.05),
      flowZ: clamp(next.flowZ ?? this.tuning.flowZ, -0.05, 0.05),
    };
    this.applyTuningUniforms();
  }
  getTuning(): GraphVolumeTuning {
    return { ...this.tuning };
  }
  resetControls(): void {
    this.lighting = { ...DEFAULT_GRAPH_VOLUME_LIGHTING };
    this.tuning = { ...DEFAULT_GRAPH_VOLUME_TUNING };
    this.dissolve = { ...DEFAULT_DISSOLVE_CONTROLS };
    this.applyLightingUniforms();
    this.applyTuningUniforms();
    this.applyDissolveUniforms();
  }
  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        enabled: this.lighting.enabled,
        opacity: this.tuning.opacity,
        densityMul: this.tuning.densityMul,
        stepMul: this.tuning.stepMul,
        dissolveEnabled: this.dissolve.enabled,
        dissolveRadius: this.dissolve.radius,
        dissolveSoftness: this.dissolve.softness,
        dissolveStrength: this.dissolve.strength,
        dissolveGlow: this.dissolve.glow,
      },
    };
  }
  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "enabled":
        this.setLighting({ enabled: Boolean(value) });
        return;
      case "opacity":
        this.setTuning({ opacity: toNumber(value, this.tuning.opacity) });
        return;
      case "densityMul":
        this.setTuning({ densityMul: toNumber(value, this.tuning.densityMul) });
        return;
      case "stepMul":
        this.setTuning({ stepMul: toNumber(value, this.tuning.stepMul) });
        return;
      case "dissolveEnabled":
        this.dissolve = { ...this.dissolve, enabled: Boolean(value) };
        this.applyDissolveUniforms();
        return;
      case "dissolveRadius":
        this.dissolve = {
          ...this.dissolve,
          radius: clamp(toNumber(value, this.dissolve.radius), 0.008, 0.16),
        };
        this.applyDissolveUniforms();
        return;
      case "dissolveSoftness":
        this.dissolve = {
          ...this.dissolve,
          softness: clamp(toNumber(value, this.dissolve.softness), 1.05, 5),
        };
        this.applyDissolveUniforms();
        return;
      case "dissolveStrength":
        this.dissolve = {
          ...this.dissolve,
          strength: clamp(toNumber(value, this.dissolve.strength), 0, 1),
        };
        this.applyDissolveUniforms();
        return;
      case "dissolveGlow":
        this.dissolve = {
          ...this.dissolve,
          glow: clamp(toNumber(value, this.dissolve.glow), 0, 1.5),
        };
        this.applyDissolveUniforms();
        return;
      default:
        return;
    }
  }
  animate(delta: number): void {
    if (!this.material) return;
    this.material.uniforms.uTime.value += delta;
    this.syncCameraLocal();
    this.syncMatrices();
  }
  buildFromHeat(topologyHeat: GraphTopologyHeatData | null): void {
    const cells = topologyHeat?.cells ?? [];
    if (cells.length === 0) {
      this.clearVolume();
      return;
    }
    const sampled = downsampleUniform(cells, MAX_SOURCE_CELLS);
    const seeds: HeatSeed[] = sampled.map((cell) => ({
      id: cell.id,
      x: cell.x,
      y: cell.y,
      z: cell.z,
      flux: clamp(cell.flux, 0, 1),
      branchiness: clamp(cell.branchiness, 0, 1),
      curation: clamp(cell.curation, 0, 1),
    }));
    const bounds = computeSeedBounds(seeds);
    if (!bounds) {
      this.clearVolume();
      return;
    }
    const gridSize = clamp(Math.round(topologyHeat?.gridSize ?? 30), MIN_GRID_SIZE, MAX_GRID_SIZE);
    const grid = buildHeatGrid(seeds, gridSize, bounds);
    this.applyVolume(bounds, createVolumeTexture(grid));
  }
  buildFromPositions(positions: OctreeCellPosition[]): void {
    if (positions.length === 0) {
      this.clearVolume();
      return;
    }
    const stride = Math.max(1, Math.ceil(positions.length / FALLBACK_SOURCE_POINTS));
    const seeds: HeatSeed[] = [];
    for (let i = 0; i < positions.length && seeds.length < FALLBACK_SOURCE_POINTS; i += stride) {
      const point = positions[i];
      seeds.push({
        id: point.id,
        x: point.x,
        y: point.y,
        z: point.z,
        flux: 0.35,
        branchiness: 0.16,
        curation: 0,
      });
    }
    const bounds = computeSeedBounds(seeds);
    if (!bounds) {
      this.clearVolume();
      return;
    }
    const grid = buildHeatGrid(seeds, FALLBACK_GRID_SIZE, bounds);
    this.applyVolume(bounds, createVolumeTexture(grid));
  }
  dispose(): void {
    this.clearVolume();
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    super.dispose();
  }
  private applyVolume(bounds: Bounds3, texture: THREE.Data3DTexture): void {
    this.disposeTexture();
    this.texture = texture;
    if (!this.material) {
      this.material = createTopologyVolumeDissolveMaterial(texture);
    } else {
      this.material.uniforms.uVolumeTex.value = texture;
    }
    this.applyLightingUniforms();
    this.applyTuningUniforms();
    this.applyDissolveUniforms();
    if (!this.geometry) this.geometry = new THREE.BoxGeometry(1, 1, 1);
    if (!this.mesh) {
      this.mesh = new THREE.Mesh(this.geometry, this.material);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 9.1;
      this.mesh.visible = this.isVisible();
      this.group.add(this.mesh);
    } else {
      this.mesh.material = this.material;
    }
    const sizeX = Math.max(bounds.maxX - bounds.minX, 1);
    const sizeY = Math.max(bounds.maxY - bounds.minY, 1);
    const sizeZ = Math.max(bounds.maxZ - bounds.minZ, 1);
    const centerX = (bounds.minX + bounds.maxX) * 0.5;
    const centerY = (bounds.minY + bounds.maxY) * 0.5;
    const centerZ = (bounds.minZ + bounds.maxZ) * 0.5;
    this.mesh.position.set(centerX, centerY, centerZ);
    this.mesh.scale.set(sizeX, sizeY, sizeZ);
    this.mesh.updateMatrixWorld(true);
    this.mesh.visible = this.isVisible();
    this.syncCameraLocal();
    this.syncMatrices();
    this.syncChainUniforms();
  }
  private syncCameraLocal(): void {
    if (!this.mesh || !this.material) return;
    this.mesh.updateMatrixWorld(true);
    this.tmpCameraWorld.copy(this.camera.position);
    this.camera.getWorldDirection(this.tmpForwardWorld);
    this.tmpAheadWorld.copy(this.tmpCameraWorld).add(this.tmpForwardWorld);
    this.tmpCameraLocal.copy(this.tmpCameraWorld);
    this.mesh.worldToLocal(this.tmpCameraLocal);
    this.tmpAheadLocal.copy(this.tmpAheadWorld);
    this.mesh.worldToLocal(this.tmpAheadLocal);
    this.tmpForwardLocal
      .copy(this.tmpAheadLocal)
      .sub(this.tmpCameraLocal);
    if (this.tmpForwardLocal.lengthSq() < 1e-8) {
      this.tmpForwardLocal.set(0, 0, -1);
    } else {
      this.tmpForwardLocal.normalize();
    }
    this.material.uniforms.uCameraPosLocal.value.copy(this.tmpCameraLocal);
    this.material.uniforms.uCameraForwardLocal.value.copy(this.tmpForwardLocal);
  }
  private syncMatrices(): void {
    if (!this.mesh || !this.material) return;
    this.mesh.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.material.uniforms.uModel.value.copy(this.mesh.matrixWorld);
    this.material.uniforms.uViewProj.value.copy(this.viewProj);
  }
  private syncChainUniforms(): void {
    if (!this.mesh || !this.material) return;
    const segA = this.material.uniforms.uChainSegA.value;
    const segB = this.material.uniforms.uChainSegB.value;
    const maxSegments = Math.max(0, Math.min(this.chainWorldPath.length - 1, MAX_CHAIN_SEGMENTS));
    this.mesh.updateMatrixWorld(true);
    for (let i = 0; i < maxSegments; i++) {
      segA[i].copy(this.mesh.worldToLocal(this.chainWorldPath[i].clone()));
      segB[i].copy(this.mesh.worldToLocal(this.chainWorldPath[i + 1].clone()));
    }
    for (let i = maxSegments; i < MAX_CHAIN_SEGMENTS; i++) {
      segA[i].set(2, 2, 2);
      segB[i].set(2, 2, 2);
    }
    this.material.uniforms.uChainSegmentCount.value = maxSegments;
  }
  private applyLightingUniforms(): void {
    if (!this.material) return;
    this.material.uniforms.uLightEnabled.value = this.lighting.enabled ? 1 : 0;
    this.material.uniforms.uAmbient.value = this.lighting.ambient;
    this.material.uniforms.uLightStrength.value = this.lighting.key;
    this.material.uniforms.uRimStrength.value = this.lighting.rim;
    this.material.uniforms.uSpecStrength.value = this.lighting.spec;
  }
  private applyTuningUniforms(): void {
    if (!this.material) return;
    this.material.uniforms.uDensityBoost.value = this.autoDensityBoost * this.tuning.densityMul;
    this.material.uniforms.uStepCount.value = clamp(Math.round(this.autoStepCount * this.tuning.stepMul), 24, 128);
    this.material.uniforms.uOpacity.value = this.tuning.opacity;
    this.material.uniforms.uThreshold.value = this.tuning.threshold;
    this.material.uniforms.uNoiseScale.value = this.tuning.noiseScale;
    this.material.uniforms.uNoiseContrast.value = this.tuning.noiseContrast;
    this.material.uniforms.uDotScale.value = this.tuning.dotScale;
    this.material.uniforms.uDotStrength.value = this.tuning.dotStrength;
    this.material.uniforms.uStrandScale.value = this.tuning.strandScale;
    this.material.uniforms.uStrandStrength.value = this.tuning.strandStrength;
    this.material.uniforms.uFlow.value.set(this.tuning.flowX, this.tuning.flowY, this.tuning.flowZ);
  }
  private applyDissolveUniforms(): void {
    if (!this.material) return;
    const inner = clamp(this.dissolve.radius * 0.9, 0.008, 0.2);
    const outer = clamp(this.dissolve.radius * this.dissolve.softness * 1.3, inner + 0.004, 0.24);
    this.material.uniforms.uDissolveEnabled.value = this.dissolve.enabled ? 1 : 0;
    this.material.uniforms.uDissolveRadius.value = this.dissolve.radius;
    this.material.uniforms.uDissolveSoftness.value = this.dissolve.softness;
    this.material.uniforms.uDissolveStrength.value = this.dissolve.strength;
    this.material.uniforms.uDissolveGlow.value = this.dissolve.glow;
    this.material.uniforms.uPovDissolveEnabled.value = this.dissolve.enabled ? 1 : 0;
    this.material.uniforms.uPovDissolveInner.value = inner;
    this.material.uniforms.uPovDissolveOuter.value = outer;
    this.material.uniforms.uPovDissolveStrength.value = clamp(this.dissolve.strength * 0.92, 0, 1);
    this.material.uniforms.uPovDissolveGlow.value = clamp(this.dissolve.glow * 0.74, 0, 1.5);
    this.material.uniforms.uPovLookAhead.value = clamp(this.dissolve.radius * 1.15, 0.01, 0.22);
  }
  private clearVolume(): void {
    if (this.mesh) {
      this.group.remove(this.mesh);
      this.mesh = null;
    }
    this.disposeTexture();
  }
  private disposeTexture(): void {
    this.texture?.dispose();
    this.texture = null;
  }
}
