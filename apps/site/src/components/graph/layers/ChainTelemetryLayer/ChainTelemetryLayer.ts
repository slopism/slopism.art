import * as THREE from "three";

type ChainNodeRef = {
  id: string;
  index: number;
  x: number;
  y: number;
  z: number;
};

type VisibleTelemetry = {
  id: string;
  index: number;
  x: number;
  y: number;
  z: number;
  distance: number;
  relX: number;
  relY: number;
  relZ: number;
};

export type ChainNodeTelemetry = {
  id: string;
  index: number;
  distance: number;
  relX: number;
  relY: number;
  relZ: number;
};

const DEFAULT_MAX_TELEMETRY_NODES = 7;

function formatTelemetry(entry: VisibleTelemetry): string {
  const line1 = `#${entry.index + 1} d:${entry.distance.toFixed(1)}`;
  const line2 =
    `rel ${entry.relX.toFixed(1)} ${entry.relY.toFixed(1)} ${entry.relZ.toFixed(1)}`;
  return `${line1}\n${line2}`;
}

export class ChainTelemetryLayer {
  private nodes: ChainNodeRef[] = [];
  private sprites = new Map<string, THREE.Sprite>();
  private lastVisible: ChainNodeTelemetry[] = [];
  private visible = true;
  private right = new THREE.Vector3(1, 0, 0);
  private up = new THREE.Vector3(0, 1, 0);
  private worldPos = new THREE.Vector3();
  private ndc = new THREE.Vector3();
  private camSpace = new THREE.Vector3();
  private textScale = 1;
  private maxTelemetryNodes = DEFAULT_MAX_TELEMETRY_NODES;
  private labelOpacity = 1;

  constructor(private scene: THREE.Scene) {}

  setChainNodes(nodes: ChainNodeRef[]): void {
    this.nodes = nodes;
  }

  getVisibleTelemetry(): ChainNodeTelemetry[] {
    return this.lastVisible;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) {
      this.removeUnused(new Set());
      this.lastVisible = [];
    }
  }

  setTextScale(scale: number): void {
    this.textScale = THREE.MathUtils.clamp(scale, 0.4, 3);
  }

  setMaxTelemetryNodes(maxNodes: number): void {
    this.maxTelemetryNodes = THREE.MathUtils.clamp(Math.round(maxNodes), 1, 24);
  }

  setLabelOpacity(opacity: number): void {
    this.labelOpacity = THREE.MathUtils.clamp(opacity, 0.2, 1);
    for (const sprite of this.sprites.values()) {
      const material = sprite.material as THREE.SpriteMaterial;
      material.opacity = this.labelOpacity;
      material.needsUpdate = true;
    }
  }

  update(camera: THREE.PerspectiveCamera): void {
    if (!this.visible) {
      this.removeUnused(new Set());
      this.lastVisible = [];
      return;
    }
    if (this.nodes.length === 0) {
      this.removeUnused(new Set());
      return;
    }

    this.right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    this.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

    const visible = this.nodes
      .map((node) => {
        this.worldPos.set(node.x, node.y, node.z);
        this.ndc.copy(this.worldPos).project(camera);
        if (
          this.ndc.z < -1 || this.ndc.z > 1 ||
          this.ndc.x < -1 || this.ndc.x > 1 ||
          this.ndc.y < -1 || this.ndc.y > 1
        ) {
          return null;
        }
        this.camSpace.copy(this.worldPos).applyMatrix4(camera.matrixWorldInverse);
        const relZ = -this.camSpace.z;
        if (relZ <= 0) return null;
        const distance = this.worldPos.distanceTo(camera.position);
        return {
          id: node.id,
          index: node.index,
          x: node.x,
          y: node.y,
          z: node.z,
          distance,
          relX: this.camSpace.x,
          relY: this.camSpace.y,
          relZ,
        };
      })
      .filter((entry): entry is VisibleTelemetry => Boolean(entry))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, this.maxTelemetryNodes);
    this.lastVisible = visible.map((entry) => ({
      id: entry.id,
      index: entry.index,
      distance: entry.distance,
      relX: entry.relX,
      relY: entry.relY,
      relZ: entry.relZ,
    }));

    const keep = new Set(visible.map((entry) => entry.id));
    this.removeUnused(keep);

    for (const entry of visible) {
      const text = formatTelemetry(entry);
      let sprite = this.sprites.get(entry.id);
      if (!sprite) {
        sprite = this.createSprite(text);
        this.sprites.set(entry.id, sprite);
        this.scene.add(sprite);
      } else if (sprite.userData.text !== text) {
        this.updateSpriteTexture(sprite, text);
      }

      const height = THREE.MathUtils.clamp(
        entry.distance * 0.05 * this.textScale,
        1.2,
        40,
      );
      const aspect = typeof sprite.userData.aspect === "number"
        ? sprite.userData.aspect
        : 3.0;
      sprite.scale.set(height * aspect, height, 1);
      sprite.position.set(entry.x, entry.y, entry.z)
        .addScaledVector(this.right, height * 0.65)
        .addScaledVector(this.up, height * 0.52);
      sprite.visible = true;
    }
  }

  private removeUnused(keep: Set<string>): void {
    for (const [id, sprite] of this.sprites.entries()) {
      if (keep.has(id)) continue;
      this.scene.remove(sprite);
      (sprite.material as THREE.SpriteMaterial).map?.dispose();
      sprite.material.dispose();
      this.sprites.delete(id);
    }
  }

  private createSprite(text: string): THREE.Sprite {
    const material = new THREE.SpriteMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      opacity: this.labelOpacity,
    });
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 13;
    this.updateSpriteTexture(sprite, text);
    return sprite;
  }

  private updateSpriteTexture(sprite: THREE.Sprite, text: string): void {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const lines = text.split("\n");
    const font = "500 13px 'Space Mono', monospace";
    const lineHeight = 14;
    const padX = 7;
    const padY = 6;
    ctx.font = font;
    const widths = lines.map((line) => Math.ceil(ctx.measureText(line).width));
    const maxTextWidth = widths.reduce((a, b) => Math.max(a, b), 1);

    canvas.width = maxTextWidth + padX * 2;
    canvas.height = lines.length * lineHeight + padY * 2;

    const draw = canvas.getContext("2d");
    if (!draw) return;
    draw.font = font;
    draw.fillStyle = "rgba(10,10,15,0.56)";
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.strokeStyle = "rgba(31,31,42,0.55)";
    draw.lineWidth = 1;
    draw.strokeRect(0.5, 0.5, canvas.width - 1, canvas.height - 1);
    draw.fillStyle = "rgba(232,228,220,0.95)";
    draw.textBaseline = "top";
    for (let i = 0; i < lines.length; i++) {
      draw.fillText(lines[i], padX, padY + i * lineHeight);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    const material = sprite.material as THREE.SpriteMaterial;
    material.map?.dispose();
    material.map = texture;
    material.needsUpdate = true;

    sprite.userData.text = text;
    sprite.userData.aspect = canvas.width / canvas.height;
  }

  dispose(): void {
    for (const sprite of this.sprites.values()) {
      this.scene.remove(sprite);
      (sprite.material as THREE.SpriteMaterial).map?.dispose();
      sprite.material.dispose();
    }
    this.sprites.clear();
    this.nodes = [];
    this.lastVisible = [];
  }
}
