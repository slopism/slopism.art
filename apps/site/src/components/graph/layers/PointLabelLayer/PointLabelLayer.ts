import * as THREE from "three";

type LabelKind = "node" | "cluster";
type LabelStyle = {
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
  bg: string;
  border: string;
  text: string;
};

export type PointLabel = {
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  kind?: LabelKind;
};

const DEFAULT_MAX_LABELS = 8;
const NODE_STYLE: LabelStyle = {
  font: "500 10px 'Space Grotesk', sans-serif",
  maxWidthPx: 150,
  maxLines: 4,
  lineHeight: 12,
  padX: 7,
  padY: 5,
  minWorldHeight: 0.22,
  maxWorldHeight: 0.68,
  worldPerDistance: 0.012,
  offsetX: 0.95,
  offsetY: 0.72,
  renderOrder: 12,
  bg: "rgba(10,10,15,0.30)",
  border: "rgba(31,31,42,0.34)",
  text: "rgba(232,228,220,0.88)",
} as const;

const CLUSTER_STYLE: LabelStyle = {
  font: "600 13px 'Space Mono', monospace",
  maxWidthPx: 220,
  maxLines: 3,
  lineHeight: 15,
  padX: 9,
  padY: 6,
  minWorldHeight: 0.72,
  maxWorldHeight: 2.1,
  worldPerDistance: 0.03,
  offsetX: 0.8,
  offsetY: 0.9,
  renderOrder: 9,
  bg: "rgba(10,10,15,0.5)",
  border: "rgba(31,31,42,0.5)",
  text: "rgba(232,228,220,0.94)",
} as const;

function clampText(text: string): string {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (normalized.length <= 240) return normalized;
  return `${normalized.slice(0, 237)}...`;
}

function ellipsizeToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number,
): string {
  if (ctx.measureText(text).width <= maxWidthPx) return text;
  let result = text;
  while (result.length > 0 && ctx.measureText(`${result}...`).width > maxWidthPx) {
    result = result.slice(0, -1);
  }
  return result.length > 0 ? `${result}...` : "...";
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number,
  maxLines: number,
): string[] {
  const compact = clampText(text);
  if (compact.length === 0) return [""];
  const words = compact.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current.length > 0 ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidthPx) {
      current = candidate;
      continue;
    }

    if (current.length === 0) {
      lines.push(ellipsizeToWidth(ctx, word, maxWidthPx));
    } else {
      lines.push(current);
      current = word;
    }

    if (lines.length >= maxLines) {
      lines[maxLines - 1] = ellipsizeToWidth(ctx, lines[maxLines - 1], maxWidthPx);
      return lines;
    }
  }

  if (current.length > 0 && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  return lines;
}

function getStyle(kind: LabelKind): LabelStyle {
  return kind === "cluster" ? CLUSTER_STYLE : NODE_STYLE;
}

function buildLabelSprite(text: string, kind: LabelKind): THREE.Sprite {
  const style = getStyle(kind);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true }));
  }

  ctx.font = style.font;
  const lines = wrapTextLines(ctx, text, style.maxWidthPx, style.maxLines);
  const measured = lines.map((line) => Math.ceil(ctx.measureText(line).width));
  const maxTextWidth = measured.reduce((a, b) => Math.max(a, b), 1);
  canvas.width = Math.min(
    style.maxWidthPx + style.padX * 2,
    maxTextWidth + style.padX * 2,
  );
  canvas.height = lines.length * style.lineHeight + style.padY * 2;

  const draw = canvas.getContext("2d");
  if (draw) {
    draw.font = style.font;
    draw.fillStyle = style.bg;
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.strokeStyle = style.border;
    draw.lineWidth = 1;
    draw.strokeRect(0.5, 0.5, canvas.width - 1, canvas.height - 1);
    draw.fillStyle = style.text;
    draw.textBaseline = "top";
    for (let i = 0; i < lines.length; i++) {
      draw.fillText(lines[i], style.padX, style.padY + i * style.lineHeight);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });

  const sprite = new THREE.Sprite(material);
  sprite.userData = {
    kind,
    text,
    aspect: canvas.width / canvas.height,
    anchor: new THREE.Vector3(0, 0, 0),
  };
  sprite.renderOrder = style.renderOrder;
  return sprite;
}

