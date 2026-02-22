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
} from "./heatField";
import {
  createTopologyVolumeMaterial,
  type TopologyVolumeMaterial,
} from "./topologyVolumeShaders";

const MAX_SOURCE_CELLS = 12_000;
const FALLBACK_SOURCE_POINTS = 3_600;
const MIN_GRID_SIZE = 16;
const MAX_GRID_SIZE = 44;
const FALLBACK_GRID_SIZE = 24;
const CONTROL_PANEL_ID = "topologyVolume";
const CONTROL_SCHEMA = [
  { id: "enabled", label: "lit", kind: "toggle" as const },
  { id: "ambient", label: "ambient", kind: "slider" as const, min: 0, max: 1.4, step: 0.01 },
  { id: "key", label: "key", kind: "slider" as const, min: 0, max: 1.4, step: 0.01 },
  { id: "rim", label: "rim", kind: "slider" as const, min: 0, max: 0.5, step: 0.005 },
  { id: "spec", label: "spec", kind: "slider" as const, min: 0, max: 2, step: 0.01 },
  { id: "densityMul", label: "density", kind: "slider" as const, min: 0.3, max: 2.5, step: 0.01 },
  { id: "stepMul", label: "steps", kind: "slider" as const, min: 0.5, max: 1.6, step: 0.01 },
  { id: "opacity", label: "opacity", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "threshold", label: "threshold", kind: "slider" as const, min: 0.001, max: 0.08, step: 0.001 },
  { id: "noiseScale", label: "noise", kind: "slider" as const, min: 4, max: 70, step: 0.1 },
  { id: "noiseContrast", label: "contrast", kind: "slider" as const, min: 0.5, max: 3, step: 0.01 },
  { id: "dotScale", label: "dotScale", kind: "slider" as const, min: 20, max: 260, step: 1 },
  { id: "dotStrength", label: "dots", kind: "slider" as const, min: 0, max: 1.5, step: 0.01 },
  { id: "strandScale", label: "strandSc", kind: "slider" as const, min: 8, max: 120, step: 1 },
  { id: "strandStrength", label: "strands", kind: "slider" as const, min: 0, max: 1.5, step: 0.01 },
  { id: "flowX", label: "flowX", kind: "slider" as const, min: -0.05, max: 0.05, step: 0.001 },
  { id: "flowY", label: "flowY", kind: "slider" as const, min: -0.05, max: 0.05, step: 0.001 },
  { id: "flowZ", label: "flowZ", kind: "slider" as const, min: -0.05, max: 0.05, step: 0.001 },
];

export class TopologyVolumeLayer extends GraphLayerBase {
  private mesh: THREE.Mesh<THREE.BoxGeometry, TopologyVolumeMaterial> | null = null;
  private geometry: THREE.BoxGeometry | null = null;
  private material: TopologyVolumeMaterial | null = null;
  private texture: THREE.Data3DTexture | null = null;
  private viewProj = new THREE.Matrix4();
  private lighting: GraphVolumeLighting = DEFAULT_GRAPH_VOLUME_LIGHTING;
  private tuning: GraphVolumeTuning = DEFAULT_GRAPH_VOLUME_TUNING;
  private autoDensityBoost = 2.2;
  private autoStepCount = 84;

  constructor(
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Volume" });
  }

  setScale(extent: number): void {
    this.autoDensityBoost = clamp(220 / Math.max(extent, 1), 1.6, 3.0);
    this.autoStepCount = extent > 800 ? 78 : 90;
    this.applyTuningUniforms();
  }

