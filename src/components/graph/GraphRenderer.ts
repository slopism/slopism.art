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
import { TopologyVolumeDissolveLayer } from "./layers/TopologyVolumeDissolveLayer";
import {
  TopologyVolumeCutLayer,
  type VolumeCutSelectionSettings,
} from "./layers/TopologyVolumeCutLayer";
import { ChainCutawayMaskLayer } from "./layers/ChainCutawayMaskLayer";
import {
  ChainSubstitutionLayer,
  type ChainSubstitutionOverlay,
} from "./layers/ChainSubstitutionLayer";
import { OctreeSectionPointsLayer } from "./layers/OctreeSectionPointsLayer";
import {
  OctreeSectionEdgesLayer,
  type OctreeSectionEdgeSegment,
} from "./layers/OctreeSectionEdgesLayer";
import { StellarNodesLayer } from "./layers/StellarNodesLayer";
import { StellarLinksLayer } from "./layers/StellarLinksLayer";
import { PointLabelLayer, type PointLabel } from "./layers/PointLabelLayer";
import {
  TextBillboardLayer,
  type TextBillboardEntry,
  type TextBillboardStyle,
} from "./layers/TextBillboardLayer";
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

export type GraphFocusWindow = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

type NebulaControls = {
  opacity: number;
  pointSize: number;
  densityAlpha: number;
  nearStart: number;
  nearEnd: number;
  densityMin: number;
  densityMax: number;
  densityGamma: number;
  staticMix: number;
  tintStrength: number;
  scanline: number;
  contourOpacity: number;
  contourEdgeMin: number;
  contourEdgeMax: number;
  contourMin: number;
  contourMax: number;
};

type ChainControls = {
  glowSize: number;
  edgeOpacity: number;
  nodeAlpha: number;
  pointScale: number;
};

type DetailControls = {
  opacity: number;
  radius: number;
  ageSpeed: number;
  pointScale: number;
  fog: number;
  maxPoints: number;
};

type LabelControls = {
  nodeScale: number;
  clusterScale: number;
  maxLabels: number;
  nodeOffset: number;
  clusterOffset: number;
  opacity: number;
};

type NodeTelemetryControls = {
  scale: number;
  maxNodes: number;
  opacity: number;
};

type ContourControls = {
  shellOpacity: number;
  wireOpacity: number;
  fillVisible: boolean;
  wireVisible: boolean;
  shellBrightness: number;
  wireBrightness: number;
  resolution: number;
  isolation: number;
  blur: number;
  padding: number;
  connectorMinWeight: number;
  seedBudget: number;
  fallbackSeedBudget: number;
  radiusMul: number;
  strengthMul: number;
};

type TopologyTextureControls = {
  opacity: number;
  noiseScale: number;
  microScale: number;
  flowX: number;
  flowY: number;
  flowZ: number;
  flowSpeed: number;
  coverageMin: number;
  coverageMax: number;
  rimStrength: number;
  cavityStrength: number;
  ridgeStrength: number;
};

const DEFAULT_NEBULA_CONTROLS: NebulaControls = {
  opacity: 1,
  pointSize: 1,
  densityAlpha: 0.36,
  nearStart: 0.06,
  nearEnd: 0.16,
  densityMin: 0.005,
  densityMax: 0.24,
  densityGamma: 1.05,
  staticMix: 0.46,
  tintStrength: 1,
  scanline: 0.05,
  contourOpacity: 0.66,
  contourEdgeMin: 0.012,
  contourEdgeMax: 0.05,
  contourMin: 0.012,
  contourMax: 0.06,
};

const DEFAULT_CHAIN_CONTROLS: ChainControls = {
  glowSize: 4.8,
  edgeOpacity: 0.38,
  nodeAlpha: 0.78,
  pointScale: 1.14,
};

const DEFAULT_DETAIL_CONTROLS: DetailControls = {
  opacity: 1,
  radius: 0.4,
  ageSpeed: 2,
  pointScale: 1,
  fog: 1,
  maxPoints: 20000,
};

const DEFAULT_LABEL_CONTROLS: LabelControls = {
  nodeScale: 1,
  clusterScale: 1,
  maxLabels: 8,
  nodeOffset: 1,
  clusterOffset: 1,
  opacity: 1,
};

const DEFAULT_NODE_TELEMETRY_CONTROLS: NodeTelemetryControls = {
  scale: 1,
  maxNodes: 7,
  opacity: 1,
};

const DEFAULT_CONTOUR_CONTROLS: ContourControls = {
  shellOpacity: 0.24,
  wireOpacity: 0.42,
  fillVisible: true,
  wireVisible: true,
  shellBrightness: 1,
  wireBrightness: 1,
  resolution: 34,
  isolation: 72,
  blur: 0.4,
  padding: 0.16,
  connectorMinWeight: 0.22,
  seedBudget: 680,
  fallbackSeedBudget: 280,
  radiusMul: 1,
  strengthMul: 1,
};

const DEFAULT_TOPOLOGY_TEXTURE_CONTROLS: TopologyTextureControls = {
  opacity: 0.94,
  noiseScale: 0.013,
  microScale: 5.4,
  flowX: 0.01,
  flowY: -0.006,
  flowZ: 0.004,
  flowSpeed: 0.18,
  coverageMin: 0.22,
  coverageMax: 0.82,
  rimStrength: 0.16,
  cavityStrength: 0.58,
  ridgeStrength: 0.24,
};

const DEFAULT_FOCUS_WINDOW: GraphFocusWindow = {
  x0: 0,
  y0: 0,
  x1: 1,
  y1: 1,
};

const CHAIN_TEXT_PINS_STYLE: TextBillboardStyle = {
  font: "500 11px 'Space Grotesk', sans-serif",
  maxWidthPx: 220,
  maxLines: 3,
  lineHeight: 13,
  padX: 7,
  padY: 5,
  minWorldHeight: 0.24,
  maxWorldHeight: 0.8,
  worldPerDistance: 0.012,
  offsetX: 0.9,
  offsetY: 0.68,
  renderOrder: 12.6,
  text: "rgba(232,228,220,0.98)",
};

const CHAIN_TEXT_WHISPERS_STYLE: TextBillboardStyle = {
  font: "500 10px 'Space Grotesk', sans-serif",
  maxWidthPx: 180,
  maxLines: 2,
  lineHeight: 12,
  padX: 6,
  padY: 4,
  minWorldHeight: 0.18,
  maxWorldHeight: 0.58,
  worldPerDistance: 0.011,
  offsetX: 0.84,
  offsetY: 0.6,
  renderOrder: 12.1,
  text: "rgba(138,134,120,0.92)",
};

const CHAIN_TEXT_FULL_STYLE: TextBillboardStyle = {
  font: "500 11px 'Space Grotesk', sans-serif",
  maxWidthPx: 320,
  maxLines: 6,
  lineHeight: 13,
  padX: 8,
  padY: 6,
  minWorldHeight: 0.28,
  maxWorldHeight: 1.3,
  worldPerDistance: 0.013,
  offsetX: 0.95,
  offsetY: 0.72,
  renderOrder: 13.2,
  text: "rgba(232,228,220,0.98)",
};

const AREA_LABEL_MACRO_STYLE: TextBillboardStyle = {
  font: "700 12px 'Space Mono', monospace",
  maxWidthPx: 170,
  maxLines: 2,
  lineHeight: 14,
  padX: 8,
  padY: 5,
  minWorldHeight: 0.54,
  maxWorldHeight: 1.7,
  worldPerDistance: 0.018,
  offsetX: 0.72,
  offsetY: 0.8,
  renderOrder: 11.8,
  text: "rgba(212,168,42,0.96)",
};

