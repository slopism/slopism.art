export type LayerControlValue = boolean | number | string;

export type LayerControlBase = {
  id: string;
  label: string;
};

export type LayerToggleControl = LayerControlBase & {
  kind: "toggle";
};

export type LayerSliderControl = LayerControlBase & {
  kind: "slider";
  min: number;
  max: number;
  step: number;
};

export type LayerSelectControl = LayerControlBase & {
  kind: "select";
  options: Array<{ label: string; value: string }>;
};

export type LayerControlDefinition =
  | LayerToggleControl
  | LayerSliderControl
  | LayerSelectControl;

export type LayerControlPanel = {
  id: string;
  label: string;
  controls: LayerControlDefinition[];
  values: Record<string, LayerControlValue>;
};
