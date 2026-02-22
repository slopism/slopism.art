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
  createTopologyVolumeCutMaterial,
  MAX_CHAIN_SEGMENTS,
  type TopologyVolumeCutMaterial,
} from "./topologyVolumeCutShaders";
import { clamp, createVolumeTexture, toNumber } from "../TopologyVolumeDissolveLayer/volumeDissolveData";
import {
  CONTROL_PANEL_ID,
  CONTROL_SCHEMA,
  DEFAULT_CUT_CONTROLS,
  DEFAULT_SELECTION_CONTROLS,
  type CutControls,
  type SelectionControls,
  type VolumeCutSelectionSettings,
} from "./volumeCutControls";
import {
  buildCutVolumeFromHeat,
  buildCutVolumeFromPositions,
} from "./volumeCutBuild";
export type { VolumeCutSelectionSettings } from "./volumeCutControls";

export class TopologyVolumeCutLayer extends GraphLayerBase {
  private mesh: THREE.Mesh<THREE.BoxGeometry, TopologyVolumeCutMaterial> | null = null;
  private geometry: THREE.BoxGeometry | null = null;
  private material: TopologyVolumeCutMaterial | null = null;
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
  private cut: CutControls = DEFAULT_CUT_CONTROLS;
  private selection: SelectionControls = DEFAULT_SELECTION_CONTROLS;
  private autoDensityBoost = 2.2;
  private autoStepCount = 84;
  private chainWorldPath: THREE.Vector3[] = [];
  private worldMinScale = 1;
  constructor(
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Volume Cut" });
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
  getSelectionSettings(): VolumeCutSelectionSettings {
    const baseRadius = this.cut.radius * this.worldMinScale;
    const baseWall = this.cut.wallThickness * this.worldMinScale;
    return {
      enabled: this.isVisible() && this.cut.enabled && this.chainWorldPath.length > 1,
      radius: Math.max(baseRadius * this.selection.radiusMul, 0.001),
      wallThickness: Math.max(baseWall * this.selection.wallMul, 0.001),
      wedgeCos: Math.cos(THREE.MathUtils.degToRad(this.cut.wedgeDeg * 0.5)),
      taper: this.cut.taper,
      frontBias: this.selection.frontBias,
    };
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
    this.cut = { ...DEFAULT_CUT_CONTROLS };
    this.selection = { ...DEFAULT_SELECTION_CONTROLS };
    this.applyLightingUniforms();
    this.applyTuningUniforms();
    this.applyCutUniforms();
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
        cutEnabled: this.cut.enabled,
        cutRadius: this.cut.radius,
        cutTaper: this.cut.taper,
        cutWedgeDeg: this.cut.wedgeDeg,
        cutWedgeSoftness: this.cut.wedgeSoftness,
        cutStrength: this.cut.strength,
        cutWallThickness: this.cut.wallThickness,
        cutWallBoost: this.cut.wallBoost,
        sampleRadiusMul: this.selection.radiusMul,
        sampleWallMul: this.selection.wallMul,
        sampleFrontBias: this.selection.frontBias,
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
      case "cutEnabled":
        this.cut = { ...this.cut, enabled: Boolean(value) };
        this.applyCutUniforms();
        return;
      case "cutRadius":
        this.cut = { ...this.cut, radius: clamp(toNumber(value, this.cut.radius), 0.008, 0.2) };
        this.applyCutUniforms();
        return;
      case "cutTaper":
        this.cut = { ...this.cut, taper: clamp(toNumber(value, this.cut.taper), 0.2, 1.2) };
        this.applyCutUniforms();
        return;
      case "cutWedgeDeg":
        this.cut = { ...this.cut, wedgeDeg: clamp(toNumber(value, this.cut.wedgeDeg), 18, 150) };
        this.applyCutUniforms();
        return;
      case "cutWedgeSoftness":
        this.cut = {
          ...this.cut,
          wedgeSoftness: clamp(toNumber(value, this.cut.wedgeSoftness), 0.01, 0.25),
        };
        this.applyCutUniforms();
        return;
      case "cutStrength":
        this.cut = { ...this.cut, strength: clamp(toNumber(value, this.cut.strength), 0, 1) };
        this.applyCutUniforms();
        return;
      case "cutWallThickness":
        this.cut = {
          ...this.cut,
          wallThickness: clamp(toNumber(value, this.cut.wallThickness), 0.004, 0.08),
        };
        this.applyCutUniforms();
        return;
      case "cutWallBoost":
        this.cut = { ...this.cut, wallBoost: clamp(toNumber(value, this.cut.wallBoost), 0, 1.5) };
        this.applyCutUniforms();
        return;
      case "sampleRadiusMul":
        this.selection = {
          ...this.selection,
          radiusMul: clamp(toNumber(value, this.selection.radiusMul), 0.4, 3),
        };
        return;
      case "sampleWallMul":
        this.selection = {
          ...this.selection,
          wallMul: clamp(toNumber(value, this.selection.wallMul), 0.4, 4),
        };
        return;
      case "sampleFrontBias":
        this.selection = {
          ...this.selection,
          frontBias: clamp(toNumber(value, this.selection.frontBias), -1, 1),
        };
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
    const result = buildCutVolumeFromHeat(topologyHeat);
    if (!result) {
      this.clearVolume();
      return;
    }
    this.applyVolume(result.bounds, createVolumeTexture(result.grid));
  }
  buildFromPositions(positions: OctreeCellPosition[]): void {
    const result = buildCutVolumeFromPositions(positions);
    if (!result) {
      this.clearVolume();
      return;
    }
    this.applyVolume(result.bounds, createVolumeTexture(result.grid));
  }
  dispose(): void {
    this.clearVolume();
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    super.dispose();
  }
  private applyVolume(
    bounds: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number },
    texture: THREE.Data3DTexture,
  ): void {
    this.disposeTexture();
    this.texture = texture;
    if (!this.material) {
      this.material = createTopologyVolumeCutMaterial(texture);
    } else {
      this.material.uniforms.uVolumeTex.value = texture;
    }
    this.applyLightingUniforms();
    this.applyTuningUniforms();
    this.applyCutUniforms();
    if (!this.geometry) this.geometry = new THREE.BoxGeometry(1, 1, 1);
    if (!this.mesh) {
      this.mesh = new THREE.Mesh(this.geometry, this.material);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = 9.15;
      this.mesh.visible = this.isVisible();
      this.group.add(this.mesh);
    } else {
      this.mesh.material = this.material;
    }
    const sizeX = Math.max(bounds.maxX - bounds.minX, 1);
    const sizeY = Math.max(bounds.maxY - bounds.minY, 1);
    const sizeZ = Math.max(bounds.maxZ - bounds.minZ, 1);
    this.worldMinScale = Math.max(Math.min(sizeX, sizeY, sizeZ), 1e-3);
    this.mesh.position.set(
      (bounds.minX + bounds.maxX) * 0.5,
      (bounds.minY + bounds.maxY) * 0.5,
      (bounds.minZ + bounds.maxZ) * 0.5,
    );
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
    this.tmpForwardLocal.copy(this.tmpAheadLocal).sub(this.tmpCameraLocal);
    if (this.tmpForwardLocal.lengthSq() < 1e-8) this.tmpForwardLocal.set(0, 0, -1);
    else this.tmpForwardLocal.normalize();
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
    const off = new THREE.Vector3(2, 2, 2);
    for (let i = 0; i < MAX_CHAIN_SEGMENTS; i++) {
      segA[i].copy(off);
      segB[i].copy(off);
    }
    if (this.chainWorldPath.length < 2) {
      this.material.uniforms.uChainSegmentCount.value = 0;
      return;
    }
    const inv = this.mesh.matrixWorld.clone().invert();
    const maxSegments = Math.min(MAX_CHAIN_SEGMENTS, this.chainWorldPath.length - 1);
    for (let i = 0; i < maxSegments; i++) {
      segA[i].copy(this.chainWorldPath[i]).applyMatrix4(inv);
      segB[i].copy(this.chainWorldPath[i + 1]).applyMatrix4(inv);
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
  private applyCutUniforms(): void {
    if (!this.material) return;
    this.material.uniforms.uCutEnabled.value = this.cut.enabled ? 1 : 0;
    this.material.uniforms.uCutRadius.value = this.cut.radius;
    this.material.uniforms.uCutTaper.value = this.cut.taper;
    this.material.uniforms.uCutWedgeCos.value = Math.cos(THREE.MathUtils.degToRad(this.cut.wedgeDeg * 0.5));
    this.material.uniforms.uCutWedgeSoftness.value = this.cut.wedgeSoftness;
    this.material.uniforms.uCutStrength.value = this.cut.strength;
    this.material.uniforms.uCutWallThickness.value = this.cut.wallThickness;
    this.material.uniforms.uCutWallBoost.value = this.cut.wallBoost;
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
