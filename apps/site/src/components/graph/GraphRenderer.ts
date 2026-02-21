import * as THREE from "three";
import type { OctreeCellPosition } from "./types";
import type { FrustumTest } from "./systems/OctreeTraversal";
import { NebulaLayer } from "./layers/NebulaLayer";
import { DetailLayer } from "./layers/DetailLayer";
import { ChainLayer } from "./layers/ChainLayer";
import { PostProcessing } from "./systems/PostProcessing";
import { CameraController } from "./systems/CameraController";

/**
 * Core graph renderer. Plain class, NOT React.
 * Owns the Three.js scene lifecycle: init, render loop, dispose.
 *
 * V2: Three layers — Nebula (static), Chain (selection), Detail (dynamic).
 */
export class GraphRenderer {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private cameraController: CameraController | null = null;
  private postProcessing: PostProcessing | null = null;
  private nebulaLayer: NebulaLayer | null = null;
  private detailLayer: DetailLayer | null = null;
  private chainLayer: ChainLayer | null = null;
  private animationId: number | null = null;
  private timer = new THREE.Timer();
  private container: HTMLElement;
  /** Stored positions for detail layer camera queries. */
  private storedPositions: Array<{ x: number; y: number; z: number }> = [];
  /** Cached extent for scale-aware layers. */
  private currentExtent = 50;
  /** Root spread used for zoom crossfade behavior. */
  private rootSpread = 50;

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

    // V2 layers: nebula (0), detail (2), chain (9-10), labels (12)
    this.nebulaLayer = new NebulaLayer(this.scene);
    this.detailLayer = new DetailLayer(this.scene);
    this.chainLayer = new ChainLayer(this.scene);
    this.nebulaLayer.resize(width, height);

    this.postProcessing = new PostProcessing(
      this.renderer,
      this.scene,
      this.cameraController.camera,
    );

    this.loop();
  }

  /**
   * Set positions from octree cells.
   * Builds nebula (once) and stores positions for detail layer.
   */
  setPositions(positions: OctreeCellPosition[]): void {
    if (!this.nebulaLayer) return;

    // Compute extent for scale-aware layers
    const extent = this.computeExtent(positions);
    this.currentExtent = extent;
    this.detailLayer?.setScale(extent);
    this.chainLayer?.setScale(extent);

    this.nebulaLayer.buildFromPositions(positions);

    // Store for detail layer queries
    this.storedPositions = positions.map((p) => ({
      x: p.x, y: p.y, z: p.z,
    }));
  }

  frameBounds(
    centroid: { x: number; y: number; z: number },
    spread: number,
  ): void {
    this.rootSpread = Math.max(spread, 1);
    this.cameraController?.frameBounds(centroid, spread);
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

  /** Set chain overlay from raw 3D positions (octree/DB path). */
  setChainPositions(positions: { x: number; y: number; z: number }[]): void {
    if (!this.chainLayer || positions.length === 0) return;
    this.chainLayer.setScale(this.currentExtent);
    this.chainLayer.updateFromPositions(positions);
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
  }

  /** Compute the max extent (bounding box diagonal) of a set of positions. */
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
    const crossfade = this.computeZoomCrossfade();
    this.nebulaLayer?.setZoomOpacity(crossfade.nebulaOpacity);
    this.detailLayer?.setZoomOpacity(crossfade.detailOpacity);
    this.nebulaLayer?.animate(delta);
    this.detailLayer?.animate(delta);
    if (this.renderer && this.cameraController) {
      this.nebulaLayer?.renderDensity(this.renderer, this.cameraController.camera);
    }

    // Update detail points based on camera proximity
    if (
      this.detailLayer &&
      this.cameraController &&
      this.storedPositions.length > 0 &&
      crossfade.detailOpacity > 0.01
    ) {
      this.detailLayer.updateNearCamera(
        this.cameraController.camera,
        this.storedPositions,
        now,
      );
    }

    this.postProcessing?.render();
  };

  private computeZoomCrossfade(): { nebulaOpacity: number; detailOpacity: number } {
    if (!this.cameraController) {
      return { nebulaOpacity: 1, detailOpacity: 0 };
    }
    const position = this.cameraController.getPosition();
    const target = this.cameraController.getTarget();
    const dx = position.x - target.x;
    const dy = position.y - target.y;
    const dz = position.z - target.z;
    const cameraDistance = Math.sqrt(dx * dx + dy * dy + dz * dz);

    const spread = Math.max(this.rootSpread, this.currentExtent * 0.3, 1);
    const minDistance = spread * 1.0;
    const maxDistance = spread * 3.0;
    const nebulaOpacity = this.smoothstep(minDistance, maxDistance, cameraDistance);
    const detailOpacity = 1 - nebulaOpacity;
    return { nebulaOpacity, detailOpacity };
  }

  private smoothstep(edge0: number, edge1: number, x: number): number {
    if (edge1 <= edge0) return x < edge0 ? 0 : 1;
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }
}
