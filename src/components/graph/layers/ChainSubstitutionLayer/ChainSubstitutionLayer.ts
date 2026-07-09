import * as THREE from "three";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";
import { GraphLayerBase } from "../GraphLayerBase";
export type ChainSubstitutionNode = {
  id: string;
  anchorId: string;
  anchorIndex: number;
  x: number;
  y: number;
  z: number;
  kind: "strict" | "adjacent";
  score: number;
  text: string | null;
};

export type ChainSubstitutionOverlay = {
  chainNodes: Array<{ id: string; index: number; x: number; y: number; z: number }>;
  substitutions: ChainSubstitutionNode[];
};
type SubstitutionControls = {
  strictOnly: boolean;
  showLinks: boolean;
  lineOpacity: number;
  hopDepth: number;
  maxPoints: number;
  opacity: number;
  pointScale: number;
  boundaryBoost: number;
  twinkle: number;
  giantChance: number;
};
type SubstitutionUniforms = {
  uPointScale: { value: number };
  uOpacity: { value: number };
  uInnerColor: { value: THREE.Color };
  uOuterColor: { value: THREE.Color };
  uTwinkle: { value: number };
  uTime: { value: number };
};
type SubstitutionPointMaterial = THREE.ShaderMaterial & {
  uniforms: SubstitutionUniforms;
};
const CONTROL_PANEL_ID = "chainSubstitutions";
const DEFAULT_CONTROLS: SubstitutionControls = {
  strictOnly: false,
  showLinks: true,
  lineOpacity: 0.31,
  hopDepth: 1,
  maxPoints: 60_000,
  opacity: 0.9,
  pointScale: 1.0,
  boundaryBoost: 1.35,
  twinkle: 0.16,
  giantChance: 0.022,
};
const CONTROL_SCHEMA = [
  { id: "strictOnly", label: "strict", kind: "toggle" as const },
  { id: "showLinks", label: "links", kind: "toggle" as const },
  { id: "lineOpacity", label: "line", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "hopDepth", label: "hops", kind: "slider" as const, min: 1, max: 3, step: 1 },
  { id: "maxPoints", label: "max", kind: "slider" as const, min: 600, max: 120000, step: 50 },
  { id: "opacity", label: "alpha", kind: "slider" as const, min: 0, max: 1.8, step: 0.01 },
  { id: "pointScale", label: "size", kind: "slider" as const, min: 0.2, max: 4.0, step: 0.01 },
  { id: "boundaryBoost", label: "bnd", kind: "slider" as const, min: 0.7, max: 3.2, step: 0.01 },
  { id: "twinkle", label: "twkl", kind: "slider" as const, min: 0, max: 1.2, step: 0.01 },
  { id: "giantChance", label: "big", kind: "slider" as const, min: 0, max: 0.12, step: 0.001 },
];
const pointVertexShader = /* glsl */ `
  in float aSize;
  in float aSeed;
  in float aTone;
  uniform float uPointScale;
  uniform float uTwinkle;
  uniform float uTime;
  out float vTone;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(length(mvPos.xyz), 0.0001);
    float pulse = 1.0 + sin(uTime * 0.8 + aSeed * 6.28318) * 0.35 * uTwinkle;
    gl_PointSize = max(aSize * pulse * (uPointScale / dist), 1.0);
    vTone = aTone;
    gl_Position = projectionMatrix * mvPos;
  }
`;
const pointFragmentShader = /* glsl */ `
  uniform vec3 uInnerColor;
  uniform vec3 uOuterColor;
  uniform float uOpacity;
  in float vTone;
  out vec4 outColor;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float core = pow(smoothstep(1.0, 0.0, d), 2.2);
    float halo = pow(smoothstep(1.0, 0.0, d), 0.72);
    float alpha = (core * 1.58 + halo * 0.44) * uOpacity;
    vec3 color = mix(uOuterColor, uInnerColor, clamp(core * 1.15 + vTone * 0.2, 0.0, 1.0));
    color = mix(color, vec3(0.84, 0.92, 1.0), halo * 0.36);
    color = mix(color, vec3(1.0), core * 0.42);
    outColor = vec4(color * alpha, alpha);
  }
`;
export class ChainSubstitutionLayer extends GraphLayerBase {
  private controls: SubstitutionControls = { ...DEFAULT_CONTROLS };
  private basePointScale = 520;
  private overlay: ChainSubstitutionOverlay | null = null;
  private pointGeometry: THREE.BufferGeometry | null = null;
  private pointMaterial: SubstitutionPointMaterial | null = null;
  private pointMesh: THREE.Points<THREE.BufferGeometry, SubstitutionPointMaterial> | null = null;
  private linkGeometry: THREE.BufferGeometry | null = null;
  private linkMaterial: THREE.LineBasicMaterial | null = null;
  private linkSegments: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial> | null = null;
  constructor(scene: THREE.Scene) {
    super(scene, { id: CONTROL_PANEL_ID, label: "Chain Substitutions" });
  }

