import * as THREE from "three";
import type {
  LayerControlPanel,
  LayerControlValue,
} from "../../controls/layerControls";
import { GraphLayerBase } from "../GraphLayerBase";

export type TextBillboardEntry = {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  weight?: number;
};

export type TextBillboardStyle = {
  font: string;
  maxWidthPx: number;
  maxLines: number;
  lineHeight: number;
  padX: number;
  padY: number;
  minWorldHeight: number;
  maxWorldHeight: number;
  worldPerDistance: number;
  offsetX: number;
  offsetY: number;
  renderOrder: number;
  text: string;
};

type TextBillboardControls = {
  maxLabels: number;
  scale: number;
  offset: number;
  opacity: number;
  sizeMin: number;
  sizeMax: number;
  minZoom: number;
  maxZoom: number;
  textTrim: number;
};

type TextBillboardLayerConfig = {
  id: string;
  label: string;
  style: TextBillboardStyle;
  controls?: Partial<TextBillboardControls>;
};

const DEFAULT_CONTROLS: TextBillboardControls = {
  maxLabels: 10,
  scale: 1,
  offset: 1,
  opacity: 0.92,
  sizeMin: 1,
  sizeMax: 1,
  minZoom: 0,
  maxZoom: 40,
  textTrim: 120,
};

const CONTROL_SCHEMA = [
  { id: "maxLabels", label: "max", kind: "slider" as const, min: 1, max: 48, step: 1 },
  { id: "scale", label: "scale", kind: "slider" as const, min: 0.3, max: 4, step: 0.01 },
  { id: "offset", label: "off", kind: "slider" as const, min: 0, max: 3.5, step: 0.01 },
  { id: "opacity", label: "alpha", kind: "slider" as const, min: 0, max: 1, step: 0.01 },
  { id: "sizeMin", label: "hMin", kind: "slider" as const, min: 0.1, max: 8, step: 0.01 },
  { id: "sizeMax", label: "hMax", kind: "slider" as const, min: 0.1, max: 16, step: 0.01 },
  { id: "minZoom", label: "zMin", kind: "slider" as const, min: 0, max: 12, step: 0.01 },
  { id: "maxZoom", label: "zMax", kind: "slider" as const, min: 0.1, max: 40, step: 0.1 },
  { id: "textTrim", label: "trim", kind: "slider" as const, min: 24, max: 720, step: 8 },
];

const MAX_ENTRY_CAP = 420;

