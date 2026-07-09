import * as THREE from "three";

/**
 * Layer C: Detail Points (dynamic).
 *
 * Individual node positions near the camera, fading in on top of the
 * static nebula. Updated as camera moves (throttled ~150ms).
 * Points appear gently — appearing is far more forgivable than rearranging.
 *
 * Pre-allocates a max-sized buffer. Uses aAge attribute for fade-in.
 * ONE draw call via THREE.Points.
 */

const MAX_DETAIL_POINTS = 20_000;
const UPDATE_INTERVAL_MS = 150;
const DEFAULT_AGE_SPEED = 2.0; // 0→1 in ~500ms
const DEFAULT_DETAIL_RADIUS_FACTOR = 0.4; // fraction of camera distance used as query radius
const DEFAULT_DETAIL_OPACITY = 0.08;

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aAge;
  uniform float uPointScale;
  varying float vAge;
  varying float vDist;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vDist = length(mvPos.xyz);
    vAge = aAge;
    gl_PointSize = aSize * (uPointScale / vDist);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uFogMax;
  uniform float uGlobalOpacity;
  varying float vAge;
  varying float vDist;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;

    float alpha = smoothstep(1.0, 0.0, d);
    float fog = 1.0 - smoothstep(0.0, uFogMax, vDist);
    // Gentle fade-in based on age
    alpha *= smoothstep(0.0, 1.0, vAge) * fog * uGlobalOpacity;

    // Premultiplied alpha output
    gl_FragColor = vec4(uColor * alpha, alpha);
  }
