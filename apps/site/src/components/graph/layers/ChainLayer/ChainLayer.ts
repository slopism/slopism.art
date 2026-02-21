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
  uniform vec3 uColor;
  varying float vDist;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;

    // Brighter core, soft edge — wider glow via pow 0.5
    float alpha = smoothstep(1.0, 0.0, d);
    alpha = pow(alpha, 0.5);
    alpha *= 0.56;

    // Premultiplied alpha output
    gl_FragColor = vec4(uColor * alpha, alpha);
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
  private visible = true;

  constructor(private scene: THREE.Scene) {}

  /** Set scale based on data extent for proper point sizing. */
  setScale(extent: number): void {
    this.pointScale = extent * 2.7;
    if (this.nodeMaterial) {
      this.nodeMaterial.uniforms.uPointScale.value = this.pointScale;
    }
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (this.nodePoints) this.nodePoints.visible = visible;
    if (this.edgeLine) this.edgeLine.visible = visible;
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
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
      uniforms: {
        uColor: { value: new THREE.Color(CHAIN_AMBER) },
        uGlowSize: { value: 3.8 },
        uPointScale: { value: this.pointScale },
      },
      vertexShader: pointVertexShader,
      fragmentShader: pointFragmentShader,
    });

    this.nodePoints = new THREE.Points(this.nodeGeometry, this.nodeMaterial);
    this.nodePoints.renderOrder = 10;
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
        color: CHAIN_AMBER,
        transparent: true,
        opacity: 0.18,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
        depthWrite: false,
      });

      this.edgeLine = new THREE.Line(this.edgeGeometry, this.edgeMaterial);
      this.edgeLine.renderOrder = 9;
      this.edgeLine.visible = this.visible;
      this.scene.add(this.edgeLine);
    }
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