export class TextBillboardLayer extends GraphLayerBase {
  private readonly style: TextBillboardStyle;
  private controls: TextBillboardControls;
  private entries: TextBillboardEntry[] = [];
  private sprites = new Map<string, THREE.Sprite>();
  private extentScale = 1;
  private right = new THREE.Vector3(1, 0, 0);
  private up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, config: TextBillboardLayerConfig) {
    super(scene, { id: config.id, label: config.label });
    this.style = config.style;
    this.controls = {
      ...DEFAULT_CONTROLS,
      ...config.controls,
    };
    this.normalizeZoomRange();
  }

  setScale(extent: number): void {
    this.extentScale = THREE.MathUtils.clamp(extent / 90, 0.7, 2.6);
  }

  setEntries(entries: TextBillboardEntry[]): void {
    this.entries = entries
      .filter((entry) => entry.text.trim().length > 0)
      .slice(0, MAX_ENTRY_CAP);
    this.syncSprites();
  }

  updateForCamera(camera: THREE.PerspectiveCamera, zoomLevel: number): void {
    const shouldShow = this.isVisible()
      && zoomLevel >= this.controls.minZoom
      && zoomLevel <= this.controls.maxZoom;
    if (!shouldShow || this.entries.length === 0 || this.sprites.size === 0) {
      this.setAllVisible(false);
      return;
    }

    this.right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    this.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

    const zoomBoost = THREE.MathUtils.clamp(
      1 + Math.max(0, zoomLevel - this.controls.minZoom) * 0.55,
      1,
      5,
    );
    const visibleCap = Math.min(
      this.entries.length,
      Math.max(1, Math.round(this.controls.maxLabels * zoomBoost)),
    );
    const ranked = this.entries
      .map((entry) => {
        const distance = distanceTo(entry, camera.position);
        const score = (entry.weight ?? 0) * 4 - distance * 0.0018;
        return { entry, distance, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, visibleCap);
    const keep = new Set(ranked.map((item) => item.entry.id));

    for (const [id, sprite] of this.sprites.entries()) {
      const visible = keep.has(id);
      sprite.visible = visible;
      if (!visible) continue;

      const anchor = sprite.userData.anchor as THREE.Vector3;
      const distance = anchor.distanceTo(camera.position);
      const minHeight = this.style.minWorldHeight * this.controls.sizeMin;
      const maxHeight = this.style.maxWorldHeight * this.controls.sizeMax;
      const worldHeight = THREE.MathUtils.clamp(
        distance
          * this.style.worldPerDistance
          * this.controls.scale
          * this.extentScale,
        Math.min(minHeight, maxHeight),
        Math.max(minHeight, maxHeight),
      );
      const aspect = typeof sprite.userData.aspect === "number"
        ? sprite.userData.aspect
        : 2.2;
      sprite.scale.set(worldHeight * aspect, worldHeight, 1);
      sprite.position.copy(anchor)
        .addScaledVector(this.right, worldHeight * this.style.offsetX * this.controls.offset)
        .addScaledVector(this.up, worldHeight * this.style.offsetY * this.controls.offset);
    }
  }

  getControlPanel(): LayerControlPanel {
    return {
      id: this.getId(),
      label: this.getLabel(),
      controls: CONTROL_SCHEMA,
      values: {
        maxLabels: this.controls.maxLabels,
        scale: this.controls.scale,
        offset: this.controls.offset,
        opacity: this.controls.opacity,
        sizeMin: this.controls.sizeMin,
        sizeMax: this.controls.sizeMax,
        minZoom: this.controls.minZoom,
        maxZoom: this.controls.maxZoom,
        textTrim: this.controls.textTrim,
      },
    };
  }

  setControlValue(controlId: string, value: LayerControlValue): void {
    switch (controlId) {
      case "maxLabels":
        this.controls.maxLabels = clampInt(toNumber(value, this.controls.maxLabels), 1, 48);
        return;
      case "scale":
        this.controls.scale = clamp(toNumber(value, this.controls.scale), 0.3, 4);
        return;
      case "offset":
        this.controls.offset = clamp(toNumber(value, this.controls.offset), 0, 3.5);
        return;
      case "opacity":
        this.controls.opacity = clamp(toNumber(value, this.controls.opacity), 0, 1);
        this.applyOpacity();
        return;
      case "sizeMin":
        this.controls.sizeMin = clamp(toNumber(value, this.controls.sizeMin), 0.1, 8);
        return;
      case "sizeMax":
        this.controls.sizeMax = clamp(toNumber(value, this.controls.sizeMax), 0.1, 16);
        return;
      case "minZoom":
        this.controls.minZoom = clamp(toNumber(value, this.controls.minZoom), 0, 12);
        this.normalizeZoomRange();
        return;
      case "maxZoom":
        this.controls.maxZoom = clamp(toNumber(value, this.controls.maxZoom), 0.1, 40);
        this.normalizeZoomRange();
        return;
      case "textTrim":
        this.controls.textTrim = clampInt(toNumber(value, this.controls.textTrim), 24, 720);
        this.syncSprites();
        return;
      default:
        return;
    }
  }

  resetControls(): void {
    this.controls = { ...DEFAULT_CONTROLS };
    this.normalizeZoomRange();
    this.applyOpacity();
    this.syncSprites();
  }

  dispose(): void {
    for (const sprite of this.sprites.values()) {
      this.group.remove(sprite);
      (sprite.material as THREE.SpriteMaterial).map?.dispose();
      sprite.material.dispose();
    }
    this.sprites.clear();
    super.dispose();
  }

  private syncSprites(): void {
    const next = new Map<string, TextBillboardEntry>();
    for (const entry of this.entries) {
      next.set(entry.id, entry);
    }

    for (const [id, sprite] of this.sprites.entries()) {
      if (!next.has(id)) {
        this.group.remove(sprite);
        (sprite.material as THREE.SpriteMaterial).map?.dispose();
        sprite.material.dispose();
        this.sprites.delete(id);
      }
    }

    for (const entry of this.entries) {
      let sprite = this.sprites.get(entry.id);
      const text = trimText(entry.text, this.controls.textTrim);
      const shouldRebuild = !sprite || sprite.userData.text !== text;
      if (shouldRebuild) {
        if (sprite) {
          this.group.remove(sprite);
          (sprite.material as THREE.SpriteMaterial).map?.dispose();
          sprite.material.dispose();
        }
        sprite = buildSprite(text, this.style);
        this.group.add(sprite);
        this.sprites.set(entry.id, sprite);
      }
      if (!sprite) continue;
      sprite.visible = this.isVisible();
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = this.controls.opacity;
      material.needsUpdate = true;
      const anchor = sprite.userData.anchor as THREE.Vector3;
      anchor.set(entry.x, entry.y, entry.z);
    }
  }

  private applyOpacity(): void {
    for (const sprite of this.sprites.values()) {
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = this.controls.opacity;
      material.needsUpdate = true;
    }
  }

  private setAllVisible(visible: boolean): void {
    for (const sprite of this.sprites.values()) {
      sprite.visible = visible;
    }
  }

  private normalizeZoomRange(): void {
    if (this.controls.maxZoom < this.controls.minZoom) {
      const minZoom = this.controls.maxZoom;
      this.controls.maxZoom = this.controls.minZoom;
      this.controls.minZoom = minZoom;
    }
  }
}

function trimText(text: string, maxChars: number): string {
  const compact = text.trim().replace(/\s+/g, " ");
  if (compact.length <= maxChars) return compact;
  const words = compact.split(" ");
  let trimmed = "";
  for (const word of words) {
    const candidate = trimmed.length > 0 ? `${trimmed} ${word}` : word;
    if (candidate.length > maxChars) break;
    trimmed = candidate;
  }
  if (trimmed.length > 0) return trimmed;
  return compact.slice(0, Math.max(0, maxChars));
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current.length > 0 ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    lines.push(current.length > 0 ? current : word);
    current = current.length > 0 ? word : "";
    if (lines.length >= maxLines) break;
  }
  if (current.length > 0 && lines.length < maxLines) lines.push(current);
  return lines.length > 0 ? lines : [text];
}

