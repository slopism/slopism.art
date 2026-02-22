import * as THREE from "three";
import type { GraphTopologyHeatData, OctreeCellPosition } from "../../types";
import type { GraphVolumeLighting } from "../../graphDebugTypes";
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
const DEFAULT_LIGHTING: GraphVolumeLighting = {
  enabled: true,
  ambient: 0.76,
  key: 0.46,
  rim: 0.07,
  spec: 1.0,
};

export class TopologyVolumeLayer {
  private group = new THREE.Group();
  private visible = false;
  private mesh: THREE.Mesh<THREE.BoxGeometry, TopologyVolumeMaterial> | null = null;
  private geometry: THREE.BoxGeometry | null = null;
  private material: TopologyVolumeMaterial | null = null;
  private texture: THREE.Data3DTexture | null = null;
  private viewProj = new THREE.Matrix4();
  private lighting: GraphVolumeLighting = DEFAULT_LIGHTING;

  constructor(
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    this.group.visible = this.visible;
    this.scene.add(this.group);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  setScale(extent: number): void {
    if (!this.material) return;
    const densityBoost = clamp(220 / Math.max(extent, 1), 1.6, 3.0);
    const stepCount = extent > 800 ? 78 : 90;
    this.material.uniforms.uDensityBoost.value = densityBoost;
    this.material.uniforms.uStepCount.value = stepCount;
    this.material.uniforms.uOpacity.value = 1.0;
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

    if (!this.geometry) this.geometry = new THREE.BoxGeometry(1, 1, 1);
    if (!this.mesh) {
      this.mesh = new THREE.Mesh(this.geometry, this.material);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 9;
      this.mesh.visible = this.visible;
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
    this.mesh.visible = this.visible;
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
    this.scene.remove(this.group);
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