  setLighting(next: Partial<GraphVolumeLighting>): void {
    this.lighting = {
      ...this.lighting,
      ...next,
      ambient: clamp((next.ambient ?? this.lighting.ambient), 0, 1.4),
      key: clamp((next.key ?? this.lighting.key), 0, 1.4),
      rim: clamp((next.rim ?? this.lighting.rim), 0, 0.5),
      spec: clamp((next.spec ?? this.lighting.spec), 0, 2),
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
    this.applyLightingUniforms();
    this.applyTuningUniforms();
  }

  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        enabled: this.lighting.enabled,
        ambient: this.lighting.ambient,
        key: this.lighting.key,
        rim: this.lighting.rim,
        spec: this.lighting.spec,
        densityMul: this.tuning.densityMul,
        stepMul: this.tuning.stepMul,
        opacity: this.tuning.opacity,
        threshold: this.tuning.threshold,
        noiseScale: this.tuning.noiseScale,
        noiseContrast: this.tuning.noiseContrast,
        dotScale: this.tuning.dotScale,
        dotStrength: this.tuning.dotStrength,
        strandScale: this.tuning.strandScale,
        strandStrength: this.tuning.strandStrength,
        flowX: this.tuning.flowX,
        flowY: this.tuning.flowY,
        flowZ: this.tuning.flowZ,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "enabled":
        this.setLighting({ enabled: Boolean(value) });
        return;
      case "ambient":
        this.setLighting({ ambient: toNumber(value, this.lighting.ambient) });
        return;
      case "key":
        this.setLighting({ key: toNumber(value, this.lighting.key) });
        return;
      case "rim":
        this.setLighting({ rim: toNumber(value, this.lighting.rim) });
        return;
      case "spec":
        this.setLighting({ spec: toNumber(value, this.lighting.spec) });
        return;
      case "densityMul":
        this.setTuning({ densityMul: toNumber(value, this.tuning.densityMul) });
        return;
      case "stepMul":
        this.setTuning({ stepMul: toNumber(value, this.tuning.stepMul) });
        return;
      case "threshold":
        this.setTuning({ threshold: toNumber(value, this.tuning.threshold) });
        return;
      case "opacity":
        this.setTuning({ opacity: toNumber(value, this.tuning.opacity) });
        return;
      case "noiseScale":
        this.setTuning({ noiseScale: toNumber(value, this.tuning.noiseScale) });
        return;
      case "noiseContrast":
        this.setTuning({ noiseContrast: toNumber(value, this.tuning.noiseContrast) });
        return;
      case "dotScale":
        this.setTuning({ dotScale: toNumber(value, this.tuning.dotScale) });
        return;
      case "dotStrength":
        this.setTuning({ dotStrength: toNumber(value, this.tuning.dotStrength) });
        return;
      case "strandScale":
        this.setTuning({ strandScale: toNumber(value, this.tuning.strandScale) });
        return;
      case "strandStrength":
        this.setTuning({ strandStrength: toNumber(value, this.tuning.strandStrength) });
        return;
      case "flowX":
        this.setTuning({ flowX: toNumber(value, this.tuning.flowX) });
        return;
      case "flowY":
        this.setTuning({ flowY: toNumber(value, this.tuning.flowY) });
        return;
      case "flowZ":
        this.setTuning({ flowZ: toNumber(value, this.tuning.flowZ) });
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

    const gridSize = clamp(
      Math.round(topologyHeat?.gridSize ?? 30),
      MIN_GRID_SIZE,
      MAX_GRID_SIZE,
    );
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
    for (
      let i = 0;
      i < positions.length && seeds.length < FALLBACK_SOURCE_POINTS;
      i += stride
    ) {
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

  private applyVolume(bounds: Bounds3, texture: THREE.Data3DTexture): void {
    this.disposeTexture();
    this.texture = texture;

    if (!this.material) {
      this.material = createTopologyVolumeMaterial(texture);
    } else {
      this.material.uniforms.uVolumeTex.value = texture;
    }
    this.applyLightingUniforms();
    this.applyTuningUniforms();

    if (!this.geometry) this.geometry = new THREE.BoxGeometry(1, 1, 1);
    if (!this.mesh) {
      this.mesh = new THREE.Mesh(this.geometry, this.material);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 9;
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
  }

  private syncCameraLocal(): void {
    if (!this.mesh || !this.material) return;
    const localCamera = this.mesh.worldToLocal(this.camera.position.clone());
    this.material.uniforms.uCameraPosLocal.value.copy(localCamera);
  }

  private syncMatrices(): void {
    if (!this.mesh || !this.material) return;
    this.mesh.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    this.viewProj.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.material.uniforms.uModel.value.copy(this.mesh.matrixWorld);
    this.material.uniforms.uViewProj.value.copy(this.viewProj);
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
    this.material.uniforms.uStepCount.value = clamp(
      Math.round(this.autoStepCount * this.tuning.stepMul),
      24,
      128,
    );
    this.material.uniforms.uOpacity.value = this.tuning.opacity;
    this.material.uniforms.uThreshold.value = this.tuning.threshold;
    this.material.uniforms.uNoiseScale.value = this.tuning.noiseScale;
    this.material.uniforms.uNoiseContrast.value = this.tuning.noiseContrast;
    this.material.uniforms.uDotScale.value = this.tuning.dotScale;
    this.material.uniforms.uDotStrength.value = this.tuning.dotStrength;
    this.material.uniforms.uStrandScale.value = this.tuning.strandScale;
    this.material.uniforms.uStrandStrength.value = this.tuning.strandStrength;
    this.material.uniforms.uFlow.value.set(
      this.tuning.flowX,
      this.tuning.flowY,
      this.tuning.flowZ,
    );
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

  dispose(): void {
    this.clearVolume();
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    super.dispose();
  }
}

function createVolumeTexture(grid: {
  size: number;
  flux: Float32Array;
  branchiness: Float32Array;
  curation: Float32Array;
}): THREE.Data3DTexture {
  const total = grid.size * grid.size * grid.size;
  const data = new Uint8Array(total * 4);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const flux = Math.sqrt(clamp(grid.flux[i], 0, 1));
    const branch = clamp(grid.branchiness[i], 0, 1);
    const curation = clamp(grid.curation[i], 0, 1);
    data[o] = Math.round(flux * 255);
    data[o + 1] = Math.round(branch * 255);
    data[o + 2] = Math.round(curation * 255);
    data[o + 3] = 255;
  }

  const texture = new THREE.Data3DTexture(data, grid.size, grid.size, grid.size);
  texture.format = THREE.RGBAFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.wrapR = THREE.ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function downsampleUniform<T>(items: T[], target: number): T[] {
  if (items.length <= target) return [...items];
  const stride = Math.max(1, Math.floor(items.length / target));
  const sampled: T[] = [];
  for (let i = 0; i < items.length && sampled.length < target; i += stride) {
    sampled.push(items[i]);
  }
  return sampled;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value: LayerControlValue, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return value;
}
