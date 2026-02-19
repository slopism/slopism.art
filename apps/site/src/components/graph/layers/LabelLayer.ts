import * as THREE from "three";
import type { GraphCluster } from "../types";
import { COLORS } from "../utils/colors";

/**
 * Layer 5: Cluster label sprites.
 *
 * Canvas-textured sprites positioned at cluster centroids.
 * Labels fade at close zoom (nodes become individually readable).
 * Monospace font (Space Mono) for aesthetic consistency.
 */

const LABEL_SCALE = 1.2;
const LABEL_OPACITY = 0.35;

export class LabelLayer {
  private sprites: THREE.Sprite[] = [];
  private textures: THREE.Texture[] = [];

  constructor(private scene: THREE.Scene) {}

  update(clusters: GraphCluster[]): void {
    this.dispose();

    for (const cluster of clusters) {
      if (!cluster.label) continue;

      const { texture, width, height } = this.createLabelTexture(cluster.label);
      this.textures.push(texture);

      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        opacity: LABEL_OPACITY,
        depthWrite: false,
        sizeAttenuation: true,
      });

      const sprite = new THREE.Sprite(material);
      sprite.position.set(
        cluster.centroidX,
        cluster.centroidY + 2, // slightly above centroid
        cluster.centroidZ,
      );

      // Scale based on canvas texture aspect ratio
      const aspect = width / height;
      sprite.scale.set(LABEL_SCALE * aspect, LABEL_SCALE, 1);
      sprite.renderOrder = 12;

      this.sprites.push(sprite);
      this.scene.add(sprite);
    }
  }

  setVisibility(opacity: number): void {
    for (const sprite of this.sprites) {
      (sprite.material as THREE.SpriteMaterial).opacity = opacity * LABEL_OPACITY;
    }
  }

  dispose(): void {
    for (const sprite of this.sprites) {
      this.scene.remove(sprite);
      (sprite.material as THREE.SpriteMaterial).dispose();
    }
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.sprites = [];
    this.textures = [];
  }

  private createLabelTexture(
    text: string,
  ): { texture: THREE.Texture; width: number; height: number } {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;

    const fontSize = 32;
    const font = `${fontSize}px 'Space Mono', monospace`;
    ctx.font = font;
    const metrics = ctx.measureText(text);
    const textWidth = metrics.width;

    const padding = 16;
    canvas.width = Math.ceil(textWidth + padding * 2);
    canvas.height = Math.ceil(fontSize * 1.4 + padding * 2);

    // Transparent background
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw text in muted gold
    ctx.font = font;
    ctx.fillStyle = `#${COLORS.muted.toString(16).padStart(6, "0")}`;
    ctx.textBaseline = "middle";
    ctx.fillText(text, padding, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;

    return { texture, width: canvas.width, height: canvas.height };
  }
}