`;

type StoredPosition = { x: number; y: number; z: number };

export class DetailLayer {
  private points: THREE.Points | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private material: THREE.ShaderMaterial | null = null;
  private positionAttr: THREE.BufferAttribute | null = null;
  private sizeAttr: THREE.BufferAttribute | null = null;
  private ageAttr: THREE.BufferAttribute | null = null;
  private activeCount = 0;
  private lastUpdateTime = 0;
  private zoomOpacity = 0;
  private enabled = true;
  private opacityMultiplier = 1;
  private radiusFactor = DEFAULT_DETAIL_RADIUS_FACTOR;
  private ageSpeed = DEFAULT_AGE_SPEED;
  private pointScaleMultiplier = 1;
  private fogMultiplier = 1;
  private maxActivePoints = MAX_DETAIL_POINTS;
  private basePointScale = 300;
  private baseFogMax = 800;
  private minViewDot = -0.1;
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpCandidates: Array<{ index: number; d2: number }> = [];

  constructor(private scene: THREE.Scene) {
    this.initGeometry();
  }

  /** Set scale uniforms based on data extent. */
  setScale(extent: number): void {
    if (!this.material) return;
    this.basePointScale = extent * 0.2;
    this.baseFogMax = extent * 3;
    this.material.uniforms.uPointScale.value = this.basePointScale * this.pointScaleMultiplier;
    this.material.uniforms.uFogMax.value = this.baseFogMax * this.fogMultiplier;
  }

  setZoomOpacity(opacity: number): void {
    this.zoomOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
    if (!this.material) return;
    this.material.uniforms.uGlobalOpacity.value =
      DEFAULT_DETAIL_OPACITY * this.opacityMultiplier * this.zoomOpacity;
    if (this.points) this.points.visible = this.enabled && this.zoomOpacity > 0.0005;
  }

  setOpacityMultiplier(multiplier: number): void {
    this.opacityMultiplier = THREE.MathUtils.clamp(multiplier, 0, 3);
    this.setZoomOpacity(this.zoomOpacity);
  }

  setRadiusFactor(factor: number): void {
    this.radiusFactor = THREE.MathUtils.clamp(factor, 0.08, 1.5);
  }

  setAgeSpeed(speed: number): void {
    this.ageSpeed = THREE.MathUtils.clamp(speed, 0.2, 6);
  }

  setPointScaleMultiplier(multiplier: number): void {
    this.pointScaleMultiplier = THREE.MathUtils.clamp(multiplier, 0.3, 3.5);
    if (!this.material) return;
    this.material.uniforms.uPointScale.value = this.basePointScale * this.pointScaleMultiplier;
  }

  setFogMultiplier(multiplier: number): void {
    this.fogMultiplier = THREE.MathUtils.clamp(multiplier, 0.2, 4);
    if (!this.material) return;
    this.material.uniforms.uFogMax.value = this.baseFogMax * this.fogMultiplier;
  }

  setMaxActivePoints(limit: number): void {
    this.maxActivePoints = THREE.MathUtils.clamp(Math.round(limit), 200, MAX_DETAIL_POINTS);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.points) {
      this.points.visible = this.enabled && this.zoomOpacity > 0.0005;
    }
  }

  private initGeometry(): void {
    const posBuf = new Float32Array(MAX_DETAIL_POINTS * 3);
    const sizeBuf = new Float32Array(MAX_DETAIL_POINTS);
    const ageBuf = new Float32Array(MAX_DETAIL_POINTS);

    this.positionAttr = new THREE.BufferAttribute(posBuf, 3);
    this.positionAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(sizeBuf, 1);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.ageAttr = new THREE.BufferAttribute(ageBuf, 1);
    this.ageAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", this.positionAttr);
    this.geometry.setAttribute("aSize", this.sizeAttr);
    this.geometry.setAttribute("aAge", this.ageAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uColor: { value: new THREE.Color(0x8a8678) },
        uFogMax: { value: 800.0 },
        uGlobalOpacity: { value: 0 },
        uPointScale: { value: 300.0 },
      },
      vertexShader,
      fragmentShader,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.renderOrder = 2;
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.scene.add(this.points);
  }

  /**
   * Update detail points based on camera proximity.
   * Throttled to ~150ms. Filters allPositions by distance to camera.
   */
  updateNearCamera(
    camera: THREE.PerspectiveCamera,
    allPositions: StoredPosition[],
    timestamp: number,
    orbitDistance: number,
  ): void {
    if (!this.enabled) return;
    if (timestamp - this.lastUpdateTime < UPDATE_INTERVAL_MS) return;
    this.lastUpdateTime = timestamp;

    if (allPositions.length === 0) return;

    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;

    const radius = Math.max(10, orbitDistance * this.radiusFactor);
    const r2 = radius * radius;
    camera.getWorldDirection(this.tmpForward);

    const posBuf = this.positionAttr!.array as Float32Array;
    const sizeBuf = this.sizeAttr!.array as Float32Array;
    const ageBuf = this.ageAttr!.array as Float32Array;

    this.tmpCandidates.length = 0;
    for (let i = 0; i < allPositions.length; i++) {
      const p = allPositions[i];
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dz = p.z - cz;
      const d2 = dx * dx + dy * dy + dz * dz;

      if (d2 >= r2) continue;
      const invLen = 1 / Math.sqrt(Math.max(d2, 1e-6));
      const viewDot =
        (dx * this.tmpForward.x + dy * this.tmpForward.y + dz * this.tmpForward.z)
        * invLen;
      if (viewDot < this.minViewDot) continue;
      this.tmpCandidates.push({ index: i, d2 });
    }
    this.tmpCandidates.sort((a, b) => a.d2 - b.d2);

    const count = Math.min(this.maxActivePoints, this.tmpCandidates.length);
    for (let i = 0; i < count; i++) {
      const source = allPositions[this.tmpCandidates[i].index];
      const d2 = this.tmpCandidates[i].d2;
      posBuf[i * 3] = source.x;
      posBuf[i * 3 + 1] = source.y;
      posBuf[i * 3 + 2] = source.z;
      sizeBuf[i] = 0.9 + (d2 / r2) * 3.2;
      ageBuf[i] = 0;
    }

    this.activeCount = count;
    this.positionAttr!.needsUpdate = true;
    this.sizeAttr!.needsUpdate = true;
    this.ageAttr!.needsUpdate = true;
    this.geometry!.setDrawRange(0, count);
  }

  /** Increment ages each frame for smooth fade-in. */
  animate(delta: number): void {
    if (!this.enabled) return;
    if (this.activeCount === 0 || !this.ageAttr) return;

    const ageBuf = this.ageAttr.array as Float32Array;
    const inc = delta * this.ageSpeed;
    for (let i = 0; i < this.activeCount; i++) {
      if (ageBuf[i] < 1) ageBuf[i] = Math.min(1, ageBuf[i] + inc);
    }
    this.ageAttr.needsUpdate = true;
  }

  dispose(): void {
    if (this.points) {
      this.scene.remove(this.points);
      this.points = null;
    }
    this.geometry?.dispose();
    this.geometry = null;
    this.material?.dispose();
    this.material = null;
    this.positionAttr = null;
    this.sizeAttr = null;
    this.ageAttr = null;
    this.activeCount = 0;
  }
}