export class PointLabelLayer {
  private sprites = new Map<string, THREE.Sprite>();
  private extentScale = 1;
  private visible = false;
  private right = new THREE.Vector3(1, 0, 0);
  private up = new THREE.Vector3(0, 1, 0);
  private nodeScale = 1;
  private clusterScale = 1;
  private maxLabels = DEFAULT_MAX_LABELS;
  private nodeOffsetScale = 1;
  private clusterOffsetScale = 1;
  private labelOpacity = 1;

  constructor(private scene: THREE.Scene) {}

  setScale(extent: number): void {
    this.extentScale = THREE.MathUtils.clamp(extent / 90, 0.7, 2.6);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    for (const sprite of this.sprites.values()) {
      sprite.visible = visible;
    }
  }

  setNodeScale(scale: number): void {
    this.nodeScale = THREE.MathUtils.clamp(scale, 0.4, 3);
  }

  setClusterScale(scale: number): void {
    this.clusterScale = THREE.MathUtils.clamp(scale, 0.4, 3);
  }

  setMaxLabels(maxLabels: number): void {
    this.maxLabels = THREE.MathUtils.clamp(Math.round(maxLabels), 1, 40);
  }

  setNodeOffsetScale(scale: number): void {
    this.nodeOffsetScale = THREE.MathUtils.clamp(scale, 0.2, 3);
  }

  setClusterOffsetScale(scale: number): void {
    this.clusterOffsetScale = THREE.MathUtils.clamp(scale, 0.2, 3);
  }

  setLabelOpacity(opacity: number): void {
    this.labelOpacity = THREE.MathUtils.clamp(opacity, 0.2, 1);
    for (const sprite of this.sprites.values()) {
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = this.labelOpacity;
      material.needsUpdate = true;
    }
  }

  setLabels(labels: PointLabel[]): void {
    const next = labels.slice(0, this.maxLabels);
    const keep = new Set(next.map((l) => l.id));

    for (const [id, sprite] of this.sprites.entries()) {
      if (!keep.has(id)) {
        this.scene.remove(sprite);
        (sprite.material as THREE.SpriteMaterial).map?.dispose();
        sprite.material.dispose();
        this.sprites.delete(id);
      }
    }

    for (const label of next) {
      const kind: LabelKind = label.kind ?? "node";
      let sprite = this.sprites.get(label.id);
      const shouldRebuild = !sprite ||
        sprite.userData.kind !== kind ||
        sprite.userData.text !== label.text;
      if (shouldRebuild) {
        if (sprite) {
          this.scene.remove(sprite);
          (sprite.material as THREE.SpriteMaterial).map?.dispose();
          sprite.material.dispose();
        }
        sprite = buildLabelSprite(label.text, kind);
        this.sprites.set(label.id, sprite);
        this.scene.add(sprite);
      }
      if (!sprite) continue;
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = this.labelOpacity;
      material.needsUpdate = true;
      sprite.visible = this.visible;
      const anchor = sprite.userData.anchor as THREE.Vector3;
      anchor.set(label.x, label.y, label.z);
    }
  }

  updateForCamera(camera: THREE.PerspectiveCamera): void {
    if (!this.visible || this.sprites.size === 0) return;

    this.right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    this.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

    for (const sprite of this.sprites.values()) {
      const style = getStyle(sprite.userData.kind as LabelKind);
      const anchor = sprite.userData.anchor as THREE.Vector3;
      const dist = anchor.distanceTo(camera.position);
      const kind = sprite.userData.kind as LabelKind;
      const styleScale = kind === "cluster" ? this.clusterScale : this.nodeScale;
      const offsetScale = kind === "cluster"
        ? this.clusterOffsetScale
        : this.nodeOffsetScale;
      const worldHeight = THREE.MathUtils.clamp(
        dist
          * style.worldPerDistance
          * styleScale
          * (kind === "cluster" ? this.extentScale : 1),
        style.minWorldHeight,
        style.maxWorldHeight,
      );
      const aspect = typeof sprite.userData.aspect === "number"
        ? sprite.userData.aspect
        : 2.5;
      sprite.scale.set(worldHeight * aspect, worldHeight, 1);
      sprite.position.copy(anchor)
        .addScaledVector(this.right, worldHeight * style.offsetX * offsetScale)
        .addScaledVector(this.up, worldHeight * style.offsetY * offsetScale);
    }
  }

  dispose(): void {
    for (const sprite of this.sprites.values()) {
      this.scene.remove(sprite);
      (sprite.material as THREE.SpriteMaterial).map?.dispose();
      sprite.material.dispose();
    }
    this.sprites.clear();
  }
}
