import type { GraphLayerVisibility } from "../GraphRenderer";

export const GRAPH_LAYER_META: Array<{
  key: keyof GraphLayerVisibility;
  label: string;
  tab: string;
}> = [
  // { key: "nebula", label: "Nebula", tab: "NEB" },
  // { key: "detail", label: "Detail", tab: "DET" },
  // { key: "labels", label: "Labels", tab: "LBL" },
  // { key: "nodeTelemetry", label: "Node Telemetry", tab: "NTEL" },
  // { key: "topologyVolume", label: "Topology Volume", tab: "TVOL" },
  // { key: "topologyVolumeDissolve", label: "Topology Volume Dissolve", tab: "TDIS" },
  // { key: "topologyVolumeCut", label: "Topology Volume Cut", tab: "VCUT" },
  // { key: "chainCutaway", label: "Chain Cutaway", tab: "CUT" },
  // { key: "chainSubstitutions", label: "Chain Substitutions", tab: "SWAP" },
  // { key: "chainTextPins", label: "Chain Text Pins", tab: "CTP" },
  // { key: "chainTextWhispers", label: "Adjacent Whispers", tab: "CTW" },
  // { key: "chainTextFull", label: "Node Full Text", tab: "CTF" },
  // { key: "areaLabelsMacro", label: "Area Labels Macro", tab: "ALM" },
  // { key: "areaLabelsMicro", label: "Area Labels Micro", tab: "ALN" },
  // { key: "octreeSectionPoints", label: "Section Points", tab: "SNP" },
  // { key: "octreeSectionEdges", label: "Section Edges", tab: "SNE" },
  { key: "chain", label: "Chain", tab: "CHN" },
  { key: "stellarNodes", label: "Stellar Nodes", tab: "STN" },
  { key: "stellarLinks", label: "Stellar Links", tab: "STL" },
  { key: "contour", label: "Contour", tab: "CTR" },
  { key: "topologyTexture", label: "Topology Texture", tab: "TTX" },
];

export const GRAPH_LAYER_KEYS: Array<keyof GraphLayerVisibility> =
  GRAPH_LAYER_META.map((entry) => entry.key);
