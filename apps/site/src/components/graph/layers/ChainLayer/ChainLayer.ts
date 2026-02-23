import * as THREE from "three";

/**
 * Layer B: Active Chain.
 *
 * The highlighted path — warm amber nodes + connecting line.
 * ShaderMaterial for soft-circle glow on chain points.
 * Simple LineBasicMaterial for the connecting path.
 *
 * No traveling pulse — just static amber glow. Bloom handles the rest.
 */

const CHAIN_AMBER = 0xd4a82a;
const DEFAULT_CHAIN_GLOW_SIZE = 3.8;
const DEFAULT_CHAIN_EDGE_OPACITY = 0.18;

const pointVertexShader = /* glsl */ `
  uniform float uGlowSize;
  uniform float uPointScale;
  varying float vDist;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vDist = length(mvPos.xyz);
    gl_PointSize = uGlowSize * (uPointScale / vDist);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const pointFragmentShader = /* glsl */ `
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  uniform float uAlpha;
  varying float vDist;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float core = pow(smoothstep(1.0, 0.0, d), 2.2);
    float halo = pow(smoothstep(1.0, 0.0, d), 0.72);
    float alpha = (core * 1.6 + halo * 0.56) * uAlpha;
    vec3 color = mix(uOuterColor, uInnerColor, clamp(core * 1.18, 0.0, 1.0));
    color = mix(color, vec3(1.0, 0.98, 0.9), core * 0.46);
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

export class ChainLayer {
  private nodePoints: THREE.Points | null = null;
  private nodeGeometry: THREE.BufferGeometry | null = null;
  private nodeMaterial: THREE.ShaderMaterial | null = null;
  private edgeLine: THREE.Line | null = null;
  private edgeGeometry: THREE.BufferGeometry | null = null;
  private edgeMaterial: THREE.LineBasicMaterial | null = null;
  private pointScale = 400.0;
  private basePointScale = 400.0;
  private visible = true;
  private glowSize = DEFAULT_CHAIN_GLOW_SIZE;
  private edgeOpacity = DEFAULT_CHAIN_EDGE_OPACITY;
  private pointScaleMultiplier = 1;
  private nodeAlpha = 0.56;

  constructor(private scene: THREE.Scene) {}

  /** Set scale based on data extent for proper point sizing. */
  setScale(extent: number): void {
    this.basePointScale = extent * 2.7;
    this.pointScale = this.basePointScale * this.pointScaleMultiplier;
    if (this.nodeMaterial) {
      this.nodeMaterial.uniforms.uPointScale.value = this.pointScale;
    }
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (this.nodePoints) this.nodePoints.visible = visible;
    if (this.edgeLine) this.edgeLine.visible = visible;
  }

  setGlowSize(size: number): void {
    this.glowSize = THREE.MathUtils.clamp(size, 0.5, 12);
    if (this.nodeMaterial) {
      this.nodeMaterial.uniforms.uGlowSize.value = this.glowSize;
    }
  }

  setEdgeOpacity(opacity: number): void {
    this.edgeOpacity = THREE.MathUtils.clamp(opacity, 0, 1);
    if (this.edgeMaterial) {
      this.edgeMaterial.opacity = this.computeEdgeOpacity();
    }
  }

  setPointScaleMultiplier(multiplier: number): void {
    this.pointScaleMultiplier = THREE.MathUtils.clamp(multiplier, 0.2, 4);
    this.pointScale = this.basePointScale * this.pointScaleMultiplier;
    if (this.nodeMaterial) {
      this.nodeMaterial.uniforms.uPointScale.value = this.pointScale;
    }
  }

  setNodeAlpha(alpha: number): void {
    this.nodeAlpha = THREE.MathUtils.clamp(alpha, 0, 1);
    if (this.nodeMaterial) {
      this.nodeMaterial.uniforms.uAlpha.value = this.nodeAlpha;
    }
  }

  /** Update from raw 3D positions (octree/DB path). */
  updateFromPositions(positions: { x: number; y: number; z: number }[]): void {
    if (positions.length === 0) return;
    this.dispose();

    const count = positions.length;
    const posBuf = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      posBuf[i * 3] = positions[i].x;
      posBuf[i * 3 + 1] = positions[i].y;
      posBuf[i * 3 + 2] = positions[i].z;
    }

    this.buildChain(posBuf, count);
  }

  private buildChain(positions: Float32Array, count: number): void {
    // Chain node points — warm amber glow
    this.nodeGeometry = new THREE.BufferGeometry();
    this.nodeGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );

    this.nodeMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uInnerColor: { value: new THREE.Color(0xffd782) },
        uOuterColor: { value: new THREE.Color(CHAIN_AMBER) },
        uGlowSize: { value: this.glowSize },
        uPointScale: { value: this.pointScale },
        uAlpha: { value: this.nodeAlpha },
      },
      vertexShader: pointVertexShader,
      fragmentShader: pointFragmentShader,
    });

    this.nodePoints = new THREE.Points(this.nodeGeometry, this.nodeMaterial);
    this.nodePoints.renderOrder = 10.8;
    this.nodePoints.visible = this.visible;
    this.scene.add(this.nodePoints);

    // Chain line — simple amber path
    if (count >= 2) {
      this.edgeGeometry = new THREE.BufferGeometry();
      this.edgeGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3),
      );

      this.edgeMaterial = new THREE.LineBasicMaterial({
        color: 0xffcb6a,
        transparent: true,
        opacity: this.computeEdgeOpacity(),
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
        depthWrite: false,
        depthTest: false,
      });

      this.edgeLine = new THREE.Line(this.edgeGeometry, this.edgeMaterial);
      this.edgeLine.renderOrder = 10.4;
      this.edgeLine.visible = this.visible;
      this.scene.add(this.edgeLine);
    }
  }

  private computeEdgeOpacity(): number {
    return THREE.MathUtils.clamp(this.edgeOpacity * 1.18, 0, 1);
  }

  dispose(): void {
    if (this.nodePoints) {
      this.scene.remove(this.nodePoints);
      this.nodePoints = null;
    }
    if (this.edgeLine) {
      this.scene.remove(this.edgeLine);
      this.edgeLine = null;
    }
    this.nodeGeometry?.dispose();
    this.nodeGeometry = null;
    this.nodeMaterial?.dispose();
    this.nodeMaterial = null;
    this.edgeGeometry?.dispose();
    this.edgeGeometry = null;
    this.edgeMaterial?.dispose();
    this.edgeMaterial = null;
  }
}
