import * as THREE from "three";
import type {
  GraphAreaLabel,
  GraphTopologyData,
  GraphTopologyHeatData,
  OctreeCellPosition,
} from "./types";
import type { FrustumTest } from "./systems/OctreeTraversal";
import { NebulaLayer } from "./layers/NebulaLayer";
import { DetailLayer } from "./layers/DetailLayer";
import { ChainLayer } from "./layers/ChainLayer";
import {
  ChainTelemetryLayer,
  type ChainNodeTelemetry,
} from "./layers/ChainTelemetryLayer";
import { TopologyShellLayer } from "./layers/TopologyShellLayer";
import { TopologyTextureLayer } from "./layers/TopologyTextureLayer";
import { TopologyVolumeLayer } from "./layers/TopologyVolumeLayer";
import { PointLabelLayer, type PointLabel } from "./layers/PointLabelLayer";
import { PostProcessing } from "./systems/PostProcessing";
import { CameraController } from "./systems/CameraController";
import type {
  GraphLayerVisibility,
  GraphTelemetry,
  GraphVolumeLighting,
  GraphVolumeTuning,
} from "./graphDebugTypes";
import {
  DEFAULT_GRAPH_VOLUME_LIGHTING,
  DEFAULT_GRAPH_VOLUME_TUNING,
} from "./graphDebugTypes";
import type { LayerControlPanel, LayerControlValue } from "./controls/layerControls";
import type { GraphViewSnapshot } from "./utils/viewToken";
export type {
  ChainNodeTelemetry,
  GraphLayerVisibility,
  GraphTelemetry,
  GraphVolumeLighting,
  GraphVolumeTuning,
};
export class GraphRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private cameraController: CameraController | null = null;
  private postProcessing: PostProcessing | null = null;
  private nebulaLayer: NebulaLayer | null = null;
  private detailLayer: DetailLayer | null = null;
  private chainLayer: ChainLayer | null = null;
  private chainTelemetryLayer: ChainTelemetryLayer | null = null;
  private topologyShellLayer: TopologyShellLayer | null = null;
  private topologyTextureLayer: TopologyTextureLayer | null = null;
  private topologyVolumeLayer: TopologyVolumeLayer | null = null;
  private pointLabelLayer: PointLabelLayer | null = null;
  private animationId: number | null = null;
  private timer = new THREE.Timer();
  private container: HTMLElement;
  private storedPositions: Array<{ id: string; x: number; y: number; z: number }> = [];
  private currentExtent = 50;
  private rootSpread = 50;
  private focusChainNodeIds = new Set<string>();
  private chainFocusPositions: Array<{ id: string; index: number; x: number; y: number; z: number }> = [];
  private layerVisibility: GraphLayerVisibility = {
    nebula: true,
    chain: true,
    detail: true,
    labels: true,
    nodeTelemetry: true,
    contour: false,
    topologyTexture: false,
    topologyVolume: false,
  };
  private volumeLighting: GraphVolumeLighting = DEFAULT_GRAPH_VOLUME_LIGHTING;
  private volumeTuning: GraphVolumeTuning = DEFAULT_GRAPH_VOLUME_TUNING;

  constructor(container: HTMLElement) {
    this.container = container;
  }
  init(): void {
    const { clientWidth: width, clientHeight: height } = this.container;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.cameraController = new CameraController(
      this.renderer.domElement,
      width / height,
    );

    this.nebulaLayer = new NebulaLayer(this.scene);
    this.detailLayer = new DetailLayer(this.scene);
    this.chainLayer = new ChainLayer(this.scene);
    this.chainTelemetryLayer = new ChainTelemetryLayer(this.scene);
    this.topologyShellLayer = new TopologyShellLayer(this.scene);
    this.topologyTextureLayer = new TopologyTextureLayer(this.scene);
    this.topologyVolumeLayer = new TopologyVolumeLayer(
      this.scene,
      this.cameraController.camera,
    );
    this.topologyVolumeLayer.setLighting(this.volumeLighting);
    this.topologyVolumeLayer.setTuning(this.volumeTuning);
    this.pointLabelLayer = new PointLabelLayer(this.scene);
    this.nebulaLayer.resize(width, height);

    this.postProcessing = new PostProcessing(
      this.renderer,
      this.scene,
      this.cameraController.camera,
    );
    this.loop();
  }
  setPositions(positions: OctreeCellPosition[]): void {
    if (!this.nebulaLayer) return;
    const extent = this.computeExtent(positions);
    this.currentExtent = extent;
    this.detailLayer?.setScale(extent);
    this.chainLayer?.setScale(extent);
    this.pointLabelLayer?.setScale(extent);
    this.topologyVolumeLayer?.setScale(extent);
    this.nebulaLayer.buildFromPositions(positions);
    this.storedPositions = positions.map((p) => ({
      id: p.id,
      x: p.x, y: p.y, z: p.z,
    }));
  }
  setTopologyShellPositions(positions: OctreeCellPosition[]): void {
    this.topologyShellLayer?.buildFromPositions(positions);
  }
  setTopologyShellData(
    topology: GraphTopologyData | null,
    areas: GraphAreaLabel[],
  ): void {
    this.topologyShellLayer?.buildFromTopology(topology, areas);
  }
  setTopologyTexturePositions(positions: OctreeCellPosition[]): void {
    this.topologyTextureLayer?.buildFromPositions(positions);
  }
  setTopologyTextureData(
    topology: GraphTopologyData | null,
    areas: GraphAreaLabel[],
  ): void {
    this.topologyTextureLayer?.buildFromTopology(topology, areas);
  }
  setTopologyVolumePositions(positions: OctreeCellPosition[]): void {
    this.topologyVolumeLayer?.buildFromPositions(positions);
  }
  setTopologyVolumeData(topologyHeat: GraphTopologyHeatData | null): void {
    this.topologyVolumeLayer?.buildFromHeat(topologyHeat);
  }
  setVolumeLighting(next: Partial<GraphVolumeLighting>): void {
    this.volumeLighting = { ...this.volumeLighting, ...next };
    this.topologyVolumeLayer?.setLighting(this.volumeLighting);
  }
  getVolumeLighting(): GraphVolumeLighting {
    return { ...this.volumeLighting };
  }
  setVolumeTuning(next: Partial<GraphVolumeTuning>): void {
    this.volumeTuning = { ...this.volumeTuning, ...next };
    this.topologyVolumeLayer?.setTuning(this.volumeTuning);
  }
  getVolumeTuning(): GraphVolumeTuning {
    return { ...this.volumeTuning };
  }
  getLayerControlPanels(): LayerControlPanel[] {
    if (!this.topologyVolumeLayer) return [];
    return [this.topologyVolumeLayer.getControlPanel()];
  }
  setLayerControlValue(
    panelId: string,
    controlId: string,
    value: LayerControlValue,
  ): void {
    if (panelId !== "topologyVolume") return;
    this.topologyVolumeLayer?.setControlValue(controlId, value);
    this.volumeLighting = this.topologyVolumeLayer?.getLighting() ?? this.volumeLighting;
    this.volumeTuning = this.topologyVolumeLayer?.getTuning() ?? this.volumeTuning;
  }
  resetLayerControlPanel(panelId: string): void {
    if (panelId !== "topologyVolume") return;
    this.topologyVolumeLayer?.resetControls();
    this.volumeLighting = this.topologyVolumeLayer?.getLighting() ?? this.volumeLighting;
    this.volumeTuning = this.topologyVolumeLayer?.getTuning() ?? this.volumeTuning;
  }
  frameBounds(
    centroid: { x: number; y: number; z: number },
    spread: number,
    bounds?: {
      minX: number;
      minY: number;
      minZ: number;
      maxX: number;
      maxY: number;
      maxZ: number;
    },
  ): void {
    const radius = bounds
      ? this.computeBoundsRadius(bounds)
      : Math.max(spread, 1);
    this.rootSpread = Math.max(radius, 1);
    this.cameraController?.frameBounds(centroid, spread, bounds);
  }
  getCameraPosition(): { x: number; y: number; z: number } {
    return this.cameraController?.getPosition() ?? { x: 0, y: 5, z: 35 };
  }
  getOrbitTarget(): { x: number; y: number; z: number } {
    return this.cameraController?.getTarget() ?? { x: 0, y: 0, z: 0 };
  }
  getFrustumTest(): FrustumTest | undefined {
    return this.cameraController?.getFrustumTest();
  }
  getTelemetry(): GraphTelemetry | null {
    return this.cameraController?.getTelemetry() ?? null;
  }
  getVisibleChainTelemetry(): ChainNodeTelemetry[] {
    return this.chainTelemetryLayer?.getVisibleTelemetry() ?? [];
  }
  applyViewSnapshot(snapshot: GraphViewSnapshot): boolean {
    if (!this.cameraController) return false;
    this.cameraController.setView({
      camera: snapshot.camera,
      target: snapshot.target,
      fov: snapshot.fov,
      autoRotate: snapshot.autoRotate,
    });
    if (snapshot.layerVisibility) {
      this.setLayerVisibility(snapshot.layerVisibility);
    }
    return true;
  }
  getLayerVisibility(): GraphLayerVisibility {
    return this.layerVisibility;
  }
  setLayerVisibility(next: Partial<GraphLayerVisibility>): void {
    this.layerVisibility = { ...this.layerVisibility, ...next };
    this.nebulaLayer?.setBaseVisible(this.layerVisibility.nebula);
    this.nebulaLayer?.setContourVisible(false);
    this.chainLayer?.setVisible(this.layerVisibility.chain);
    this.detailLayer?.setEnabled(this.layerVisibility.detail);
    this.chainTelemetryLayer?.setVisible(this.layerVisibility.nodeTelemetry);
    this.topologyShellLayer?.setVisible(this.layerVisibility.contour);
    this.topologyTextureLayer?.setVisible(this.layerVisibility.topologyTexture);
    this.topologyVolumeLayer?.setVisible(this.layerVisibility.topologyVolume);
  }
  setChainPositions(
    positions: { x: number; y: number; z: number }[],
    nodeIds?: string[],
  ): void {
    if (!this.chainLayer || positions.length === 0) return;
    this.chainLayer.setScale(this.currentExtent);
    this.chainLayer.updateFromPositions(positions);
    this.chainFocusPositions = positions.map((p, idx) => ({
      id: nodeIds && nodeIds.length === positions.length
        ? nodeIds[idx]
        : `chain-${idx}`,
      index: idx,
      x: p.x,
      y: p.y,
      z: p.z,
    }));
    this.chainTelemetryLayer?.setChainNodes(this.chainFocusPositions);
  }
  setFocusLabels(labels: PointLabel[]): void {
    this.pointLabelLayer?.setLabels(
      labels.map((label) => ({ ...label, kind: label.kind ?? "node" })),
    );
  }
  setFocusScope(chainNodeIds: string[] | null): void {
    this.focusChainNodeIds = new Set(chainNodeIds ?? []);
  }

  getFocusNodeIds(limit = 6): string[] {
    if (!this.cameraController || this.storedPositions.length === 0) return [];
    if (this.focusChainNodeIds.size === 0) return [];

    const cameraPos = this.cameraController.getPosition();
    const spread = Math.max(this.rootSpread, this.currentExtent * 0.25, 1);
    const radius = Math.max(4, spread * 0.12);
    const r2 = radius * radius;

    const chainPoints = this.chainFocusPositions.filter((p) =>
      this.focusChainNodeIds.has(p.id),
    );
    if (chainPoints.length === 0) return [];

    const adjacencyRadius2 = Math.max(1, spread * 0.08) ** 2;
    const candidates = this.storedPositions
      .map((p) => {
        const dx = p.x - cameraPos.x;
        const dy = p.y - cameraPos.y;
        const dz = p.z - cameraPos.z;
        const cameraD2 = dx * dx + dy * dy + dz * dz;
        const isChain = this.focusChainNodeIds.has(p.id);
        if (cameraD2 > r2) return null;
        if (isChain) {
          return { id: p.id, score: cameraD2, isChain: true };
        }

        let nearChain = false;
        for (const chainPoint of chainPoints) {
          const cx = p.x - chainPoint.x;
          const cy = p.y - chainPoint.y;
          const cz = p.z - chainPoint.z;
          const d2 = cx * cx + cy * cy + cz * cz;
          if (d2 <= adjacencyRadius2) {
            nearChain = true;
            break;
          }
        }
        if (!nearChain) return null;
        return { id: p.id, score: cameraD2 + spread * 0.05, isChain: false };
      })
      .filter((entry): entry is { id: string; score: number; isChain: boolean } =>
        Boolean(entry),
      )
      .sort((a, b) => {
        if (a.isChain !== b.isChain) return a.isChain ? -1 : 1;
        return a.score - b.score;
      })
      .slice(0, limit);
    return candidates.map((p) => p.id);
  }

  resize(width: number, height: number): void {
    if (!this.renderer || !this.cameraController || !this.postProcessing)
      return;

    this.renderer.setSize(width, height);
    this.cameraController.resize(width, height);
    this.postProcessing.resize(width, height);
    this.nebulaLayer?.resize(width, height);
  }

  dispose(): void {
    if (this.animationId != null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }

    this.nebulaLayer?.dispose();
    this.nebulaLayer = null;
    this.detailLayer?.dispose();
    this.detailLayer = null;
    this.chainLayer?.dispose();
    this.chainLayer = null;
    this.chainTelemetryLayer?.dispose();
    this.chainTelemetryLayer = null;
    this.topologyShellLayer?.dispose();
    this.topologyShellLayer = null;
    this.topologyTextureLayer?.dispose();
    this.topologyTextureLayer = null;
    this.topologyVolumeLayer?.dispose();
    this.topologyVolumeLayer = null;
    this.pointLabelLayer?.dispose();
    this.pointLabelLayer = null;
    this.postProcessing?.dispose();
    this.postProcessing = null;
    this.cameraController?.dispose();
    this.cameraController = null;

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentElement) {
        this.renderer.domElement.parentElement.removeChild(
          this.renderer.domElement,
        );
      }
      this.renderer = null;
    }

    this.scene = null;
    this.storedPositions = [];
    this.chainFocusPositions = [];
  }

  private computeExtent(
    positions: Array<{ x: number; y: number; z: number }>,
  ): number {
    if (positions.length === 0) return 50;
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;
    for (const p of positions) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    }
    return Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
  }

  private loop = (): void => {
    if (!this.renderer) return;

    this.animationId = requestAnimationFrame(this.loop);

    this.timer.update();
    const delta = this.timer.getDelta();
    const now = performance.now();

    this.cameraController?.update();
    const cameraDistance = this.computeCameraDistance();
    const detailOpacity = this.layerVisibility.detail
      ? this.computeDetailOpacity(cameraDistance)
      : 0;
    this.nebulaLayer?.setZoomOpacity(this.layerVisibility.nebula ? 1 : 0);
    this.detailLayer?.setZoomOpacity(detailOpacity);
    this.pointLabelLayer?.setVisible(
      this.layerVisibility.labels && detailOpacity > 0.74,
    );
    if (this.cameraController) {
      this.nebulaLayer?.setCameraContext(
        this.cameraController.camera.position,
        this.rootSpread,
        cameraDistance,
      );
      this.chainTelemetryLayer?.update(this.cameraController.camera);
      this.pointLabelLayer?.updateForCamera(this.cameraController.camera);
    }
    this.nebulaLayer?.animate(delta);
    this.detailLayer?.animate(delta);
    this.topologyTextureLayer?.animate(delta);
    this.topologyVolumeLayer?.animate(delta);
    if (this.renderer && this.cameraController) {
      this.nebulaLayer?.renderDensity(this.renderer, this.cameraController.camera);
    }

    if (
      this.detailLayer &&
      this.cameraController &&
      this.storedPositions.length > 0 &&
      detailOpacity > 0.01
    ) {
      this.detailLayer.updateNearCamera(
        this.cameraController.camera,
        this.storedPositions,
        now,
      );
    }

    this.postProcessing?.render();
  };

  private computeDetailOpacity(cameraDistance: number): number {
    if (!this.cameraController) {
      return 0;
    }
    const spread = Math.max(this.rootSpread, this.currentExtent * 0.25, 1);
    const nearDistance = spread * 0.2;
    const farDistance = spread * 0.95;
    return 1 - this.smoothstep(nearDistance, farDistance, cameraDistance);
  }

  private smoothstep(edge0: number, edge1: number, x: number): number {
    if (edge1 <= edge0) return x < edge0 ? 0 : 1;
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  private computeBoundsRadius(bounds: {
    minX: number;
    minY: number;
    minZ: number;
    maxX: number;
    maxY: number;
    maxZ: number;
  }): number {
    const dx = bounds.maxX - bounds.minX;
    const dy = bounds.maxY - bounds.minY;
    const dz = bounds.maxZ - bounds.minZ;
    return Math.max(Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.5, 1);
  }

  private computeCameraDistance(): number {
    if (!this.cameraController) return 0;
    const position = this.cameraController.getPosition();
    const target = this.cameraController.getTarget();
    const dx = position.x - target.x;
    const dy = position.y - target.y;
    const dz = position.z - target.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
}
