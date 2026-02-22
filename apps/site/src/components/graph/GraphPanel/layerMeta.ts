import type { GraphLayerVisibility } from "../GraphRenderer";

export const GRAPH_LAYER_META: Array<{
  key: keyof GraphLayerVisibility;
  label: string;
  tab: string;
}> = [
  { key: "nebula", label: "Nebula", tab: "NEB" },
  { key: "chain", label: "Chain", tab: "CHN" },
  { key: "detail", label: "Detail", tab: "DET" },
  { key: "labels", label: "Labels", tab: "LBL" },
  { key: "nodeTelemetry", label: "Node Telemetry", tab: "NTEL" },
  { key: "contour", label: "Contour", tab: "CTR" },
  { key: "topologyTexture", label: "Topology Texture", tab: "TTX" },
  { key: "topologyVolume", label: "Topology Volume", tab: "TVOL" },
  { key: "topologyVolumeDissolve", label: "Topology Volume Dissolve", tab: "TDIS" },
  { key: "topologyVolumeCut", label: "Topology Volume Cut", tab: "VCUT" },
  { key: "chainCutaway", label: "Chain Cutaway", tab: "CUT" },
  { key: "chainSubstitutions", label: "Chain Substitutions", tab: "SWAP" },
  { key: "octreeSectionPoints", label: "Section Points", tab: "SNP" },
  { key: "octreeSectionEdges", label: "Section Edges", tab: "SNE" },
  { key: "stellarNodes", label: "Stellar Nodes", tab: "STN" },
  { key: "stellarLinks", label: "Stellar Links", tab: "STL" },
];

export const GRAPH_LAYER_KEYS: Array<keyof GraphLayerVisibility> =
  GRAPH_LAYER_META.map((entry) => entry.key);
