import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { FrustumTest } from "./OctreeTraversal";

/**
 * Camera controller wrapping Three.js OrbitControls.
 * Provides orbit, pan, zoom for 3D navigation.
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  /** Reusable frustum + matrix to avoid GC churn. */
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();

  constructor(domElement: HTMLElement, aspect: number) {
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 50_000);
    this.camera.position.set(0, 3, 35);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 10_000;
    this.controls.enablePan = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.15;
  }

  /**
   * Frame the camera to look at a centroid from a distance that shows
   * the given spread. Called once when octree root arrives.
   */
  frameBounds(
    centroid: { x: number; y: number; z: number },
    spread: number,
  ): void {
    const distance = spread * 6;
    this.camera.position.set(
      centroid.x,
      centroid.y + spread * 0.5,
      centroid.z + distance,
    );
    this.controls.target.set(centroid.x, centroid.y, centroid.z);
    this.controls.update();
  }

  update(): void {
    this.controls.update();
  }

  getPosition(): { x: number; y: number; z: number } {
    return {
      x: this.camera.position.x,
      y: this.camera.position.y,
      z: this.camera.position.z,
    };
  }

  /** Get the orbit target (pivot point the camera orbits around). */
  getTarget(): { x: number; y: number; z: number } {
    return {
      x: this.controls.target.x,
      y: this.controls.target.y,
      z: this.controls.target.z,
    };
  }

  /**
   * Build a frustum test callback from the current camera state.
   * Uses THREE.Frustum.intersectsBox to test axis-aligned bounding boxes.
   */
  getFrustumTest(): FrustumTest {
    this.camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    // Snapshot the six planes so the test closure is stable for this frame.
    const planes = this.frustum.planes.map(
      (p) => new THREE.Plane(p.normal.clone(), p.constant),
    );
    const testFrustum = new THREE.Frustum(...planes as [THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane, THREE.Plane]);
    const box = new THREE.Box3();

    return (bounds) => {
      box.min.set(bounds.minX, bounds.minY, bounds.minZ);
      box.max.set(bounds.maxX, bounds.maxY, bounds.maxZ);
      return testFrustum.intersectsBox(box);
    };
  }

  resize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.controls.dispose();
  }
}