  setScale(extent: number): void {
    this.basePointScale = Math.max(220, extent * 0.28);
    this.applyPointUniforms();
  }

  setOverlayData(overlay: ChainSubstitutionOverlay | null): void {
    this.overlay = overlay;
    this.rebuild();
  }
  animate(delta: number): void {
    if (!this.pointMaterial) return;
    this.pointMaterial.uniforms.uTime.value += delta;
  }

  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        strictOnly: this.controls.strictOnly,
        showLinks: this.controls.showLinks,
        lineOpacity: this.controls.lineOpacity,
        hopDepth: this.controls.hopDepth,
        maxPoints: this.controls.maxPoints,
        opacity: this.controls.opacity,
        pointScale: this.controls.pointScale,
        boundaryBoost: this.controls.boundaryBoost,
        twinkle: this.controls.twinkle,
        giantChance: this.controls.giantChance,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "strictOnly":
        this.controls.strictOnly = Boolean(value);
        this.rebuild();
        return;
      case "showLinks":
        this.controls.showLinks = Boolean(value);
        this.rebuild();
        return;
      case "lineOpacity":
        this.controls.lineOpacity = clamp(toNumber(value, this.controls.lineOpacity), 0, 1);
        this.applyLinkUniforms();
        return;
      case "hopDepth":
        this.controls.hopDepth = clampInt(toNumber(value, this.controls.hopDepth), 1, 3);
        return;
      case "maxPoints":
        this.controls.maxPoints = clampInt(toNumber(value, this.controls.maxPoints), 600, 120000);
        this.rebuild();
        return;
      case "opacity":
        this.controls.opacity = clamp(toNumber(value, this.controls.opacity), 0, 1.8);
        this.applyPointUniforms();
        return;
      case "pointScale":
        this.controls.pointScale = clamp(toNumber(value, this.controls.pointScale), 0.2, 4.0);
        this.applyPointUniforms();
        return;
      case "boundaryBoost":
        this.controls.boundaryBoost = clamp(toNumber(value, this.controls.boundaryBoost), 0.7, 3.2);
        this.rebuild();
        return;
      case "twinkle":
        this.controls.twinkle = clamp(toNumber(value, this.controls.twinkle), 0, 1.2);
        this.applyPointUniforms();
        return;
      case "giantChance":
        this.controls.giantChance = clamp(toNumber(value, this.controls.giantChance), 0, 0.12);
        this.rebuild();
        return;
      default:
        return;
    }
  }

  resetControls(): void {
    this.controls = { ...DEFAULT_CONTROLS };
    this.applyPointUniforms();
    this.applyLinkUniforms();
    this.rebuild();
  }
  dispose(): void {
    this.clearGeometry();
    this.pointMaterial?.dispose();
    this.pointMaterial = null;
    this.linkMaterial?.dispose();
    this.linkMaterial = null;
    super.dispose();
  }
  private rebuild(): void {
    this.clearGeometry();
    if (!this.overlay || this.overlay.substitutions.length === 0) return;

    const substitutions = this.overlay.substitutions
      .filter((node) => (this.controls.strictOnly ? node.kind === "strict" : true))
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "strict" ? -1 : 1;
        return b.score - a.score;
      });
    const sampled = stableSampleNodes(substitutions, this.controls.maxPoints);
    if (sampled.length === 0) return;

    const dedupById = new Map<string, ChainSubstitutionNode>();
    for (const node of sampled) {
      const prev = dedupById.get(node.id);
      if (!prev || prev.kind !== "strict" || node.score > prev.score) {
        dedupById.set(node.id, node);
      }
    }
    const renderNodes = Array.from(dedupById.values());
    if (renderNodes.length === 0) return;
    const pointPositions = new Float32Array(renderNodes.length * 3);
    const sizes = new Float32Array(renderNodes.length);
    const seeds = new Float32Array(renderNodes.length);
    const tones = new Float32Array(renderNodes.length);

    for (let i = 0; i < renderNodes.length; i++) {
      const node = renderNodes[i];
      const o = i * 3;
      pointPositions[o] = node.x;
      pointPositions[o + 1] = node.y;
      pointPositions[o + 2] = node.z;

      const h = hashId(`star:${node.id}`) / 4294967295;
      const giant = h > 1 - this.controls.giantChance ? 1.6 + h * 3.0 : 0;
      const boundaryBase = node.kind === "strict" ? 1.6 * this.controls.boundaryBoost : 1.0;
      sizes[i] = (1.2 + giant) * boundaryBase;
      seeds[i] = h;
      tones[i] = node.kind === "strict" ? 0.9 : 0.2 + h * 0.55;
    }
    this.pointGeometry = new THREE.BufferGeometry();
    this.pointGeometry.setAttribute("position", new THREE.BufferAttribute(pointPositions, 3));
    this.pointGeometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    this.pointGeometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    this.pointGeometry.setAttribute("aTone", new THREE.BufferAttribute(tones, 1));

    if (!this.pointMaterial) this.pointMaterial = createPointMaterial();
    this.applyPointUniforms();
    this.pointMesh = new THREE.Points(this.pointGeometry, this.pointMaterial);
    this.pointMesh.frustumCulled = false;
    this.pointMesh.renderOrder = 10.4;
    this.group.add(this.pointMesh);

    if (!this.controls.showLinks) return;

    const anchorPosById = new Map(
      this.overlay.chainNodes.map((node) => [
        node.id,
        { x: node.x, y: node.y, z: node.z },
      ]),
    );
    for (const node of this.overlay.substitutions) {
      anchorPosById.set(node.id, { x: node.x, y: node.y, z: node.z });
    }
    const linkPairs: number[] = [];
    for (const node of sampled) {
      const anchor = anchorPosById.get(node.anchorId);
      if (!anchor) continue;
      linkPairs.push(anchor.x, anchor.y, anchor.z, node.x, node.y, node.z);
    }
    if (linkPairs.length === 0) return;

    this.linkGeometry = new THREE.BufferGeometry();
    this.linkGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(linkPairs), 3),
    );
    if (!this.linkMaterial) {
      this.linkMaterial = new THREE.LineBasicMaterial({
        color: 0x6e9dff,
        transparent: true,
        opacity: this.controls.lineOpacity,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
      });
    }
    this.applyLinkUniforms();
    this.linkSegments = new THREE.LineSegments(this.linkGeometry, this.linkMaterial);
    this.linkSegments.frustumCulled = false;
    this.linkSegments.renderOrder = 9.8;
    this.group.add(this.linkSegments);
  }

  private clearGeometry(): void {
    if (this.pointMesh) {
      this.group.remove(this.pointMesh);
      this.pointMesh = null;
    }
    if (this.linkSegments) {
      this.group.remove(this.linkSegments);
      this.linkSegments = null;
    }
    this.pointGeometry?.dispose();
    this.pointGeometry = null;
    this.linkGeometry?.dispose();
    this.linkGeometry = null;
  }

  private applyPointUniforms(): void {
    if (!this.pointMaterial) return;
    this.pointMaterial.uniforms.uOpacity.value = this.controls.opacity;
    this.pointMaterial.uniforms.uPointScale.value = this.basePointScale * this.controls.pointScale;
    this.pointMaterial.uniforms.uTwinkle.value = this.controls.twinkle;
  }

  private applyLinkUniforms(): void {
    if (!this.linkMaterial) return;
    this.linkMaterial.opacity = this.controls.lineOpacity;
  }
}
function createPointMaterial(): SubstitutionPointMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      uPointScale: { value: 520 },
      uOpacity: { value: 0.9 },
      uInnerColor: { value: new THREE.Color(0xeaf4ff) },
      uOuterColor: { value: new THREE.Color(0x4f8dff) },
      uTwinkle: { value: 0.16 },
      uTime: { value: 0 },
    },
    vertexShader: pointVertexShader,
    fragmentShader: pointFragmentShader,
    glslVersion: THREE.GLSL3,
  }) as SubstitutionPointMaterial;
}
function stableSampleNodes(nodes: ChainSubstitutionNode[], maxCount: number): ChainSubstitutionNode[] {
  if (nodes.length <= maxCount) return nodes;
  return nodes
    .map((node) => ({ node, key: hashId(`swap:${node.id}:${node.anchorId}`) }))
    .sort((a, b) => a.key - b.key)
    .slice(0, maxCount)
    .map((entry) => entry.node);
}
function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function toNumber(value: LayerControlValue, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return value;
}
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
function clampInt(value: number, min: number, max: number): number {
  return Math.round(clamp(value, min, max));
}