const AREA_LABEL_MICRO_STYLE: TextBillboardStyle = {
  font: "600 10px 'Space Mono', monospace",
  maxWidthPx: 150,
  maxLines: 2,
  lineHeight: 12,
  padX: 7,
  padY: 5,
  minWorldHeight: 0.24,
  maxWorldHeight: 0.92,
  worldPerDistance: 0.013,
  offsetX: 0.8,
  offsetY: 0.72,
  renderOrder: 12.2,
  text: "rgba(232,228,220,0.92)",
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
  private topologyVolumeDissolveLayer: TopologyVolumeDissolveLayer | null = null;
  private topologyVolumeCutLayer: TopologyVolumeCutLayer | null = null;
  private chainCutawayMaskLayer: ChainCutawayMaskLayer | null = null;
  private chainSubstitutionLayer: ChainSubstitutionLayer | null = null;
  private octreeSectionPointsLayer: OctreeSectionPointsLayer | null = null;
  private octreeSectionEdgesLayer: OctreeSectionEdgesLayer | null = null;
  private stellarNodesLayer: StellarNodesLayer | null = null;
  private stellarLinksLayer: StellarLinksLayer | null = null;
  private pointLabelLayer: PointLabelLayer | null = null;
  private chainTextPinsLayer: TextBillboardLayer | null = null;
  private chainTextWhispersLayer: TextBillboardLayer | null = null;
  private chainTextFullLayer: TextBillboardLayer | null = null;
  private areaLabelsMacroLayer: TextBillboardLayer | null = null;
  private areaLabelsMicroLayer: TextBillboardLayer | null = null;
  private animationId: number | null = null;
  private timer = new THREE.Timer();
  private container: HTMLElement;
  private storedPositions: Array<{ id: string; x: number; y: number; z: number }> = [];
  private currentExtent = 50;
  private rootSpread = 50;
  private focusChainNodeIds = new Set<string>();
  private chainFocusPositions: Array<{ id: string; index: number; x: number; y: number; z: number }> = [];
  private externalHoveredChainNodeId: string | null = null;
  private pointerHoveredChainNodeId: string | null = null;
  private onHoveredChainNodeChange: ((nodeId: string | null) => void) | null = null;
  private pointerOverCanvas = false;
  private pointerCanvasX = 0;
  private pointerCanvasY = 0;
  private pointerPickVector = new THREE.Vector3();
  private readonly pointerPickRadiusPx = 18;
  private lastChainSignature: string | null = null;
  private focusWindow: GraphFocusWindow = { ...DEFAULT_FOCUS_WINDOW };
  private layerVisibility: GraphLayerVisibility = {
    nebula: true,
    chain: true,
    detail: true,
    labels: true,
    nodeTelemetry: true,
    contour: false,
    topologyTexture: false,
    topologyVolume: false,
    topologyVolumeDissolve: false,
    topologyVolumeCut: false,
    chainCutaway: false,
    chainSubstitutions: false,
    chainTextPins: false,
    chainTextWhispers: false,
    chainTextFull: false,
    areaLabelsMacro: true,
    areaLabelsMicro: true,
    octreeSectionPoints: false,
    octreeSectionEdges: false,
    stellarNodes: false,
    stellarLinks: false,
  };
  private volumeLighting: GraphVolumeLighting = DEFAULT_GRAPH_VOLUME_LIGHTING;
  private volumeTuning: GraphVolumeTuning = DEFAULT_GRAPH_VOLUME_TUNING;
  private nebulaControls: NebulaControls = { ...DEFAULT_NEBULA_CONTROLS };
  private chainControls: ChainControls = { ...DEFAULT_CHAIN_CONTROLS };
  private detailControls: DetailControls = { ...DEFAULT_DETAIL_CONTROLS };
  private labelControls: LabelControls = { ...DEFAULT_LABEL_CONTROLS };
  private nodeTelemetryControls: NodeTelemetryControls = { ...DEFAULT_NODE_TELEMETRY_CONTROLS };
  private contourControls: ContourControls = { ...DEFAULT_CONTOUR_CONTROLS };
  private topologyTextureControls: TopologyTextureControls = { ...DEFAULT_TOPOLOGY_TEXTURE_CONTROLS };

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
    this.renderer.domElement.addEventListener("pointermove", this.handlePointerMove, { passive: true });
    this.renderer.domElement.addEventListener("pointerleave", this.handlePointerLeave);

    this.scene = new THREE.Scene();

    this.cameraController = new CameraController(
      this.renderer.domElement,
      width / height,
    );
    this.cameraController.setFocusWindow(this.focusWindow);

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
    this.topologyVolumeDissolveLayer = new TopologyVolumeDissolveLayer(
      this.scene,
      this.cameraController.camera,
    );
    this.topologyVolumeCutLayer = new TopologyVolumeCutLayer(
      this.scene,
      this.cameraController.camera,
    );
    this.chainCutawayMaskLayer = new ChainCutawayMaskLayer(this.scene);
    this.chainSubstitutionLayer = new ChainSubstitutionLayer(this.scene);
    this.octreeSectionPointsLayer = new OctreeSectionPointsLayer(this.scene);
    this.octreeSectionEdgesLayer = new OctreeSectionEdgesLayer(this.scene);
    this.stellarNodesLayer = new StellarNodesLayer(this.scene);
    this.stellarLinksLayer = new StellarLinksLayer(this.scene);
    this.chainTextPinsLayer = new TextBillboardLayer(this.scene, {
      id: "chainTextPins",
      label: "Chain Text Pins",
      style: CHAIN_TEXT_PINS_STYLE,
      controls: {
        maxLabels: 18,
        scale: 1,
        offset: 1,
        opacity: 0.94,
        minZoom: 0.86,
        maxZoom: 40,
        textTrim: 150,
      },
    });
    this.chainTextWhispersLayer = new TextBillboardLayer(this.scene, {
      id: "chainTextWhispers",
      label: "Adjacent Whispers",
      style: CHAIN_TEXT_WHISPERS_STYLE,
      controls: {
        maxLabels: 24,
        scale: 0.94,
        offset: 1.08,
        opacity: 0.72,
        minZoom: 0.78,
        maxZoom: 40,
        textTrim: 90,
      },
    });
    this.chainTextFullLayer = new TextBillboardLayer(this.scene, {
      id: "chainTextFull",
      label: "Node Full Text",
      style: CHAIN_TEXT_FULL_STYLE,
      controls: {
        maxLabels: 6,
        scale: 1,
        offset: 1,
        opacity: 0.92,
        minZoom: 1.42,
        maxZoom: 40,
        textTrim: 560,
      },
    });
    this.areaLabelsMacroLayer = new TextBillboardLayer(this.scene, {
      id: "areaLabelsMacro",
      label: "Area Labels Macro",
      style: AREA_LABEL_MACRO_STYLE,
      controls: {
        maxLabels: 4,
        scale: 1.36,
        offset: 1,
        opacity: 0.96,
        sizeMin: 1.25,
        sizeMax: 4.2,
        minZoom: 0.08,
        maxZoom: 40,
        textTrim: 36,
      },
    });
    this.areaLabelsMicroLayer = new TextBillboardLayer(this.scene, {
      id: "areaLabelsMicro",
      label: "Area Labels Micro",
      style: AREA_LABEL_MICRO_STYLE,
      controls: {
        maxLabels: 6,
        scale: 1.2,
        offset: 1,
        opacity: 0.9,
        sizeMin: 1.1,
        sizeMax: 3.2,
        minZoom: 0.35,
        maxZoom: 40,
        textTrim: 28,
      },
    });
    this.topologyVolumeLayer.setLighting(this.volumeLighting);
    this.topologyVolumeLayer.setTuning(this.volumeTuning);
    this.topologyVolumeDissolveLayer.setLighting(this.volumeLighting);
    this.topologyVolumeDissolveLayer.setTuning(this.volumeTuning);
    this.topologyVolumeCutLayer.setLighting(this.volumeLighting);
    this.topologyVolumeCutLayer.setTuning(this.volumeTuning);
    this.pointLabelLayer = new PointLabelLayer(this.scene);
    this.applyAllLayerControlState();
    this.nebulaLayer.resize(width, height);

    this.postProcessing = new PostProcessing(
      this.renderer,
      this.scene,
      this.cameraController.camera,
    );
    this.resume();
  }
  pause(): void {
    if (this.animationId == null) return;
    cancelAnimationFrame(this.animationId);
    this.animationId = null;
  }
  resume(): void {
    if (!this.renderer || this.animationId != null) return;
    this.animationId = requestAnimationFrame(this.loop);
  }
  setPositions(positions: OctreeCellPosition[]): void {
    if (!this.nebulaLayer) return;
    const extent = this.computeExtent(positions);
    this.currentExtent = extent;
    this.detailLayer?.setScale(extent);
    this.chainLayer?.setScale(extent);
    this.pointLabelLayer?.setScale(extent);
    this.topologyVolumeLayer?.setScale(extent);
    this.topologyVolumeDissolveLayer?.setScale(extent);
    this.topologyVolumeCutLayer?.setScale(extent);
    this.chainCutawayMaskLayer?.setScale(extent);
    this.chainSubstitutionLayer?.setScale(extent);
    this.octreeSectionPointsLayer?.setScale(extent);
    this.octreeSectionEdgesLayer?.setScale(extent);
    this.stellarNodesLayer?.setScale(extent);
    this.stellarLinksLayer?.setScale(extent);
    this.chainTextPinsLayer?.setScale(extent);
    this.chainTextWhispersLayer?.setScale(extent);
    this.chainTextFullLayer?.setScale(extent);
    this.areaLabelsMacroLayer?.setScale(extent);
    this.areaLabelsMicroLayer?.setScale(extent);
    this.nebulaLayer.buildFromPositions(positions);
    this.storedPositions = positions.map((p) => ({
      id: p.id,
      x: p.x, y: p.y, z: p.z,
    }));
  }
  setStellarPositions(positions: OctreeCellPosition[]): void {
    this.stellarNodesLayer?.setPoints(positions);
    this.stellarLinksLayer?.setPoints(positions);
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
    this.topologyVolumeDissolveLayer?.buildFromPositions(positions);
    this.topologyVolumeCutLayer?.buildFromPositions(positions);
  }
  setTopologyVolumeData(topologyHeat: GraphTopologyHeatData | null): void {
    this.topologyVolumeLayer?.buildFromHeat(topologyHeat);
    this.topologyVolumeDissolveLayer?.buildFromHeat(topologyHeat);
    this.topologyVolumeCutLayer?.buildFromHeat(topologyHeat);
  }
  setStellarTopologyData(topology: GraphTopologyData | null): void {
    this.stellarLinksLayer?.setTopologyData(topology);
  }
  setChainSubstitutionOverlay(overlay: ChainSubstitutionOverlay | null): void {
    this.chainSubstitutionLayer?.setOverlayData(overlay);
  }
  setOctreeSectionPoints(positions: OctreeCellPosition[]): void {
    this.octreeSectionPointsLayer?.setPoints(positions);
  }
  setOctreeSectionEdges(segments: OctreeSectionEdgeSegment[]): void {
    this.octreeSectionEdgesLayer?.setSegments(segments);
  }
  getSectionPointSamplingSettings(): {
    startZoom: number;
    radiusMul: number;
    radiusMin: number;
    radiusMax: number;
    frontBias: number;
  } {
    return this.octreeSectionPointsLayer?.getSamplingSettings() ?? {
      startZoom: 1.08,
      radiusMul: 0.58,
      radiusMin: 14,
      radiusMax: 360,
      frontBias: -0.35,
    };
  }
  getSectionEdgeSamplingSettings(): {
    startZoom: number;
    radiusMul: number;
    radiusMin: number;
    radiusMax: number;
    frontBias: number;
  } {
    return this.octreeSectionEdgesLayer?.getSamplingSettings() ?? {
      startZoom: 1.06,
      radiusMul: 0.58,
      radiusMin: 14,
      radiusMax: 360,
      frontBias: -0.35,
    };
  }
  getChainPathForSampling(): Array<{ x: number; y: number; z: number }> {
    return this.chainFocusPositions.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  }
  getChainNodesForSampling(): OctreeCellPosition[] {
    return this.chainFocusPositions.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      isBoundary: true,
    }));
  }
  getVolumeCutSelectionSettings(): VolumeCutSelectionSettings {
    return this.topologyVolumeCutLayer?.getSelectionSettings() ?? {
      enabled: false,
      radius: 0,
      wallThickness: 0,
      wedgeCos: -1,
      taper: 1,
      frontBias: -1,
    };
  }
  setVolumeLighting(next: Partial<GraphVolumeLighting>): void {
    this.volumeLighting = { ...this.volumeLighting, ...next };
    this.topologyVolumeLayer?.setLighting(this.volumeLighting);
    this.topologyVolumeDissolveLayer?.setLighting(this.volumeLighting);
    this.topologyVolumeCutLayer?.setLighting(this.volumeLighting);
  }
  getVolumeLighting(): GraphVolumeLighting {
    return { ...this.volumeLighting };
  }
  setVolumeTuning(next: Partial<GraphVolumeTuning>): void {
    this.volumeTuning = { ...this.volumeTuning, ...next };
    this.topologyVolumeLayer?.setTuning(this.volumeTuning);
    this.topologyVolumeDissolveLayer?.setTuning(this.volumeTuning);
    this.topologyVolumeCutLayer?.setTuning(this.volumeTuning);
  }
  getVolumeTuning(): GraphVolumeTuning {
    return { ...this.volumeTuning };
  }
  getLayerControlPanels(): LayerControlPanel[] {
    const panels: LayerControlPanel[] = [
      {
        id: "nebula",
        label: "Nebula",
        controls: [
          { id: "opacity", label: "opacity", kind: "slider", min: 0, max: 2, step: 0.01 },
          { id: "pointSize", label: "points", kind: "slider", min: 0.4, max: 2.5, step: 0.01 },
          { id: "densityAlpha", label: "density", kind: "slider", min: 0.05, max: 2, step: 0.01 },
          { id: "nearStart", label: "nearS", kind: "slider", min: 0.01, max: 0.6, step: 0.01 },
          { id: "nearEnd", label: "nearE", kind: "slider", min: 0.02, max: 1.2, step: 0.01 },
          { id: "densityMin", label: "dMin", kind: "slider", min: 0, max: 0.2, step: 0.001 },
          { id: "densityMax", label: "dMax", kind: "slider", min: 0.005, max: 0.9, step: 0.001 },
          { id: "densityGamma", label: "gamma", kind: "slider", min: 0.3, max: 3, step: 0.01 },
          { id: "staticMix", label: "static", kind: "slider", min: 0, max: 0.95, step: 0.01 },
          { id: "tintStrength", label: "tint", kind: "slider", min: 0, max: 2, step: 0.01 },
          { id: "scanline", label: "scan", kind: "slider", min: 0, max: 0.5, step: 0.01 },
          { id: "contourOpacity", label: "cOp", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "contourEdgeMin", label: "cEmin", kind: "slider", min: 0.001, max: 0.1, step: 0.001 },
          { id: "contourEdgeMax", label: "cEmax", kind: "slider", min: 0.002, max: 0.2, step: 0.001 },
          { id: "contourMin", label: "cMin", kind: "slider", min: 0.001, max: 0.2, step: 0.001 },
          { id: "contourMax", label: "cMax", kind: "slider", min: 0.002, max: 0.4, step: 0.001 },
        ],
        values: {
          opacity: this.nebulaControls.opacity,
          pointSize: this.nebulaControls.pointSize,
          densityAlpha: this.nebulaControls.densityAlpha,
          nearStart: this.nebulaControls.nearStart,
          nearEnd: this.nebulaControls.nearEnd,
          densityMin: this.nebulaControls.densityMin,
          densityMax: this.nebulaControls.densityMax,
          densityGamma: this.nebulaControls.densityGamma,
          staticMix: this.nebulaControls.staticMix,
          tintStrength: this.nebulaControls.tintStrength,
          scanline: this.nebulaControls.scanline,
          contourOpacity: this.nebulaControls.contourOpacity,
          contourEdgeMin: this.nebulaControls.contourEdgeMin,
          contourEdgeMax: this.nebulaControls.contourEdgeMax,
          contourMin: this.nebulaControls.contourMin,
          contourMax: this.nebulaControls.contourMax,
        },
      },
      {
        id: "chain",
        label: "Chain",
        controls: [
          { id: "glowSize", label: "glow", kind: "slider", min: 0.5, max: 10, step: 0.01 },
          { id: "edgeOpacity", label: "line", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "nodeAlpha", label: "alpha", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "pointScale", label: "scale", kind: "slider", min: 0.2, max: 4, step: 0.01 },
        ],
        values: {
          glowSize: this.chainControls.glowSize,
          edgeOpacity: this.chainControls.edgeOpacity,
          nodeAlpha: this.chainControls.nodeAlpha,
          pointScale: this.chainControls.pointScale,
        },
      },
      {
        id: "detail",
        label: "Detail",
        controls: [
          { id: "opacity", label: "opacity", kind: "slider", min: 0, max: 3, step: 0.01 },
          { id: "radius", label: "radius", kind: "slider", min: 0.08, max: 1.5, step: 0.01 },
          { id: "ageSpeed", label: "age", kind: "slider", min: 0.2, max: 6, step: 0.01 },
          { id: "pointScale", label: "scale", kind: "slider", min: 0.3, max: 3.5, step: 0.01 },
          { id: "fog", label: "fog", kind: "slider", min: 0.2, max: 4, step: 0.01 },
          { id: "maxPoints", label: "max", kind: "slider", min: 200, max: 20000, step: 100 },
        ],
        values: {
          opacity: this.detailControls.opacity,
          radius: this.detailControls.radius,
          ageSpeed: this.detailControls.ageSpeed,
          pointScale: this.detailControls.pointScale,
          fog: this.detailControls.fog,
          maxPoints: this.detailControls.maxPoints,
        },
      },
      {
        id: "labels",
        label: "Labels",
        controls: [
          { id: "nodeScale", label: "node", kind: "slider", min: 0.4, max: 3, step: 0.01 },
          { id: "clusterScale", label: "cluster", kind: "slider", min: 0.4, max: 3, step: 0.01 },
          { id: "maxLabels", label: "max", kind: "slider", min: 1, max: 40, step: 1 },
          { id: "nodeOffset", label: "nOff", kind: "slider", min: 0.2, max: 3, step: 0.01 },
          { id: "clusterOffset", label: "cOff", kind: "slider", min: 0.2, max: 3, step: 0.01 },
          { id: "opacity", label: "alpha", kind: "slider", min: 0.2, max: 1, step: 0.01 },
        ],
        values: {
          nodeScale: this.labelControls.nodeScale,
          clusterScale: this.labelControls.clusterScale,
          maxLabels: this.labelControls.maxLabels,
          nodeOffset: this.labelControls.nodeOffset,
          clusterOffset: this.labelControls.clusterOffset,
          opacity: this.labelControls.opacity,
        },
      },
      {
        id: "nodeTelemetry",
        label: "Node Telemetry",
        controls: [
          { id: "scale", label: "scale", kind: "slider", min: 0.4, max: 3, step: 0.01 },
          { id: "maxNodes", label: "max", kind: "slider", min: 1, max: 24, step: 1 },
          { id: "opacity", label: "alpha", kind: "slider", min: 0.2, max: 1, step: 0.01 },
        ],
        values: {
          scale: this.nodeTelemetryControls.scale,
          maxNodes: this.nodeTelemetryControls.maxNodes,
          opacity: this.nodeTelemetryControls.opacity,
        },
      },
      {
        id: "contour",
        label: "Contour",
        controls: [
          { id: "shellOpacity", label: "shell", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "wireOpacity", label: "wire", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "fillVisible", label: "fill", kind: "toggle" },
          { id: "wireVisible", label: "wireOn", kind: "toggle" },
          { id: "shellBrightness", label: "sLit", kind: "slider", min: 0, max: 2.5, step: 0.01 },
          { id: "wireBrightness", label: "wLit", kind: "slider", min: 0, max: 2.5, step: 0.01 },
          { id: "resolution", label: "res", kind: "slider", min: 20, max: 64, step: 1 },
          { id: "isolation", label: "iso", kind: "slider", min: 40, max: 120, step: 1 },
          { id: "blur", label: "blur", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "padding", label: "pad", kind: "slider", min: 0, max: 0.6, step: 0.01 },
          { id: "connectorMinWeight", label: "conn", kind: "slider", min: 0.02, max: 0.9, step: 0.01 },
          { id: "seedBudget", label: "seeds", kind: "slider", min: 120, max: 2800, step: 10 },
          { id: "fallbackSeedBudget", label: "fSeed", kind: "slider", min: 60, max: 1600, step: 10 },
          { id: "radiusMul", label: "rad", kind: "slider", min: 0.3, max: 3, step: 0.01 },
          { id: "strengthMul", label: "str", kind: "slider", min: 0.3, max: 3, step: 0.01 },
        ],
        values: {
          shellOpacity: this.contourControls.shellOpacity,
          wireOpacity: this.contourControls.wireOpacity,
          fillVisible: this.contourControls.fillVisible,
          wireVisible: this.contourControls.wireVisible,
          shellBrightness: this.contourControls.shellBrightness,
          wireBrightness: this.contourControls.wireBrightness,
          resolution: this.contourControls.resolution,
          isolation: this.contourControls.isolation,
          blur: this.contourControls.blur,
          padding: this.contourControls.padding,
          connectorMinWeight: this.contourControls.connectorMinWeight,
          seedBudget: this.contourControls.seedBudget,
          fallbackSeedBudget: this.contourControls.fallbackSeedBudget,
          radiusMul: this.contourControls.radiusMul,
          strengthMul: this.contourControls.strengthMul,
        },
      },
      {
        id: "topologyTexture",
        label: "Topology Texture",
        controls: [
          { id: "opacity", label: "opacity", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "noiseScale", label: "noise", kind: "slider", min: 0.003, max: 0.08, step: 0.001 },
          { id: "microScale", label: "micro", kind: "slider", min: 1, max: 14, step: 0.1 },
          { id: "flowX", label: "flowX", kind: "slider", min: -0.05, max: 0.05, step: 0.001 },
          { id: "flowY", label: "flowY", kind: "slider", min: -0.05, max: 0.05, step: 0.001 },
          { id: "flowZ", label: "flowZ", kind: "slider", min: -0.05, max: 0.05, step: 0.001 },
          { id: "flowSpeed", label: "fSpd", kind: "slider", min: 0, max: 1.2, step: 0.01 },
          { id: "coverageMin", label: "covMin", kind: "slider", min: 0, max: 0.95, step: 0.001 },
          { id: "coverageMax", label: "covMax", kind: "slider", min: 0.01, max: 1, step: 0.001 },
          { id: "rimStrength", label: "rim", kind: "slider", min: 0, max: 1, step: 0.01 },
          { id: "cavityStrength", label: "cavity", kind: "slider", min: 0, max: 1.5, step: 0.01 },
          { id: "ridgeStrength", label: "ridge", kind: "slider", min: 0, max: 1.5, step: 0.01 },
        ],
        values: {
          opacity: this.topologyTextureControls.opacity,
          noiseScale: this.topologyTextureControls.noiseScale,
          microScale: this.topologyTextureControls.microScale,
          flowX: this.topologyTextureControls.flowX,
          flowY: this.topologyTextureControls.flowY,
          flowZ: this.topologyTextureControls.flowZ,
          flowSpeed: this.topologyTextureControls.flowSpeed,
          coverageMin: this.topologyTextureControls.coverageMin,
          coverageMax: this.topologyTextureControls.coverageMax,
          rimStrength: this.topologyTextureControls.rimStrength,
          cavityStrength: this.topologyTextureControls.cavityStrength,
          ridgeStrength: this.topologyTextureControls.ridgeStrength,
        },
      },
    ];
    if (this.topologyVolumeLayer) {
      const panel = this.topologyVolumeLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.topologyVolumeDissolveLayer) {
      const panel = this.topologyVolumeDissolveLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.topologyVolumeCutLayer) {
      const panel = this.topologyVolumeCutLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.chainCutawayMaskLayer) {
      const panel = this.chainCutawayMaskLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.chainSubstitutionLayer) {
      const panel = this.chainSubstitutionLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.chainTextPinsLayer) {
      const panel = this.chainTextPinsLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.chainTextWhispersLayer) {
      const panel = this.chainTextWhispersLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.chainTextFullLayer) {
      const panel = this.chainTextFullLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.areaLabelsMacroLayer) {
      const panel = this.areaLabelsMacroLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.areaLabelsMicroLayer) {
      const panel = this.areaLabelsMicroLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.octreeSectionPointsLayer) {
      const panel = this.octreeSectionPointsLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.octreeSectionEdgesLayer) {
      const panel = this.octreeSectionEdgesLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.stellarNodesLayer) {
      const panel = this.stellarNodesLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    if (this.stellarLinksLayer) {
      const panel = this.stellarLinksLayer.getControlPanel();
      if (panel) panels.push(panel);
    }
    return panels;
  }
  setLayerControlValue(
    panelId: string,
    controlId: string,
    value: LayerControlValue,
  ): void {
    switch (panelId) {
      case "nebula":
        this.applyNebulaControl(controlId, value);
        return;
      case "chain":
        this.applyChainControl(controlId, value);
        return;
      case "detail":
        this.applyDetailControl(controlId, value);
        return;
      case "labels":
        this.applyLabelControl(controlId, value);
        return;
      case "nodeTelemetry":
        this.applyNodeTelemetryControl(controlId, value);
        return;
      case "contour":
        this.applyContourControl(controlId, value);
        return;
      case "topologyTexture":
        this.applyTopologyTextureControl(controlId, value);
        return;
      case "topologyVolume":
        this.topologyVolumeLayer?.setControlValue(controlId, value);
        this.volumeLighting = this.topologyVolumeLayer?.getLighting() ?? this.volumeLighting;
        this.volumeTuning = this.topologyVolumeLayer?.getTuning() ?? this.volumeTuning;
        return;
      case "topologyVolumeDissolve":
        this.topologyVolumeDissolveLayer?.setControlValue(controlId, value);
        this.volumeLighting = this.topologyVolumeDissolveLayer?.getLighting() ?? this.volumeLighting;
        this.volumeTuning = this.topologyVolumeDissolveLayer?.getTuning() ?? this.volumeTuning;
        return;
      case "topologyVolumeCut":
        this.topologyVolumeCutLayer?.setControlValue(controlId, value);
        this.volumeLighting = this.topologyVolumeCutLayer?.getLighting() ?? this.volumeLighting;
        this.volumeTuning = this.topologyVolumeCutLayer?.getTuning() ?? this.volumeTuning;
        return;
      case "chainCutaway":
        this.chainCutawayMaskLayer?.setControlValue(controlId, value);
        return;
      case "chainSubstitutions":
        this.chainSubstitutionLayer?.setControlValue(controlId, value);
        return;
      case "chainTextPins":
        this.chainTextPinsLayer?.setControlValue(controlId, value);
        return;
      case "chainTextWhispers":
        this.chainTextWhispersLayer?.setControlValue(controlId, value);
        return;
      case "chainTextFull":
        this.chainTextFullLayer?.setControlValue(controlId, value);
        return;
      case "areaLabelsMacro":
        this.areaLabelsMacroLayer?.setControlValue(controlId, value);
        return;
      case "areaLabelsMicro":
        this.areaLabelsMicroLayer?.setControlValue(controlId, value);
        return;
      case "octreeSectionPoints":
        this.octreeSectionPointsLayer?.setControlValue(controlId, value);
        return;
      case "octreeSectionEdges":
        this.octreeSectionEdgesLayer?.setControlValue(controlId, value);
        return;
      case "stellarNodes":
        this.stellarNodesLayer?.setControlValue(controlId, value);
        return;
      case "stellarLinks":
        this.stellarLinksLayer?.setControlValue(controlId, value);
        return;
      default:
        return;
    }
  }
  resetLayerControlPanel(panelId: string): void {
    switch (panelId) {
      case "nebula":
        this.nebulaControls = { ...DEFAULT_NEBULA_CONTROLS };
        this.applyNebulaControlState();
        return;
      case "chain":
        this.chainControls = { ...DEFAULT_CHAIN_CONTROLS };
        this.applyChainControlState();
        return;
      case "detail":
        this.detailControls = { ...DEFAULT_DETAIL_CONTROLS };
        this.applyDetailControlState();
        return;
      case "labels":
        this.labelControls = { ...DEFAULT_LABEL_CONTROLS };
        this.applyLabelControlState();
        return;
      case "nodeTelemetry":
        this.nodeTelemetryControls = { ...DEFAULT_NODE_TELEMETRY_CONTROLS };
        this.applyNodeTelemetryControlState();
        return;
      case "contour":
        this.contourControls = { ...DEFAULT_CONTOUR_CONTROLS };
        this.applyContourControlState();
        return;
      case "topologyTexture":
        this.topologyTextureControls = { ...DEFAULT_TOPOLOGY_TEXTURE_CONTROLS };
        this.applyTopologyTextureControlState();
        return;
      case "topologyVolume":
        this.topologyVolumeLayer?.resetControls();
        this.volumeLighting = this.topologyVolumeLayer?.getLighting() ?? this.volumeLighting;
        this.volumeTuning = this.topologyVolumeLayer?.getTuning() ?? this.volumeTuning;
        return;
      case "topologyVolumeDissolve":
        this.topologyVolumeDissolveLayer?.resetControls();
        this.volumeLighting = this.topologyVolumeDissolveLayer?.getLighting() ?? this.volumeLighting;
        this.volumeTuning = this.topologyVolumeDissolveLayer?.getTuning() ?? this.volumeTuning;
        return;
      case "topologyVolumeCut":
        this.topologyVolumeCutLayer?.resetControls();
        this.volumeLighting = this.topologyVolumeCutLayer?.getLighting() ?? this.volumeLighting;
        this.volumeTuning = this.topologyVolumeCutLayer?.getTuning() ?? this.volumeTuning;
        return;
      case "chainCutaway":
        this.chainCutawayMaskLayer?.resetControls();
        return;
      case "chainSubstitutions":
        this.chainSubstitutionLayer?.resetControls();
        return;
      case "chainTextPins":
        this.chainTextPinsLayer?.resetControls();
        return;
      case "chainTextWhispers":
        this.chainTextWhispersLayer?.resetControls();
        return;
      case "chainTextFull":
        this.chainTextFullLayer?.resetControls();
        return;
      case "areaLabelsMacro":
        this.areaLabelsMacroLayer?.resetControls();
        return;
      case "areaLabelsMicro":
        this.areaLabelsMicroLayer?.resetControls();
        return;
      case "octreeSectionPoints":
        this.octreeSectionPointsLayer?.resetControls();
        return;
      case "octreeSectionEdges":
        this.octreeSectionEdgesLayer?.resetControls();
        return;
      case "stellarNodes":
        this.stellarNodesLayer?.resetControls();
        return;
      case "stellarLinks":
        this.stellarLinksLayer?.resetControls();
        return;
      default:
        return;
    }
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
    this.topologyVolumeDissolveLayer?.setVisible(this.layerVisibility.topologyVolumeDissolve);
    this.topologyVolumeCutLayer?.setVisible(this.layerVisibility.topologyVolumeCut);
    this.chainCutawayMaskLayer?.setVisible(this.layerVisibility.chainCutaway);
    this.chainSubstitutionLayer?.setVisible(this.layerVisibility.chainSubstitutions);
    this.chainTextPinsLayer?.setVisible(this.layerVisibility.chainTextPins);
    this.chainTextWhispersLayer?.setVisible(this.layerVisibility.chainTextWhispers);
    this.chainTextFullLayer?.setVisible(this.layerVisibility.chainTextFull);
    this.areaLabelsMacroLayer?.setVisible(this.layerVisibility.areaLabelsMacro);
    this.areaLabelsMicroLayer?.setVisible(this.layerVisibility.areaLabelsMicro);
    this.octreeSectionPointsLayer?.setVisible(this.layerVisibility.octreeSectionPoints);
    this.octreeSectionEdgesLayer?.setVisible(this.layerVisibility.octreeSectionEdges);
    this.stellarNodesLayer?.setVisible(this.layerVisibility.stellarNodes);
    this.stellarLinksLayer?.setVisible(this.layerVisibility.stellarLinks);
  }
  setFocusWindow(window: GraphFocusWindow | null): void {
    this.focusWindow = this.normalizeFocusWindow(window);
    this.cameraController?.setFocusWindow(this.focusWindow);
  }
  refitChainFocus(durationMs = 420): void {
    if (!this.cameraController || this.chainFocusPositions.length === 0) return;

    const positions = this.chainFocusPositions.map((point) => ({
      x: point.x,
      y: point.y,
      z: point.z,
    }));
    const center = this.computeCenter(positions);
    const chainRadius = this.computeChainBoundingRadius(positions, center);
    const direction = this.computePreferredChainFocusDirection(positions, center);
    const distance = this.computePreferredChainFocusDistance(
      positions,
      center,
      direction,
      this.focusWindow,
    );

    this.cameraController.animateFocusTo(center, {
      distance,
      durationMs,
      ...(direction ? { direction } : {}),
    });
    this.cameraController.setChainFrame(center, chainRadius, distance);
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
    const chainSignature = nodeIds && nodeIds.length > 0
      ? nodeIds.join("|")
      : `${positions.length}:${positions[0].x.toFixed(3)}:${positions[0].y.toFixed(3)}:${positions[0].z.toFixed(3)}`;
    const shouldAnimateCenter = this.lastChainSignature !== chainSignature;
    this.lastChainSignature = chainSignature;
    const center = this.computeCenter(positions);
    const chainRadius = this.computeChainBoundingRadius(positions, center);

    if (shouldAnimateCenter && this.cameraController) {
      const direction = this.computePreferredChainFocusDirection(positions, center);
      const distance = this.computePreferredChainFocusDistance(
        positions,
        center,
        direction,
        this.focusWindow,
      );
      this.cameraController.animateFocusTo(center, {
        distance,
        ...(direction ? { direction } : {}),
      });
      this.cameraController.setChainFrame(center, chainRadius, distance);
    }
    this.chainCutawayMaskLayer?.setChainPath(positions);
    this.topologyVolumeDissolveLayer?.setChainPath(positions);
    this.topologyVolumeCutLayer?.setChainPath(positions);
    this.chainTelemetryLayer?.setChainNodes(this.chainFocusPositions);
    this.stellarNodesLayer?.setChainPath(positions);
    this.stellarLinksLayer?.setChainPath(positions);
    this.updatePointerHoveredChainNodeId();
    this.applyHoveredChainNode();
  }
  setChainTextEntries(
    chainEntries: TextBillboardEntry[],
    adjacentEntries: TextBillboardEntry[],
  ): void {
    const chain = chainEntries.map((entry) => ({
      ...entry,
      weight: (entry.weight ?? 0) + 2.4,
    }));
    const adjacent = adjacentEntries.map((entry) => ({
      ...entry,
      weight: (entry.weight ?? 0) + 0.9,
    }));
    this.chainTextPinsLayer?.setEntries([...chain, ...adjacent]);
    this.chainTextWhispersLayer?.setEntries(adjacent);
  }
  setChainFullTextEntries(entries: TextBillboardEntry[]): void {
    this.chainTextFullLayer?.setEntries(entries);
  }
  setAreaLabelEntries(
    macroEntries: TextBillboardEntry[],
    microEntries: TextBillboardEntry[],
  ): void {
    this.areaLabelsMacroLayer?.setEntries(macroEntries);
    this.areaLabelsMicroLayer?.setEntries(microEntries);
  }
  setFocusLabels(labels: PointLabel[]): void {
    this.pointLabelLayer?.setLabels(
      labels.map((label) => ({ ...label, kind: label.kind ?? "node" })),
    );
  }
  setFocusScope(chainNodeIds: string[] | null): void {
    this.focusChainNodeIds = new Set(chainNodeIds ?? []);
  }

  setHoveredChainNodeId(nodeId: string | null): void {
    this.externalHoveredChainNodeId = nodeId;
    this.applyHoveredChainNode();
  }

  setHoveredChainNodeChangeHandler(
    handler: ((nodeId: string | null) => void) | null,
  ): void {
    this.onHoveredChainNodeChange = handler;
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
    this.pause();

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
    this.topologyVolumeDissolveLayer?.dispose();
    this.topologyVolumeDissolveLayer = null;
    this.topologyVolumeCutLayer?.dispose();
    this.topologyVolumeCutLayer = null;
    this.chainCutawayMaskLayer?.dispose();
    this.chainCutawayMaskLayer = null;
    this.chainSubstitutionLayer?.dispose();
    this.chainSubstitutionLayer = null;
    this.octreeSectionPointsLayer?.dispose();
    this.octreeSectionPointsLayer = null;
    this.octreeSectionEdgesLayer?.dispose();
    this.octreeSectionEdgesLayer = null;
    this.stellarNodesLayer?.dispose();
    this.stellarNodesLayer = null;
    this.stellarLinksLayer?.dispose();
    this.stellarLinksLayer = null;
    this.chainTextPinsLayer?.dispose();
    this.chainTextPinsLayer = null;
    this.chainTextWhispersLayer?.dispose();
    this.chainTextWhispersLayer = null;
    this.chainTextFullLayer?.dispose();
    this.chainTextFullLayer = null;
    this.areaLabelsMacroLayer?.dispose();
    this.areaLabelsMacroLayer = null;
    this.areaLabelsMicroLayer?.dispose();
    this.areaLabelsMicroLayer = null;
    this.pointLabelLayer?.dispose();
    this.pointLabelLayer = null;
    this.postProcessing?.dispose();
    this.postProcessing = null;
    this.cameraController?.dispose();
    this.cameraController = null;

    if (this.renderer) {
      this.renderer.domElement.removeEventListener("pointermove", this.handlePointerMove);
      this.renderer.domElement.removeEventListener("pointerleave", this.handlePointerLeave);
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
    this.externalHoveredChainNodeId = null;
    this.pointerHoveredChainNodeId = null;
    this.onHoveredChainNodeChange = null;
    this.pointerOverCanvas = false;
  }

  private applyAllLayerControlState(): void {
    this.applyNebulaControlState();
    this.applyChainControlState();
    this.applyDetailControlState();
    this.applyLabelControlState();
    this.applyNodeTelemetryControlState();
    this.applyContourControlState();
    this.applyTopologyTextureControlState();
  }

  private applyNebulaControl(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "opacity":
        this.nebulaControls = {
          ...this.nebulaControls,
          opacity: this.toNumber(value, this.nebulaControls.opacity),
        };
        break;
      case "pointSize":
        this.nebulaControls = {
          ...this.nebulaControls,
          pointSize: this.toNumber(value, this.nebulaControls.pointSize),
        };
        break;
      case "densityAlpha":
        this.nebulaControls = {
          ...this.nebulaControls,
          densityAlpha: this.toNumber(value, this.nebulaControls.densityAlpha),
        };
        break;
      case "nearStart":
        this.nebulaControls = {
          ...this.nebulaControls,
          nearStart: this.toNumber(value, this.nebulaControls.nearStart),
        };
        break;
      case "nearEnd":
        this.nebulaControls = {
          ...this.nebulaControls,
          nearEnd: this.toNumber(value, this.nebulaControls.nearEnd),
        };
        break;
      case "densityMin":
        this.nebulaControls = {
          ...this.nebulaControls,
          densityMin: this.toNumber(value, this.nebulaControls.densityMin),
        };
        break;
      case "densityMax":
        this.nebulaControls = {
          ...this.nebulaControls,
          densityMax: this.toNumber(value, this.nebulaControls.densityMax),
        };
        break;
      case "densityGamma":
        this.nebulaControls = {
          ...this.nebulaControls,
          densityGamma: this.toNumber(value, this.nebulaControls.densityGamma),
        };
        break;
      case "staticMix":
        this.nebulaControls = {
          ...this.nebulaControls,
          staticMix: this.toNumber(value, this.nebulaControls.staticMix),
        };
        break;
      case "tintStrength":
        this.nebulaControls = {
          ...this.nebulaControls,
          tintStrength: this.toNumber(value, this.nebulaControls.tintStrength),
        };
        break;
      case "scanline":
        this.nebulaControls = {
          ...this.nebulaControls,
          scanline: this.toNumber(value, this.nebulaControls.scanline),
        };
        break;
      case "contourOpacity":
        this.nebulaControls = {
          ...this.nebulaControls,
          contourOpacity: this.toNumber(value, this.nebulaControls.contourOpacity),
        };
        break;
      case "contourEdgeMin":
        this.nebulaControls = {
          ...this.nebulaControls,
          contourEdgeMin: this.toNumber(value, this.nebulaControls.contourEdgeMin),
        };
        break;
      case "contourEdgeMax":
        this.nebulaControls = {
          ...this.nebulaControls,
          contourEdgeMax: this.toNumber(value, this.nebulaControls.contourEdgeMax),
        };
        break;
      case "contourMin":
        this.nebulaControls = {
          ...this.nebulaControls,
          contourMin: this.toNumber(value, this.nebulaControls.contourMin),
        };
        break;
      case "contourMax":
        this.nebulaControls = {
          ...this.nebulaControls,
          contourMax: this.toNumber(value, this.nebulaControls.contourMax),
        };
        break;
      default:
        return;
    }
    this.applyNebulaControlState();
  }

  private applyNebulaControlState(): void {
    this.nebulaLayer?.setOpacityMultiplier(this.nebulaControls.opacity);
    this.nebulaLayer?.setPointSizeMultiplier(this.nebulaControls.pointSize);
    this.nebulaLayer?.setDensityAlpha(this.nebulaControls.densityAlpha);
    this.nebulaLayer?.setNearFadeFactors(
      this.nebulaControls.nearStart,
      this.nebulaControls.nearEnd,
    );
    this.nebulaLayer?.setDensityCurve(
      this.nebulaControls.densityMin,
      this.nebulaControls.densityMax,
      this.nebulaControls.densityGamma,
    );
    this.nebulaLayer?.setStaticMix(this.nebulaControls.staticMix);
    this.nebulaLayer?.setTintStrength(this.nebulaControls.tintStrength);
    this.nebulaLayer?.setScanlineStrength(this.nebulaControls.scanline);
    this.nebulaLayer?.setContourOpacity(this.nebulaControls.contourOpacity);
    this.nebulaLayer?.setContourThresholds(
      this.nebulaControls.contourEdgeMin,
      this.nebulaControls.contourEdgeMax,
      this.nebulaControls.contourMin,
      this.nebulaControls.contourMax,
    );
  }

  private applyChainControl(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "glowSize":
        this.chainControls = {
          ...this.chainControls,
          glowSize: this.toNumber(value, this.chainControls.glowSize),
        };
        break;
      case "edgeOpacity":
        this.chainControls = {
          ...this.chainControls,
          edgeOpacity: this.toNumber(value, this.chainControls.edgeOpacity),
        };
        break;
      case "nodeAlpha":
        this.chainControls = {
          ...this.chainControls,
          nodeAlpha: this.toNumber(value, this.chainControls.nodeAlpha),
        };
        break;
      case "pointScale":
        this.chainControls = {
          ...this.chainControls,
          pointScale: this.toNumber(value, this.chainControls.pointScale),
        };
        break;
      default:
        return;
    }
    this.applyChainControlState();
  }

  private applyChainControlState(): void {
    this.chainLayer?.setGlowSize(this.chainControls.glowSize);
    this.chainLayer?.setEdgeOpacity(this.chainControls.edgeOpacity);
    this.chainLayer?.setNodeAlpha(this.chainControls.nodeAlpha);
    this.chainLayer?.setPointScaleMultiplier(this.chainControls.pointScale);
  }

  private applyDetailControl(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "opacity":
        this.detailControls = {
          ...this.detailControls,
          opacity: this.toNumber(value, this.detailControls.opacity),
        };
        break;
      case "radius":
        this.detailControls = {
          ...this.detailControls,
          radius: this.toNumber(value, this.detailControls.radius),
        };
        break;
      case "ageSpeed":
        this.detailControls = {
          ...this.detailControls,
          ageSpeed: this.toNumber(value, this.detailControls.ageSpeed),
        };
        break;
      case "pointScale":
        this.detailControls = {
          ...this.detailControls,
          pointScale: this.toNumber(value, this.detailControls.pointScale),
        };
        break;
      case "fog":
        this.detailControls = {
          ...this.detailControls,
          fog: this.toNumber(value, this.detailControls.fog),
        };
        break;
      case "maxPoints":
        this.detailControls = {
          ...this.detailControls,
          maxPoints: this.toNumber(value, this.detailControls.maxPoints),
        };
        break;
      default:
        return;
    }
    this.applyDetailControlState();
  }

  private applyDetailControlState(): void {
    this.detailLayer?.setOpacityMultiplier(this.detailControls.opacity);
    this.detailLayer?.setRadiusFactor(this.detailControls.radius);
    this.detailLayer?.setAgeSpeed(this.detailControls.ageSpeed);
    this.detailLayer?.setPointScaleMultiplier(this.detailControls.pointScale);
    this.detailLayer?.setFogMultiplier(this.detailControls.fog);
    this.detailLayer?.setMaxActivePoints(this.detailControls.maxPoints);
  }

  private applyLabelControl(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "nodeScale":
        this.labelControls = {
          ...this.labelControls,
          nodeScale: this.toNumber(value, this.labelControls.nodeScale),
        };
        break;
      case "clusterScale":
        this.labelControls = {
          ...this.labelControls,
          clusterScale: this.toNumber(value, this.labelControls.clusterScale),
        };
        break;
      case "maxLabels":
        this.labelControls = {
          ...this.labelControls,
          maxLabels: this.toNumber(value, this.labelControls.maxLabels),
        };
        break;
      case "nodeOffset":
        this.labelControls = {
          ...this.labelControls,
          nodeOffset: this.toNumber(value, this.labelControls.nodeOffset),
        };
        break;
      case "clusterOffset":
        this.labelControls = {
          ...this.labelControls,
          clusterOffset: this.toNumber(value, this.labelControls.clusterOffset),
        };
        break;
      case "opacity":
        this.labelControls = {
          ...this.labelControls,
          opacity: this.toNumber(value, this.labelControls.opacity),
        };
        break;
      default:
        return;
    }
    this.applyLabelControlState();
  }

  private applyLabelControlState(): void {
    this.pointLabelLayer?.setNodeScale(this.labelControls.nodeScale);
    this.pointLabelLayer?.setClusterScale(this.labelControls.clusterScale);
    this.pointLabelLayer?.setMaxLabels(this.labelControls.maxLabels);
    this.pointLabelLayer?.setNodeOffsetScale(this.labelControls.nodeOffset);
    this.pointLabelLayer?.setClusterOffsetScale(this.labelControls.clusterOffset);
    this.pointLabelLayer?.setLabelOpacity(this.labelControls.opacity);
  }

  private applyNodeTelemetryControl(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "scale":
        this.nodeTelemetryControls = {
          ...this.nodeTelemetryControls,
          scale: this.toNumber(value, this.nodeTelemetryControls.scale),
        };
        break;
      case "maxNodes":
        this.nodeTelemetryControls = {
          ...this.nodeTelemetryControls,
          maxNodes: this.toNumber(value, this.nodeTelemetryControls.maxNodes),
        };
        break;
      case "opacity":
        this.nodeTelemetryControls = {
          ...this.nodeTelemetryControls,
          opacity: this.toNumber(value, this.nodeTelemetryControls.opacity),
        };
        break;
      default:
        return;
    }
    this.applyNodeTelemetryControlState();
  }

  private applyNodeTelemetryControlState(): void {
    this.chainTelemetryLayer?.setTextScale(this.nodeTelemetryControls.scale);
    this.chainTelemetryLayer?.setMaxTelemetryNodes(this.nodeTelemetryControls.maxNodes);
    this.chainTelemetryLayer?.setLabelOpacity(this.nodeTelemetryControls.opacity);
  }

  private applyContourControl(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "shellOpacity":
        this.contourControls = {
          ...this.contourControls,
          shellOpacity: this.toNumber(value, this.contourControls.shellOpacity),
        };
        break;
      case "wireOpacity":
        this.contourControls = {
          ...this.contourControls,
          wireOpacity: this.toNumber(value, this.contourControls.wireOpacity),
        };
        break;
      case "fillVisible":
        this.contourControls = {
          ...this.contourControls,
          fillVisible: this.toBoolean(value, this.contourControls.fillVisible),
        };
        break;
      case "wireVisible":
        this.contourControls = {
          ...this.contourControls,
          wireVisible: this.toBoolean(value, this.contourControls.wireVisible),
        };
        break;
      case "shellBrightness":
        this.contourControls = {
          ...this.contourControls,
          shellBrightness: this.toNumber(value, this.contourControls.shellBrightness),
        };
        break;
      case "wireBrightness":
        this.contourControls = {
          ...this.contourControls,
          wireBrightness: this.toNumber(value, this.contourControls.wireBrightness),
        };
        break;
      case "resolution":
        this.contourControls = {
          ...this.contourControls,
          resolution: this.toNumber(value, this.contourControls.resolution),
        };
        break;
      case "isolation":
        this.contourControls = {
          ...this.contourControls,
          isolation: this.toNumber(value, this.contourControls.isolation),
        };
        break;
      case "blur":
        this.contourControls = {
          ...this.contourControls,
          blur: this.toNumber(value, this.contourControls.blur),
        };
        break;
      case "padding":
        this.contourControls = {
          ...this.contourControls,
          padding: this.toNumber(value, this.contourControls.padding),
        };
        break;
      case "connectorMinWeight":
        this.contourControls = {
          ...this.contourControls,
          connectorMinWeight: this.toNumber(
            value,
            this.contourControls.connectorMinWeight,
          ),
        };
        break;
      case "seedBudget":
        this.contourControls = {
          ...this.contourControls,
          seedBudget: this.toNumber(value, this.contourControls.seedBudget),
        };
        break;
      case "fallbackSeedBudget":
        this.contourControls = {
          ...this.contourControls,
          fallbackSeedBudget: this.toNumber(
            value,
            this.contourControls.fallbackSeedBudget,
          ),
        };
        break;
      case "radiusMul":
        this.contourControls = {
          ...this.contourControls,
          radiusMul: this.toNumber(value, this.contourControls.radiusMul),
        };
        break;
      case "strengthMul":
        this.contourControls = {
          ...this.contourControls,
          strengthMul: this.toNumber(value, this.contourControls.strengthMul),
        };
        break;
      default:
        return;
    }
    this.applyContourControlState();
  }

  private applyContourControlState(): void {
    this.topologyShellLayer?.setShellOpacity(this.contourControls.shellOpacity);
    this.topologyShellLayer?.setWireOpacity(this.contourControls.wireOpacity);
    this.topologyShellLayer?.setFillVisible(this.contourControls.fillVisible);
    this.topologyShellLayer?.setWireVisible(this.contourControls.wireVisible);
    this.topologyShellLayer?.setShellBrightness(this.contourControls.shellBrightness);
    this.topologyShellLayer?.setWireBrightness(this.contourControls.wireBrightness);
    this.topologyShellLayer?.setShapeTuning({
      resolution: this.contourControls.resolution,
      isolation: this.contourControls.isolation,
      blur: this.contourControls.blur,
      fitPadding: this.contourControls.padding,
      connectorMinWeight: this.contourControls.connectorMinWeight,
      seedBudget: this.contourControls.seedBudget,
      fallbackSeedBudget: this.contourControls.fallbackSeedBudget,
      radiusMul: this.contourControls.radiusMul,
      strengthMul: this.contourControls.strengthMul,
    });
  }

  private applyTopologyTextureControl(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "opacity":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          opacity: this.toNumber(value, this.topologyTextureControls.opacity),
        };
        break;
      case "noiseScale":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          noiseScale: this.toNumber(value, this.topologyTextureControls.noiseScale),
        };
        break;
      case "microScale":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          microScale: this.toNumber(value, this.topologyTextureControls.microScale),
        };
        break;
      case "flowX":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          flowX: this.toNumber(value, this.topologyTextureControls.flowX),
        };
        break;
      case "flowY":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          flowY: this.toNumber(value, this.topologyTextureControls.flowY),
        };
        break;
      case "flowZ":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          flowZ: this.toNumber(value, this.topologyTextureControls.flowZ),
        };
        break;
      case "flowSpeed":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          flowSpeed: this.toNumber(value, this.topologyTextureControls.flowSpeed),
        };
        break;
      case "coverageMin":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          coverageMin: this.toNumber(value, this.topologyTextureControls.coverageMin),
        };
        break;
      case "coverageMax":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          coverageMax: this.toNumber(value, this.topologyTextureControls.coverageMax),
        };
        break;
      case "rimStrength":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          rimStrength: this.toNumber(value, this.topologyTextureControls.rimStrength),
        };
        break;
      case "cavityStrength":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          cavityStrength: this.toNumber(value, this.topologyTextureControls.cavityStrength),
        };
        break;
      case "ridgeStrength":
        this.topologyTextureControls = {
          ...this.topologyTextureControls,
          ridgeStrength: this.toNumber(value, this.topologyTextureControls.ridgeStrength),
        };
        break;
      default:
        return;
    }
    this.applyTopologyTextureControlState();
  }

  private applyTopologyTextureControlState(): void {
    this.topologyTextureLayer?.setTextureOpacity(this.topologyTextureControls.opacity);
    this.topologyTextureLayer?.setNoiseScale(this.topologyTextureControls.noiseScale);
    this.topologyTextureLayer?.setMicroScale(this.topologyTextureControls.microScale);
    this.topologyTextureLayer?.setFlow({
      x: this.topologyTextureControls.flowX,
      y: this.topologyTextureControls.flowY,
      z: this.topologyTextureControls.flowZ,
    });
    this.topologyTextureLayer?.setFlowSpeed(this.topologyTextureControls.flowSpeed);
    this.topologyTextureLayer?.setCoverageRange(
      this.topologyTextureControls.coverageMin,
      this.topologyTextureControls.coverageMax,
    );
    this.topologyTextureLayer?.setRimStrength(this.topologyTextureControls.rimStrength);
    this.topologyTextureLayer?.setCavityStrength(this.topologyTextureControls.cavityStrength);
    this.topologyTextureLayer?.setRidgeStrength(this.topologyTextureControls.ridgeStrength);
  }

  private toNumber(value: LayerControlValue, fallback: number): number {
    if (typeof value !== "number" || Number.isNaN(value)) return fallback;
    return value;
  }

  private toBoolean(value: LayerControlValue, fallback: boolean): boolean {
    if (typeof value === "boolean") return value;
    return fallback;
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

  private computeChainBoundingRadius(
    positions: Array<{ x: number; y: number; z: number }>,
    center: { x: number; y: number; z: number },
  ): number {
    let max = 1;
    for (const p of positions) {
      const d = Math.sqrt(
        (p.x - center.x) ** 2 + (p.y - center.y) ** 2 + (p.z - center.z) ** 2,
      );
      if (d > max) max = d;
    }
    return max;
  }

  private computeCenter(
    positions: Array<{ x: number; y: number; z: number }>,
  ): { x: number; y: number; z: number } {
    if (positions.length === 0) {
      return this.cameraController?.getTarget() ?? { x: 0, y: 0, z: 0 };
    }
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    for (const p of positions) {
      sumX += p.x;
      sumY += p.y;
      sumZ += p.z;
    }
    const inv = 1 / positions.length;
    return { x: sumX * inv, y: sumY * inv, z: sumZ * inv };
  }

  private computePreferredChainFocusDirection(
    positions: Array<{ x: number; y: number; z: number }>,
    center: { x: number; y: number; z: number },
  ): { x: number; y: number; z: number } | null {
    if (!this.cameraController || positions.length < 3) return null;

    let cxx = 0;
    let cxy = 0;
    let cxz = 0;
    let cyy = 0;
    let cyz = 0;
    let czz = 0;
    for (const point of positions) {
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      const dz = point.z - center.z;
      cxx += dx * dx;
      cxy += dx * dy;
      cxz += dx * dz;
      cyy += dy * dy;
      cyz += dy * dz;
      czz += dz * dz;
    }
    const invCount = 1 / Math.max(1, positions.length);
    cxx *= invCount;
    cxy *= invCount;
    cxz *= invCount;
    cyy *= invCount;
    cyz *= invCount;
    czz *= invCount;

    const mulCov = (source: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => {
      out.set(
        cxx * source.x + cxy * source.y + cxz * source.z,
        cxy * source.x + cyy * source.y + cyz * source.z,
        cxz * source.x + cyz * source.y + czz * source.z,
      );
      return out;
    };

    const v1 = new THREE.Vector3(1, 0.27, 0.49).normalize();
    const temp = new THREE.Vector3();
    for (let i = 0; i < 10; i += 1) {
      mulCov(v1, temp);
      if (temp.lengthSq() < 1e-10) break;
      v1.copy(temp.normalize());
    }

    const v2 = new THREE.Vector3(0.31, 1, 0.17).normalize();
    for (let i = 0; i < 12; i += 1) {
      mulCov(v2, temp);
      temp.addScaledVector(v1, -temp.dot(v1));
      if (temp.lengthSq() < 1e-10) break;
      v2.copy(temp.normalize());
    }
    if (v2.lengthSq() < 1e-10) {
      const fallbackUp = Math.abs(v1.y) < 0.92
        ? new THREE.Vector3(0, 1, 0)
        : new THREE.Vector3(1, 0, 0);
      v2.copy(fallbackUp.cross(v1));
      if (v2.lengthSq() < 1e-10) return null;
      v2.normalize();
    }

    const normal = new THREE.Vector3().crossVectors(v1, v2);
    if (normal.lengthSq() < 1e-10) return null;
    normal.normalize();

    const camera = this.cameraController.getPosition();
    const currentDirection = new THREE.Vector3(
      camera.x - center.x,
      camera.y - center.y,
      camera.z - center.z,
    );
    if (currentDirection.lengthSq() > 1e-10) {
      currentDirection.normalize();
      if (normal.dot(currentDirection) < 0) {
        normal.multiplyScalar(-1);
      }
      if (Math.abs(normal.y) > 0.95) {
        normal.lerp(currentDirection, 0.35).normalize();
      }
    }

    return { x: normal.x, y: normal.y, z: normal.z };
  }

  private computePreferredChainFocusDistance(
    positions: Array<{ x: number; y: number; z: number }>,
    center: { x: number; y: number; z: number },
    direction: { x: number; y: number; z: number } | null,
    focusWindow: GraphFocusWindow,
  ): number {
    if (!this.cameraController || positions.length === 0) return 20;

    const viewDir = direction
      ? new THREE.Vector3(direction.x, direction.y, direction.z)
      : (() => {
        const camera = this.cameraController!.getPosition();
        return new THREE.Vector3(
          camera.x - center.x,
          camera.y - center.y,
          camera.z - center.z,
        );
      })();
    if (viewDir.lengthSq() < 1e-10) viewDir.set(0, 0.24, 1);
    viewDir.normalize();

    const worldUp = Math.abs(viewDir.y) < 0.92
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
    const right = new THREE.Vector3().crossVectors(worldUp, viewDir);
    if (right.lengthSq() < 1e-10) right.set(1, 0, 0);
    right.normalize();
    const up = new THREE.Vector3().crossVectors(viewDir, right).normalize();

    const telemetry = this.cameraController.getTelemetry();
    const fovRad = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(telemetry.fov, 33, 72),
    );
    const halfVerticalFov = Math.max(0.2, fovRad * 0.5);
    const halfHorizontalFov = Math.max(
      0.2,
      Math.atan(Math.tan(halfVerticalFov) * Math.max(0.5, this.cameraController.camera.aspect)),
    );

    const focusWidth = THREE.MathUtils.clamp(focusWindow.x1 - focusWindow.x0, 0.12, 1);
    const focusHeight = THREE.MathUtils.clamp(focusWindow.y1 - focusWindow.y0, 0.12, 1);

    // Fit the chain slightly tighter in the available focus-window area while
    // keeping a small breathing margin so nodes do not sit on the edge.
    const targetDiameterFill = 0.98;
    const targetRadiusFill = targetDiameterFill * 0.5;
    const tx = Math.tan(halfHorizontalFov) * Math.max(0.08, targetRadiusFill * focusWidth);
    const ty = Math.tan(halfVerticalFov) * Math.max(0.08, targetRadiusFill * focusHeight);

    let requiredDistance = 0;
    for (const point of positions) {
      const px = point.x - center.x;
      const py = point.y - center.y;
      const pz = point.z - center.z;
      const projRight = px * right.x + py * right.y + pz * right.z;
      const projUp = px * up.x + py * up.y + pz * up.z;
      const projView = px * viewDir.x + py * viewDir.y + pz * viewDir.z;

      const reqX = Math.abs(projRight) / Math.max(1e-4, tx) + projView;
      const reqY = Math.abs(projUp) / Math.max(1e-4, ty) + projView;
      requiredDistance = Math.max(requiredDistance, reqX, reqY, projView + 1);
    }

    const isMobileBottomOverlay = focusWidth > 0.9 && focusHeight < 0.6;
    const desired = requiredDistance * 1.02 * (isMobileBottomOverlay ? 0.9 : 1);
    return THREE.MathUtils.clamp(
      desired,
      12,
      Math.max(60, this.rootSpread * 2.8),
    );
  }

  private normalizeFocusWindow(window: GraphFocusWindow | null): GraphFocusWindow {
    if (!window) return { ...DEFAULT_FOCUS_WINDOW };

    const x0 = THREE.MathUtils.clamp(window.x0, 0, 1);
    const y0 = THREE.MathUtils.clamp(window.y0, 0, 1);
    const x1 = THREE.MathUtils.clamp(window.x1, 0, 1);
    const y1 = THREE.MathUtils.clamp(window.y1, 0, 1);
    const minWidth = 0.1;
    const minHeight = 0.1;

    const nx0 = Math.min(x0, x1 - minWidth);
    const ny0 = Math.min(y0, y1 - minHeight);
    const nx1 = Math.max(x1, nx0 + minWidth);
    const ny1 = Math.max(y1, ny0 + minHeight);

    return {
      x0: THREE.MathUtils.clamp(nx0, 0, 0.9),
      y0: THREE.MathUtils.clamp(ny0, 0, 0.9),
      x1: THREE.MathUtils.clamp(nx1, 0.1, 1),
      y1: THREE.MathUtils.clamp(ny1, 0.1, 1),
    };
  }

  private applyHoveredChainNode(): void {
    if (!this.chainLayer) return;
    const hoveredNodeId = this.getEffectiveHoveredChainNodeId();
    if (!hoveredNodeId) {
      this.chainLayer.setHoveredNodeIndex(null);
      return;
    }
    const hovered = this.chainFocusPositions.find((node) => node.id === hoveredNodeId);
    this.chainLayer.setHoveredNodeIndex(hovered ? hovered.index : null);
  }

  private getEffectiveHoveredChainNodeId(): string | null {
    return this.externalHoveredChainNodeId ?? this.pointerHoveredChainNodeId;
  }

  private emitPointerHoverChange(nodeId: string | null): void {
    this.onHoveredChainNodeChange?.(nodeId);
  }

  private setPointerHoveredChainNodeId(nodeId: string | null): void {
    if (this.pointerHoveredChainNodeId === nodeId) return;
    this.pointerHoveredChainNodeId = nodeId;
    this.applyHoveredChainNode();
    this.emitPointerHoverChange(nodeId);
  }

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.renderer) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerCanvasX = event.clientX - rect.left;
    this.pointerCanvasY = event.clientY - rect.top;
    this.pointerOverCanvas = true;
    this.updatePointerHoveredChainNodeId();
  };

  private handlePointerLeave = (): void => {
    this.pointerOverCanvas = false;
    this.setPointerHoveredChainNodeId(null);
  };

  private updatePointerHoveredChainNodeId(): void {
    if (!this.pointerOverCanvas || !this.renderer || !this.cameraController) {
      this.setPointerHoveredChainNodeId(null);
      return;
    }
    if (this.chainFocusPositions.length === 0) {
      this.setPointerHoveredChainNodeId(null);
      return;
    }

    const width = this.renderer.domElement.clientWidth;
    const height = this.renderer.domElement.clientHeight;
    if (width <= 0 || height <= 0) {
      this.setPointerHoveredChainNodeId(null);
      return;
    }

    const maxDistanceSq = this.pointerPickRadiusPx * this.pointerPickRadiusPx;
    let bestNodeId: string | null = null;
    let bestDistanceSq = maxDistanceSq;

    for (const node of this.chainFocusPositions) {
      this.pointerPickVector.set(node.x, node.y, node.z).project(this.cameraController.camera);
      if (this.pointerPickVector.z < -1 || this.pointerPickVector.z > 1) continue;

      const sx = (this.pointerPickVector.x * 0.5 + 0.5) * width;
      const sy = (this.pointerPickVector.y * -0.5 + 0.5) * height;
      const dx = sx - this.pointerCanvasX;
      const dy = sy - this.pointerCanvasY;
      const distanceSq = dx * dx + dy * dy;
      if (distanceSq <= bestDistanceSq) {
        bestDistanceSq = distanceSq;
        bestNodeId = node.id;
      }
    }

    this.setPointerHoveredChainNodeId(bestNodeId);
  }

  private loop = (): void => {
    if (!this.renderer) return;
    this.animationId = null;
    this.resume();

    this.timer.update();
    const delta = this.timer.getDelta();
    const now = performance.now();

    this.cameraController?.update();
    if (this.pointerOverCanvas) {
      this.updatePointerHoveredChainNodeId();
    }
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
      const zoomLevel = this.cameraController.getTelemetry().zoomLevel;
      this.nebulaLayer?.setCameraContext(
        this.cameraController.camera.position,
        this.rootSpread,
        cameraDistance,
      );
      this.chainTelemetryLayer?.update(this.cameraController.camera);
      this.pointLabelLayer?.updateForCamera(this.cameraController.camera);
      this.chainTextPinsLayer?.updateForCamera(this.cameraController.camera, zoomLevel);
      this.chainTextWhispersLayer?.updateForCamera(this.cameraController.camera, zoomLevel);
      this.chainTextFullLayer?.updateForCamera(this.cameraController.camera, zoomLevel);
      this.areaLabelsMacroLayer?.updateForCamera(this.cameraController.camera, zoomLevel);
      this.areaLabelsMicroLayer?.updateForCamera(this.cameraController.camera, zoomLevel);
    }
    this.nebulaLayer?.animate(delta);
    this.chainLayer?.animate(delta);
    this.detailLayer?.animate(delta);
    this.topologyTextureLayer?.animate(delta);
    this.topologyVolumeLayer?.animate(delta);
    this.topologyVolumeDissolveLayer?.animate(delta);
    this.topologyVolumeCutLayer?.animate(delta);
    this.stellarNodesLayer?.animate(delta);
    this.chainSubstitutionLayer?.animate(delta);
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
        cameraDistance,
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
