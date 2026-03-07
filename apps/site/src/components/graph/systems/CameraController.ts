import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { FrustumTest } from "./OctreeTraversal";

type FocusWindow = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
};

const FULL_FOCUS_WINDOW: FocusWindow = {
  x0: 0,
  y0: 0,
  x1: 1,
  y1: 1,
};

/**
 * Camera controller wrapping Three.js OrbitControls.
 * Provides orbit, pan, zoom for 3D navigation.
 */
export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private controls: OrbitControls;
  private frameDistance = 35;
  private frameCenter = new THREE.Vector3(0, 0, 0);
  private frameRadius = 1;
  private userInteracting = false;
  private lastUserInputAt = -10_000;
  /** Reusable frustum + matrix to avoid GC churn. */
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly toCenter = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private viewWidth = 1;
  private viewHeight = 1;
  private focusWindow: FocusWindow = { ...FULL_FOCUS_WINDOW };
  private readonly onControlStart = () => {
    this.userInteracting = true;
    this.panTween = null;
    this.nextTween = null;
    this.markUserInput();
  };
  private readonly onControlEnd = () => {
    this.userInteracting = false;
    this.markUserInput();
  };
  private readonly onWheel = () => {
    this.panTween = null;
    this.markUserInput();
  };
  private panTween: {
    startCamera: THREE.Vector3;
    endCamera: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    startedAt: number;
    durationMs: number;
  } | null = null;
  private nextTween: {
    endTarget: THREE.Vector3;
    distance: number;
    durationMs: number;
  } | null = null;

  constructor(domElement: HTMLElement, aspect: number) {
    this.domElement = domElement;
    this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 50_000);
    this.camera.position.set(0, 3, 35);

    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 10_000;
    this.controls.enablePan = true;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.15;
    this.controls.addEventListener("start", this.onControlStart);
    this.controls.addEventListener("end", this.onControlEnd);
    this.domElement.addEventListener("wheel", this.onWheel, { passive: true });
    this.viewWidth = Math.max(1, Math.round(domElement.clientWidth));
    this.viewHeight = Math.max(1, Math.round(domElement.clientHeight));
    this.applyFocusWindowProjection();
  }

  /**
   * Frame the camera to look at a centroid from a distance that shows
   * the given spread. Called once when octree root arrives.
   */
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
    // Target: enclosing sphere fills ~80% of vertical FOV with slight breathing room.
    let radius = Math.max(spread, 1);
    if (bounds) {
      const dx = bounds.maxX - bounds.minX;
      const dy = bounds.maxY - bounds.minY;
      const dz = bounds.maxZ - bounds.minZ;
      radius = Math.max(Math.sqrt(dx * dx + dy * dy + dz * dz) * 0.5, 1);
    }
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const distance = (radius / Math.sin(fovRad * 0.5)) * 1.1;
    this.frameDistance = distance;
    this.frameRadius = radius;
    this.frameCenter.set(centroid.x, centroid.y, centroid.z);

    const viewDir = new THREE.Vector3(0, 0.22, 1).normalize();
    this.camera.position.set(
      centroid.x + viewDir.x * distance,
      centroid.y + viewDir.y * distance,
      centroid.z + viewDir.z * distance,
    );
    this.controls.target.set(centroid.x, centroid.y, centroid.z);
    this.controls.update();
  }

  update(): void {
    this.applyPanTween();
    this.updateAutoRotateState();
    this.controls.update();

    const distance = this.camera.position.distanceTo(this.controls.target);
    const nearDistance = this.frameDistance * 0.18;
    const farDistance = this.frameDistance * 0.9;
    const farMix = THREE.MathUtils.smoothstep(distance, nearDistance, farDistance);
    const targetFov = THREE.MathUtils.lerp(33, 60, farMix);
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private markUserInput(): void {
    this.lastUserInputAt = performance.now();
  }

  private updateAutoRotateState(): void {
    const now = performance.now();
    const idleForMs = now - this.lastUserInputAt;
    const idleEnough = !this.userInteracting && idleForMs > 2_000;
    const distance = this.camera.position.distanceTo(this.controls.target);
    const closeCutoff = Math.max(this.frameRadius * 1.6, this.frameDistance * 0.25);
    const graphContained = this.isGraphContainedInView();
    const shouldRotate = idleEnough && graphContained && distance >= closeCutoff;
    if (this.controls.autoRotate !== shouldRotate) {
      this.controls.autoRotate = shouldRotate;
    }
  }

  private isGraphContainedInView(): boolean {
    this.toCenter.copy(this.frameCenter).sub(this.camera.position);
    const centerDistance = this.toCenter.length();
    if (centerDistance <= 0.001) return true;

    const clampedRadius = Math.min(this.frameRadius, centerDistance * 0.98);
    const angularRadius = Math.asin(clampedRadius / centerDistance);

    this.forward.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this.toCenter.multiplyScalar(1 / centerDistance);
    const dot = THREE.MathUtils.clamp(this.forward.dot(this.toCenter), -1, 1);
    const angleToCenter = Math.acos(dot);

    const halfVertical = THREE.MathUtils.degToRad(this.camera.fov) * 0.5;
    const halfHorizontal = Math.atan(Math.tan(halfVertical) * this.camera.aspect);
    const limitingHalfFov = Math.min(halfVertical, halfHorizontal) * 0.92;
    return angleToCenter + angularRadius <= limitingHalfFov;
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

  getFrameCenter(): { x: number; y: number; z: number } {
    return {
      x: this.frameCenter.x,
      y: this.frameCenter.y,
      z: this.frameCenter.z,
    };
  }

  getTelemetry(): {
    camera: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
    look: { x: number; y: number; z: number };
    distance: number;
    zoomLevel: number;
    fov: number;
    azimuth: number;
    polar: number;
    autoRotate: boolean;
  } {
    this.camera.getWorldDirection(this.forward);
    const distance = this.camera.position.distanceTo(this.controls.target);
    return {
      camera: this.getPosition(),
      target: this.getTarget(),
      look: {
        x: this.forward.x,
        y: this.forward.y,
        z: this.forward.z,
      },
      distance,
      zoomLevel: this.frameDistance / Math.max(distance, 0.001),
      fov: this.camera.fov,
      azimuth: this.controls.getAzimuthalAngle(),
      polar: this.controls.getPolarAngle(),
      autoRotate: this.controls.autoRotate,
    };
  }

  setView(snapshot: {
    camera: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
    fov?: number;
    autoRotate?: boolean;
  }): void {
    this.camera.position.set(
      snapshot.camera.x,
      snapshot.camera.y,
      snapshot.camera.z,
    );
    this.controls.target.set(
      snapshot.target.x,
      snapshot.target.y,
      snapshot.target.z,
    );
    if (typeof snapshot.fov === "number" && Number.isFinite(snapshot.fov)) {
      this.camera.fov = THREE.MathUtils.clamp(snapshot.fov, 20, 85);
      this.camera.updateProjectionMatrix();
    }
    if (typeof snapshot.autoRotate === "boolean") {
      this.controls.autoRotate = snapshot.autoRotate;
    }
    this.controls.update();
    this.markUserInput();
  }

  animateCenterTo(
    center: { x: number; y: number; z: number },
    options?: { durationMs?: number },
  ): void {
    const nextTarget = new THREE.Vector3(center.x, center.y, center.z);
    const currentTarget = this.controls.target.clone();
    const delta = new THREE.Vector3().subVectors(nextTarget, currentTarget);
    if (delta.lengthSq() < 1e-6) return;

    this.nextTween = null;
    const startCamera = this.camera.position.clone();
    const endCamera = startCamera.clone().add(delta);
    this.panTween = {
      startCamera,
      endCamera,
      startTarget: currentTarget,
      endTarget: nextTarget,
      startedAt: performance.now(),
      durationMs: THREE.MathUtils.clamp(options?.durationMs ?? 850, 120, 2000),
    };
    this.markUserInput();
  }

  animateFocusTo(
    target: { x: number; y: number; z: number },
    options?: {
      direction?: { x: number; y: number; z: number };
      distance?: number;
      durationMs?: number;
    },
  ): void {
    this.nextTween = null;
    const nextTarget = new THREE.Vector3(target.x, target.y, target.z);
    const currentTarget = this.controls.target.clone();
    const startCamera = this.camera.position.clone();

    const direction = options?.direction
      ? new THREE.Vector3(
        options.direction.x,
        options.direction.y,
        options.direction.z,
      )
      : startCamera.clone().sub(currentTarget);
    if (direction.lengthSq() < 1e-8) {
      direction.set(0, 0.2, 1);
    }
    direction.normalize();

    const currentDistance = startCamera.distanceTo(currentTarget);
    const desiredDistance = THREE.MathUtils.clamp(
      options?.distance ?? currentDistance,
      this.controls.minDistance + 0.1,
      this.controls.maxDistance,
    );
    const endCamera = nextTarget.clone().addScaledVector(direction, desiredDistance);

    // Scale duration by how much the camera actually has to move.
    // travel fraction: how far camera moves relative to the current frame distance.
    const travel = startCamera.distanceTo(endCamera);
    const travelFraction = Math.min(travel / Math.max(1, this.frameDistance * 2), 1);
    // angular fraction: how much the view direction rotates (0–1 over 120°).
    const fromDir = startCamera.clone().sub(currentTarget);
    const toDir = endCamera.clone().sub(nextTarget);
    const fromLen = fromDir.length();
    const toLen = toDir.length();
    let angularFraction = 0;
    if (fromLen > 0.001 && toLen > 0.001) {
      const dot = THREE.MathUtils.clamp(
        fromDir.divideScalar(fromLen).dot(toDir.divideScalar(toLen)),
        -1, 1,
      );
      angularFraction = Math.min(THREE.MathUtils.radToDeg(Math.acos(dot)) / 120, 1);
    }
    const effort = Math.max(travelFraction, angularFraction * 0.85);
    const autoDuration = THREE.MathUtils.lerp(280, 1100, Math.sqrt(effort));
    const durationMs = options?.durationMs ?? autoDuration;

    this.panTween = {
      startCamera,
      endCamera,
      startTarget: currentTarget,
      endTarget: nextTarget,
      startedAt: performance.now(),
      durationMs: THREE.MathUtils.clamp(durationMs, 200, 1600),
    };
    this.markUserInput();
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
    this.viewWidth = Math.max(1, Math.round(width));
    this.viewHeight = Math.max(1, Math.round(height));
    this.camera.aspect = this.viewWidth / this.viewHeight;
    this.applyFocusWindowProjection();
  }

  /** Queue a focus tween to fire after the current animateFocusTo completes. */
  queueFocusTo(
    target: { x: number; y: number; z: number },
    options?: { distance?: number; durationMs?: number },
  ): void {
    this.nextTween = {
      endTarget: new THREE.Vector3(target.x, target.y, target.z),
      distance: THREE.MathUtils.clamp(
        options?.distance ?? 20,
        this.controls.minDistance + 0.1,
        this.controls.maxDistance,
      ),
      durationMs: THREE.MathUtils.clamp(options?.durationMs ?? 1200, 200, 3000),
    };
  }

  /** Update frame reference used by auto-rotate without moving the camera. */
  setChainFrame(
    center: { x: number; y: number; z: number },
    radius: number,
    viewDistance: number,
  ): void {
    this.frameCenter.set(center.x, center.y, center.z);
    this.frameRadius = Math.max(radius, 1);
    this.frameDistance = Math.max(viewDistance, 1);
  }

  getFrameDistance(): number {
    return this.frameDistance;
  }

  setFocusWindow(window: FocusWindow | null): void {
    this.focusWindow = this.normalizeFocusWindow(window);
    this.applyFocusWindowProjection();
  }

  dispose(): void {
    this.controls.removeEventListener("start", this.onControlStart);
    this.controls.removeEventListener("end", this.onControlEnd);
    this.domElement.removeEventListener("wheel", this.onWheel);
    this.controls.dispose();
  }

  private applyPanTween(): void {
    const tween = this.panTween;
    if (!tween || this.userInteracting) return;

    const tRaw = (performance.now() - tween.startedAt) / tween.durationMs;
    const t = THREE.MathUtils.clamp(tRaw, 0, 1);
    const eased = t < 0.5 ? 2 * t * t : 1 - (Math.pow(-2 * t + 2, 2) / 2);

    this.camera.position.lerpVectors(tween.startCamera, tween.endCamera, eased);
    this.controls.target.lerpVectors(tween.startTarget, tween.endTarget, eased);

    if (t >= 1) {
      this.panTween = null;
      if (this.nextTween) {
        const next = this.nextTween;
        this.nextTween = null;
        const startCamera = this.camera.position.clone();
        const startTarget = this.controls.target.clone();
        const dir = startCamera.clone().sub(startTarget);
        if (dir.lengthSq() < 1e-8) dir.set(0, 0.2, 1);
        dir.normalize();
        const endCamera = next.endTarget.clone().addScaledVector(dir, next.distance);
        this.panTween = {
          startCamera,
          endCamera,
          startTarget,
          endTarget: next.endTarget,
          startedAt: performance.now(),
          durationMs: next.durationMs,
        };
        this.markUserInput();
      }
    }
  }

  private normalizeFocusWindow(window: FocusWindow | null): FocusWindow {
    if (!window) return { ...FULL_FOCUS_WINDOW };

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

  private applyFocusWindowProjection(): void {
    const width = Math.max(1, this.viewWidth);
    const height = Math.max(1, this.viewHeight);
    const centerX = (this.focusWindow.x0 + this.focusWindow.x1) * 0.5;
    const centerY = (this.focusWindow.y0 + this.focusWindow.y1) * 0.5;
    const ndcX = centerX * 2 - 1;
    const ndcY = 1 - centerY * 2;

    this.camera.aspect = width / height;
    if (Math.abs(ndcX) < 0.015 && Math.abs(ndcY) < 0.015) {
      this.camera.clearViewOffset();
      return;
    }

    const offsetX = -ndcX * width * 0.5;
    const offsetY = ndcY * height * 0.5;
    this.camera.setViewOffset(
      width,
      height,
      offsetX,
      offsetY,
      width,
      height,
    );
  }
}
