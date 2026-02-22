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
  maxNodes: number;
  strictOnly: boolean;
  showLinks: boolean;
  strictSize: number;
  adjacentSize: number;
  strictAlpha: number;
  adjacentAlpha: number;
  lineOpacity: number;
};

type SubstitutionUniforms = {
  uPointScale: { value: number };
  uStrictSize: { value: number };
  uAdjacentSize: { value: number };
  uStrictAlpha: { value: number };
  uAdjacentAlpha: { value: number };
  uStrictColor: { value: THREE.Color };
  uAdjacentColor: { value: THREE.Color };
};

type SubstitutionPointMaterial = THREE.ShaderMaterial & {
  uniforms: SubstitutionUniforms;
};

const CONTROL_PANEL_ID = "chainSubstitutions";
const DEFAULT_CONTROLS: SubstitutionControls = {
  maxNodes: 120,
  strictOnly: false,
  showLinks: true,
  strictSize: 4.8,
  adjacentSize: 3.2,
  strictAlpha: 0.9,
  adjacentAlpha: 0.62,
  lineOpacity: 0.24,
};

const CONTROL_SCHEMA = [
  { id: "maxNodes", label: "max", kind: "slider" as const, min: 4, max: 320, step: 1 },
  { id: "strictOnly", label: "strict", kind: "toggle" as const },
  { id: "showLinks", label: "links", kind: "toggle" as const },
  { id: "strictSize", label: "sSize", kind: "slider" as const, min: 1, max: 12, step: 0.1 },
  { id: "adjacentSize", label: "aSize", kind: "slider" as const, min: 1, max: 10, step: 0.1 },
  { id: "strictAlpha", label: "sAlpha", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "adjacentAlpha", label: "aAlpha", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "lineOpacity", label: "line", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
];

const pointVertexShader = /* glsl */ `
  uniform float uPointScale;
  uniform float uStrictSize;
  uniform float uAdjacentSize;
  in float aKind;
  out float vKind;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = length(mvPos.xyz);
    float size = mix(uAdjacentSize, uStrictSize, aKind);
    gl_PointSize = max(size * (uPointScale / max(dist, 0.0001)), 1.0);
    gl_Position = projectionMatrix * mvPos;
    vKind = aKind;
  }
`;

const pointFragmentShader = /* glsl */ `
  uniform vec3 uStrictColor;
  uniform vec3 uAdjacentColor;
  uniform float uStrictAlpha;
  uniform float uAdjacentAlpha;
  in float vKind;
  out vec4 outColor;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;

    float edge = smoothstep(1.0, 0.0, d);
    float alpha = pow(edge, 0.65);

    vec3 color = mix(uAdjacentColor, uStrictColor, vKind);
    float targetAlpha = mix(uAdjacentAlpha, uStrictAlpha, vKind);
    alpha *= targetAlpha;

    outColor = vec4(color * alpha, alpha);
  }
`;

export class ChainSubstitutionLayer extends GraphLayerBase {
  private controls: SubstitutionControls = { ...DEFAULT_CONTROLS };
  private pointScale = 360;
  private basePointScale = 360;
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
    this.basePointScale = extent * 2.5;
    this.pointScale = this.basePointScale;
    if (this.pointMaterial) {
      this.pointMaterial.uniforms.uPointScale.value = this.pointScale;
    }
  }

  setOverlayData(overlay: ChainSubstitutionOverlay | null): void {
    this.overlay = overlay;
    this.rebuild();
  }

  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        maxNodes: this.controls.maxNodes,
        strictOnly: this.controls.strictOnly,
        showLinks: this.controls.showLinks,
        strictSize: this.controls.strictSize,
        adjacentSize: this.controls.adjacentSize,
        strictAlpha: this.controls.strictAlpha,
        adjacentAlpha: this.controls.adjacentAlpha,
        lineOpacity: this.controls.lineOpacity,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "maxNodes":
        this.controls.maxNodes = clampInt(toNumber(value, this.controls.maxNodes), 4, 320);
        this.rebuild();
        return;
      case "strictOnly":
        this.controls.strictOnly = Boolean(value);
        this.rebuild();
        return;
      case "showLinks":
        this.controls.showLinks = Boolean(value);
        this.rebuild();
        return;
      case "strictSize":
        this.controls.strictSize = clamp(toNumber(value, this.controls.strictSize), 1, 12);
        this.applyPointUniforms();
        return;
      case "adjacentSize":
        this.controls.adjacentSize = clamp(toNumber(value, this.controls.adjacentSize), 1, 10);
        this.applyPointUniforms();
        return;
      case "strictAlpha":
        this.controls.strictAlpha = clamp(toNumber(value, this.controls.strictAlpha), 0, 1);
        this.applyPointUniforms();
        return;
      case "adjacentAlpha":
        this.controls.adjacentAlpha = clamp(toNumber(value, this.controls.adjacentAlpha), 0, 1);
        this.applyPointUniforms();
        return;
      case "lineOpacity":
        this.controls.lineOpacity = clamp(toNumber(value, this.controls.lineOpacity), 0, 1);
        this.applyLinkUniforms();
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

    const anchorMap = new Map(
      this.overlay.chainNodes.map((node) => [node.id, node]),
    );

    const substitutions = this.overlay.substitutions
      .filter((node) => (this.controls.strictOnly ? node.kind === "strict" : true))
      .sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "strict" ? -1 : 1;
        return b.score - a.score;
      })
      .slice(0, this.controls.maxNodes);

    if (substitutions.length === 0) return;

    const pointPositions = new Float32Array(substitutions.length * 3);
    const kinds = new Float32Array(substitutions.length);

    const linkPairs: number[] = [];

    for (let i = 0; i < substitutions.length; i++) {
      const node = substitutions[i];
      const o = i * 3;
      pointPositions[o] = node.x;
      pointPositions[o + 1] = node.y;
      pointPositions[o + 2] = node.z;
      kinds[i] = node.kind === "strict" ? 1 : 0;

      if (this.controls.showLinks) {
        const anchor = anchorMap.get(node.anchorId);
        if (anchor) {
          linkPairs.push(anchor.x, anchor.y, anchor.z, node.x, node.y, node.z);
        }
      }
    }

    this.pointGeometry = new THREE.BufferGeometry();
    this.pointGeometry.setAttribute("position", new THREE.BufferAttribute(pointPositions, 3));
    this.pointGeometry.setAttribute("aKind", new THREE.BufferAttribute(kinds, 1));

    if (!this.pointMaterial) {
      this.pointMaterial = createPointMaterial(this.pointScale);
    }
    this.applyPointUniforms();

    this.pointMesh = new THREE.Points(this.pointGeometry, this.pointMaterial);
    this.pointMesh.renderOrder = 10.4;
    this.group.add(this.pointMesh);

    if (linkPairs.length > 0) {
      this.linkGeometry = new THREE.BufferGeometry();
      this.linkGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(linkPairs), 3),
      );

      if (!this.linkMaterial) {
        this.linkMaterial = new THREE.LineBasicMaterial({
          color: 0x6ba7b2,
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
      this.linkSegments.renderOrder = 9.8;
      this.group.add(this.linkSegments);
    }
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
    this.pointMaterial.uniforms.uPointScale.value = this.pointScale;
    this.pointMaterial.uniforms.uStrictSize.value = this.controls.strictSize;
    this.pointMaterial.uniforms.uAdjacentSize.value = this.controls.adjacentSize;
    this.pointMaterial.uniforms.uStrictAlpha.value = this.controls.strictAlpha;
    this.pointMaterial.uniforms.uAdjacentAlpha.value = this.controls.adjacentAlpha;
  }

  private applyLinkUniforms(): void {
    if (!this.linkMaterial) return;
    this.linkMaterial.opacity = this.controls.lineOpacity;
  }
}

function createPointMaterial(pointScale: number): SubstitutionPointMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: {
      uPointScale: { value: pointScale },
      uStrictSize: { value: DEFAULT_CONTROLS.strictSize },
      uAdjacentSize: { value: DEFAULT_CONTROLS.adjacentSize },
      uStrictAlpha: { value: DEFAULT_CONTROLS.strictAlpha },
      uAdjacentAlpha: { value: DEFAULT_CONTROLS.adjacentAlpha },
      uStrictColor: { value: new THREE.Color(0xcfa33a) },
      uAdjacentColor: { value: new THREE.Color(0x58afbf) },
    },
    vertexShader: pointVertexShader,
    fragmentShader: pointFragmentShader,
    glslVersion: THREE.GLSL3,
  }) as SubstitutionPointMaterial;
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
