import * as THREE from "three";
import type { MockGraphData, GraphNode, OctreeCell, OctreeCellPosition } from "./types";
import type { FrustumTest } from "./systems/OctreeTraversal";
import { EdgeLayer } from "./layers/EdgeLayer";
import { NodeLayer } from "./layers/NodeLayer";
import { FanMassLayer } from "./layers/FanMassLayer";
import { BoundaryDotsLayer } from "./layers/BoundaryDotsLayer";
import { ChainLayer } from "./layers/ChainLayer";
import { LabelLayer } from "./layers/LabelLayer";
import { PostProcessing } from "./systems/PostProcessing";
import { CameraController } from "./systems/CameraController";

/**
 * Core graph renderer. Plain class, NOT React.
 * Owns the Three.js scene lifecycle: init, render loop, dispose.
 *
 * React touches only GraphPanel.tsx. Communication via method calls.
 */
export class GraphRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private cameraController: CameraController | null = null;
  private postProcessing: PostProcessing | null = null;
  private fanMassLayer: FanMassLayer | null = null;
  private boundaryDotsLayer: BoundaryDotsLayer | null = null;
  private edgeLayer: EdgeLayer | null = null;
  private nodeLayer: NodeLayer | null = null;
  private chainLayer: ChainLayer | null = null;
  private labelLayer: LabelLayer | null = null;
  private animationId: number | null = null;
  private timer = new THREE.Timer();
  private container: HTMLElement;
  private currentNodeMap: Map<string, GraphNode> | null = null;
  private currentPositions: OctreeCellPosition[] | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  init(): void {
    const { clientWidth: width, clientHeight: height } = this.container;

    // WebGL renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.container.appendChild(this.renderer.domElement);

    // Scene
    this.scene = new THREE.Scene();

    // Camera + controls
    this.cameraController = new CameraController(
      this.renderer.domElement,
      width / height,
    );

    // Layers (render order: fan mass 0, edges 1, dots 2, chain 9-11, labels 12)
    this.fanMassLayer = new FanMassLayer(this.scene);
    this.boundaryDotsLayer = new BoundaryDotsLayer(this.scene);
    this.edgeLayer = new EdgeLayer(this.scene);
    this.nodeLayer = new NodeLayer(this.scene);
    this.chainLayer = new ChainLayer(this.scene);
    this.labelLayer = new LabelLayer(this.scene);

    // Post-processing
    this.postProcessing = new PostProcessing(
      this.renderer,
      this.scene,
      this.cameraController.camera,
    );

    // Start render loop
    this.loop();
  }

  setData(data: MockGraphData): void {
    if (!this.edgeLayer || !this.nodeLayer || !this.chainLayer)
      return;

    const nodeMap = new Map<string, GraphNode>(
      data.nodes.map((n) => [n.id, n]),
    );

    this.edgeLayer.update(data.edges, nodeMap);
    this.nodeLayer.update(data.nodes);
    this.labelLayer?.update(data.clusters);

    if (data.chains.length > 0) {
      this.chainLayer.update(data.chains[0].nodeIds, nodeMap);
    }
  }

  /**
   * Set positions from octree cells.
   * Builds fan mass (dark fibrous lines) + boundary dots (bright silhouette).
   * Both layers build once and ignore subsequent calls.
   */
  setPositions(positions: OctreeCellPosition[]): void {
    if (!this.fanMassLayer || !this.boundaryDotsLayer) return;

    // Fan mass creates the fibrous dark mass (builds once, ignores subsequent calls)
    this.fanMassLayer.buildFromPositions(positions);

    // Boundary dots on the silhouette (builds once after fan mass provides kNN data)
    const knn = this.fanMassLayer.getKnnResult();
    if (knn) {
      this.boundaryDotsLayer.buildFromPositions(positions, knn.degrees, 10);
    }

    // Build node map lazily for edge rendering (only when setEdges is called)
    this.currentPositions = positions;
    this.currentNodeMap = null;
  }

  /** Set edge data for currently visible nodes. */
  setEdges(edges: { sourceId: string; targetId: string; creditScore: number }[]): void {
    if (!this.edgeLayer) return;

    // Build node map lazily — only when edges actually need it
    if (!this.currentNodeMap && this.currentPositions) {
      this.currentNodeMap = new Map(
        this.currentPositions.map((p) => [p.id, {
          id: p.id, x: p.x, y: p.y, z: p.z,
          clusterId: "unclustered", localDensity: 0.5,
          mediaType: "text" as const, payload: { text: "" },
          agentDisplayName: "",
        }]),
      );
    }
    if (!this.currentNodeMap) return;

    const graphEdges = edges.map((e, i) => ({
      id: `edge-${i}`,
      sourceId: e.sourceId,
      targetId: e.targetId,
      creditScore: e.creditScore,
      isCrossCluster: false,
    }));

    this.edgeLayer.update(graphEdges, this.currentNodeMap);
  }

  /** Frame the camera to look at a point from a distance that fits the spread. */
  frameBounds(
    centroid: { x: number; y: number; z: number },
    spread: number,
  ): void {
    this.cameraController?.frameBounds(centroid, spread);
  }

  getCameraPosition(): { x: number; y: number; z: number } {
    return this.cameraController?.getPosition() ?? { x: 0, y: 5, z: 35 };
  }

  /** Get the orbit pivot point. */
  getOrbitTarget(): { x: number; y: number; z: number } {
    return this.cameraController?.getTarget() ?? { x: 0, y: 0, z: 0 };
  }

  /** Build a frustum test from the current camera state. */
  getFrustumTest(): FrustumTest | undefined {
    return this.cameraController?.getFrustumTest();
  }

  highlightChain(nodeIds: string[]): void {
    // Phase 1: no-op beyond initial chain set in setData
  }

  highlightNode(_nodeId: string | null): void {
    // Phase 1: no-op
  }

  resize(width: number, height: number): void {
    if (!this.renderer || !this.cameraController || !this.postProcessing)
      return;

    this.renderer.setSize(width, height);
    this.cameraController.resize(width, height);
    this.postProcessing.resize(width, height);
    this.fanMassLayer?.updateResolution(width, height);
  }

  dispose(): void {
    if (this.animationId != null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }

    this.fanMassLayer?.dispose();
    this.fanMassLayer = null;
    this.boundaryDotsLayer?.dispose();
    this.boundaryDotsLayer = null;
    this.edgeLayer?.dispose();
    this.edgeLayer = null;
    this.nodeLayer?.dispose();
    this.nodeLayer = null;
    this.chainLayer?.dispose();
    this.chainLayer = null;
    this.labelLayer?.dispose();
    this.labelLayer = null;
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
  }

  private loop = (): void => {
    if (!this.renderer) return; // disposed — stop loop

    this.animationId = requestAnimationFrame(this.loop);

    this.timer.update();
    const delta = this.timer.getDelta();

    this.cameraController?.update();
    this.fanMassLayer?.animate(delta);
    this.boundaryDotsLayer?.animate(delta);
    this.chainLayer?.animate(delta);
    this.postProcessing?.render();
  };
}
