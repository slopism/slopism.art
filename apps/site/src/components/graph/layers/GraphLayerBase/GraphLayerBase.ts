import * as THREE from "three";
import type { LayerControlPanel, LayerControlValue } from "../../controls/layerControls";

export abstract class GraphLayerBase {
  protected readonly group = new THREE.Group();
  private visible = false;
  private readonly id: string;
  private readonly label: string;

  protected constructor(
    protected readonly scene: THREE.Scene,
    config: { id: string; label: string },
  ) {
    this.id = config.id;
    this.label = config.label;
    this.group.visible = this.visible;
    this.scene.add(this.group);
  }

  getId(): string {
    return this.id;
  }

  getLabel(): string {
    return this.label;
  }

  getControlPanel(): LayerControlPanel | null {
    return null;
  }

  setControlValue(_controlId: string, _value: LayerControlValue): void {
    // optional per-layer override
  }

  resetControls(): void {
    // optional per-layer override
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.group.visible = visible;
  }

  protected isVisible(): boolean {
    return this.visible;
  }

  dispose(): void {
    this.scene.remove(this.group);
  }
}