function buildSprite(text: string, style: TextBillboardStyle): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));

  ctx.font = style.font;
  const lines = wrapLines(ctx, text, style.maxWidthPx, style.maxLines);
  const textWidth = Math.max(1, ...lines.map((line) => Math.ceil(ctx.measureText(line).width)));
  const width = Math.min(style.maxWidthPx + style.padX * 2, textWidth + style.padX * 2);
  const height = lines.length * style.lineHeight + style.padY * 2;
  const pixelRatio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  canvas.width = Math.max(1, Math.round(width * pixelRatio));
  canvas.height = Math.max(1, Math.round(height * pixelRatio));

  const draw = canvas.getContext("2d");
  if (draw) {
    draw.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    draw.font = style.font;
    draw.fillStyle = style.text;
    draw.shadowColor = "rgba(0, 0, 0, 0.5)";
    draw.shadowBlur = 2;
    draw.textBaseline = "top";
    for (let i = 0; i < lines.length; i++) {
      draw.fillText(lines[i], style.padX, style.padY + i * style.lineHeight);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = style.renderOrder;
  sprite.userData = {
    text,
    aspect: width / height,
    anchor: new THREE.Vector3(0, 0, 0),
  };
  return sprite;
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

function distanceTo(
  entry: Pick<TextBillboardEntry, "x" | "y" | "z">,
  camera: THREE.Vector3,
): number {
  const dx = entry.x - camera.x;
  const dy = entry.y - camera.y;
  const dz = entry.z - camera.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
