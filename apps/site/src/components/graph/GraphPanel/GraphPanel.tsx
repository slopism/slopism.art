"use client";
import { useEffect, useRef, useCallback, useState } from "react";
import {
  GraphRenderer,
  type GraphFocusWindow,
  type GraphTelemetry,
  type ChainNodeTelemetry,
  type GraphLayerVisibility,
} from "../GraphRenderer";
import { GraphTelemetryDock, type GraphTelemetryDockTab } from "./GraphTelemetryDock";
import { useGraphData } from "../hooks/useGraphData";
import { useChainOverlay } from "../hooks/useChainOverlay";
import { useChainSubstitutions } from "../hooks/useChainSubstitutions";
import { usePointLabels } from "../hooks/usePointLabels";
import { useNodeTexts } from "../hooks/useNodeTexts";
import type { OctreeSectionEdgeSegment } from "../layers/OctreeSectionEdgesLayer";
import { OctreeTraversal } from "../systems/OctreeTraversal";
import type { GraphAreaLabel, OctreeCell, OctreeCellPosition } from "../types";
import type {
  LayerControlPanel,
  LayerControlValue,
} from "../controls/layerControls";
import { sampleCoverageByCells } from "../utils/positionSampling";
import { decodeGraphViewToken } from "../utils/viewToken";
import { useContourTopologyLayer } from "./useContourTopologyLayer";
import { useGraphRuntimePolling } from "./useGraphRuntimePolling";
import {
  getPanelValues,
  readActiveTab,
  readLayerControlValues,
  readLayerVisibility,
  writeActiveTab,
  writeLayerControlValues,
  writeLayerVisibility,
  type LayerControlValueMap,
} from "./graphViewStorage";
import {
  CAMERA_MOVE_THRESHOLD,
  DEFAULT_LAYER_VISIBILITY,
  GraphDebugWindow,
  IDLE_DEBOUNCE_MS,
  LOADING_DEBOUNCE_MS,
  MAX_ANCHOR_POSITIONS,
  MAX_CACHE_CELLS,
  MAX_CONTOUR_POSITIONS,
  MAX_PERSISTENT_POSITIONS,
  MAX_DYNAMIC_POSITIONS,
  MAX_FETCH_PER_TICK,
  OCTREE_SSE_THRESHOLD,
  COARSE_PERSIST_LEVEL,
  MAX_VISIBLE_CELLS,
  TRAVERSAL_INTERVAL,
} from "./config";
import { useSampleChain } from "@/hooks/useSampleChain";
import {
  buildSectionEdgeSegments,
  createSectionNodeKey,
  filterPointsForCutWall,
  selectSectionPoints,
  type CutWallSamplingSettings,
  type SectionEdgeResponse,
  type SectionSamplingSettings,
} from "./sectionSelection";

const SECTION_POINT_LIMIT = 1_200;
const SECTION_EDGE_NODE_LIMIT = 520;
const SECTION_EDGE_LIMIT = 1_800;
const SECTION_EDGE_FETCH_DEBOUNCE_MS = 280;
const SECTION_EDGE_CACHE_LIMIT = 20;
const STELLAR_POSITION_LIMIT = 12_000;
const STELLAR_MAX_CELL_LEVEL = 6;
const DEFAULT_SWAP_HOPS = 1;
const AREA_MACRO_ENTRY_LIMIT = 4;
const AREA_MICRO_ENTRY_LIMIT = 6;
const AREA_CANDIDATE_MULTIPLIER = 12;
const TEXT_BILLBOARD_LAYER_IDS = new Set([
  "chainTextPins",
  "chainTextWhispers",
  "chainTextFull",
  "areaLabelsMacro",
  "areaLabelsMicro",
]);

function normalizeSwapHops(value: LayerControlValue | undefined): number {
  if (typeof value !== "number" || Number.isNaN(value)) return DEFAULT_SWAP_HOPS;
  return Math.max(1, Math.min(3, Math.round(value)));
}

function resolveSwapHops(
  panels: LayerControlPanel[],
  values: LayerControlValueMap,
): number {
  const panel = panels.find((candidate) => candidate.id === "chainSubstitutions");
  if (!panel) return DEFAULT_SWAP_HOPS;
  const panelValues = values[panel.id] ?? panel.values;
  return normalizeSwapHops(panelValues.hopDepth);
}

function normalizeLegacyTextLayerZoomCaps(values: LayerControlValueMap): LayerControlValueMap {
  const next: LayerControlValueMap = {};
  for (const [panelId, panelValues] of Object.entries(values)) {
    const cloned = { ...panelValues };
    if (TEXT_BILLBOARD_LAYER_IDS.has(panelId)) {
      const maxZoom = cloned.maxZoom;
      if (typeof maxZoom === "number" && maxZoom <= 4.01) {
        cloned.maxZoom = 40;
      }
    }
    if (panelId === "chain") {
      const glowSize = cloned.glowSize;
      const edgeOpacity = cloned.edgeOpacity;
      const nodeAlpha = cloned.nodeAlpha;
      const pointScale = cloned.pointScale;
      const isBoostedPreset = (
        typeof glowSize === "number"
        && typeof edgeOpacity === "number"
        && typeof nodeAlpha === "number"
        && typeof pointScale === "number"
        && Math.abs(glowSize - 6.9) < 0.03
        && Math.abs(edgeOpacity - 0.56) < 0.03
        && Math.abs(nodeAlpha - 0.92) < 0.03
        && Math.abs(pointScale - 1.86) < 0.03
      );
      if (isBoostedPreset) {
        cloned.glowSize = 4.8;
        cloned.edgeOpacity = 0.38;
        cloned.nodeAlpha = 0.78;
        cloned.pointScale = 1.14;
      }
    }
    next[panelId] = cloned;
  }
  return next;
}

function mergeSamplePoints(
  primary: OctreeCellPosition[],
  secondary: OctreeCellPosition[],
  limit: number,
): OctreeCellPosition[] {
  if (limit <= 0) return [];
  const byId = new Map<string, OctreeCellPosition>();
  for (const p of secondary) byId.set(p.id, p);
  for (const p of primary) byId.set(p.id, p);
  return Array.from(byId.values()).slice(0, limit);
}

function shortAreaLabel(value: string): string {
  const compact = value.trim().replace(/\s+/g, " ");
  if (!compact) return "Unnamed";
  const words = compact.split(" ").slice(0, 2);
  const label = words.join(" ");
  if (label.length <= 20) return label;
  return `${label.slice(0, 17)}...`;
}

type SpatialPoint = { x: number; y: number; z: number };

function distanceSquared(a: SpatialPoint, b: SpatialPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

function spatialDiagonal(points: SpatialPoint[]): number {
  if (points.length < 2) return 1;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let minZ = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  let maxZ = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    minZ = Math.min(minZ, point.z);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
    maxZ = Math.max(maxZ, point.z);
  }
  const dx = maxX - minX;
  const dy = maxY - minY;
  const dz = maxZ - minZ;
  return Math.max(1, Math.sqrt(dx * dx + dy * dy + dz * dz));
}

function selectDiverseByScore<T>(
  items: T[],
  limit: number,
  pointFor: (item: T) => SpatialPoint,
  scoreFor: (item: T) => number,
): T[] {
  if (limit <= 0 || items.length === 0) return [];
  const pool = items.slice(0, Math.max(limit, limit * AREA_CANDIDATE_MULTIPLIER));
  const scored = pool.map((item) => ({
    item,
    point: pointFor(item),
    score: scoreFor(item),
  }));

  let minScore = Number.POSITIVE_INFINITY;
  let maxScore = Number.NEGATIVE_INFINITY;
  for (const candidate of scored) {
    minScore = Math.min(minScore, candidate.score);
    maxScore = Math.max(maxScore, candidate.score);
  }
  const scoreSpan = Math.max(1e-6, maxScore - minScore);
  const diag = spatialDiagonal(scored.map((candidate) => candidate.point));
  const targetSpacing = Math.max(1, diag / Math.max(1, limit - 1));

  const selected: typeof scored = [];
  while (selected.length < limit && scored.length > 0) {
    let bestIndex = 0;
    let bestRank = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < scored.length; i += 1) {
      const candidate = scored[i];
      const scoreNorm = (candidate.score - minScore) / scoreSpan;
      let spacingNorm = 1;
      if (selected.length > 0) {
        let nearestD2 = Number.POSITIVE_INFINITY;
        for (const chosen of selected) {
          nearestD2 = Math.min(nearestD2, distanceSquared(candidate.point, chosen.point));
        }
        spacingNorm = Math.min(1, Math.sqrt(nearestD2) / targetSpacing);
      }
      const rank = scoreNorm * 0.62 + spacingNorm * 0.38;
      if (rank > bestRank) {
        bestRank = rank;
        bestIndex = i;
      }
    }
    selected.push(scored.splice(bestIndex, 1)[0]);
  }

  return selected.map((candidate) => candidate.item);
}

function sparseAreaScore(area: GraphAreaLabel): number {
  const sparseByCount = 1 / Math.sqrt(area.nodeCount + 1);
  const sparseByDensity = 1 / (1 + Math.max(0, area.density) * 14);
  const stability = 0.55 + 0.45 * Math.min(1, area.nodeCount / 18);
  return (sparseByCount * 0.6 + sparseByDensity * 0.4) * stability;
}

function sparseCellScore(cell: OctreeCell): number {
  const sparseByCount = 1 / Math.sqrt(cell.nodeCount + 1);
  const levelBoost = 1 + Math.min(4, cell.level) * 0.14;
  const spreadBoost = 0.8 + 0.2 * Math.min(1, cell.spread / 220);
  return sparseByCount * levelBoost * spreadBoost;
}

function buildMacroAreaEntries(areas: GraphAreaLabel[]): Array<{
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  weight: number;
}> {
  const candidates = [...areas]
    .sort((a, b) => sparseAreaScore(b) - sparseAreaScore(a));
  const picked = selectDiverseByScore(
    candidates,
    AREA_MACRO_ENTRY_LIMIT,
    (area) => ({ x: area.x, y: area.y, z: area.z }),
    sparseAreaScore,
  );
  return picked.map((area) => ({
      id: `area:${area.id}`,
      text: shortAreaLabel(area.label),
      x: area.x,
      y: area.y,
      z: area.z,
      weight: sparseAreaScore(area) * 1000,
    }));
}

function nearestArea(
  cell: OctreeCell,
  areas: GraphAreaLabel[],
): GraphAreaLabel | null {
  if (areas.length === 0) return null;
  let best = areas[0];
  let bestD2 = Number.POSITIVE_INFINITY;
  for (const area of areas) {
    const dx = cell.centroid.x - area.x;
    const dy = cell.centroid.y - area.y;
    const dz = cell.centroid.z - area.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = area;
    }
  }
  return best;
}

function buildMicroAreaEntries(
  cells: OctreeCell[],
  areas: GraphAreaLabel[],
): Array<{
  id: string;
  text: string;
  x: number;
  y: number;
  z: number;
  weight: number;
}> {
  const candidates = cells
    .filter((cell) => cell.positions.length > 0)
    .sort((a, b) => sparseCellScore(b) - sparseCellScore(a));
  const picked = selectDiverseByScore(
    candidates,
    AREA_MICRO_ENTRY_LIMIT * 2,
    (cell) => cell.centroid,
    sparseCellScore,
  );

  const uniqueAreaPicked: OctreeCell[] = [];
  const repeatedAreaPicked: OctreeCell[] = [];
  const usedAreaIds = new Set<string>();
  for (const cell of picked) {
    const area = nearestArea(cell, areas);
    const areaId = area?.id ?? `cell:${cell.id}`;
    if (!usedAreaIds.has(areaId)) {
      usedAreaIds.add(areaId);
      uniqueAreaPicked.push(cell);
    } else {
      repeatedAreaPicked.push(cell);
    }
  }

  const finalCells = [...uniqueAreaPicked, ...repeatedAreaPicked].slice(0, AREA_MICRO_ENTRY_LIMIT);
  return finalCells.map((cell) => {
    const area = nearestArea(cell, areas);
    const label = area ? shortAreaLabel(area.label) : "Sector";
    return {
      id: `cell:${cell.id}`,
      text: `${label} ${cell.level}`,
      x: cell.centroid.x,
      y: cell.centroid.y,
      z: cell.centroid.z,
      weight: sparseCellScore(cell) * 1000,
    };
  });
}

type GraphPanelProps = {
  showDebugDock?: boolean;
  hoveredChainNodeId?: string | null;
  onHoveredChainNodeChange?: (nodeId: string | null) => void;
  samplingMode?: string;
  focusWindow?: GraphFocusWindow | null;
};

export function GraphPanel({
  showDebugDock = true,
  hoveredChainNodeId = null,
  onHoveredChainNodeChange,
  samplingMode = "random",
  focusWindow = null,
}: GraphPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GraphRenderer | null>(null);
  const cellCacheRef = useRef<Map<string, OctreeCell>>(new Map());
  const rootIdRef = useRef<string | null>(null);
  const pinnedCellIdsRef = useRef<Set<string>>(new Set());
  const anchorPositionsRef = useRef<OctreeCellPosition[]>([]);
  const persistentPositionsRef = useRef<OctreeCellPosition[]>([]);
  const seenAtRef = useRef<Map<string, number>>(new Map());
  const traversalRef = useRef<OctreeTraversal | null>(null);
  const fetchingRef = useRef<Set<string>>(new Set());
  const lastCamRef = useRef({ x: 0, y: 0, z: 0 });
  const traversalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const renderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sectionEdgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sectionEdgeAbortRef = useRef<AbortController | null>(null);
  const sectionEdgeKeyRef = useRef("");
  const sectionEdgeCacheRef = useRef<Map<string, OctreeSectionEdgeSegment[]>>(new Map());
  const octreeAreasRef = useRef<GraphAreaLabel[]>([]);
  const layerVisibilityRef = useRef<GraphLayerVisibility>(DEFAULT_LAYER_VISIBILITY);
  const visibleCellsRef = useRef<OctreeCell[]>([]);
  const visibleVersionRef = useRef(0);
  const lastRenderedVersionRef = useRef(-1);
  const contourRevisionRef = useRef(-1);
  const topologyLoadedRef = useRef(false);
  const preferencesHydratedRef = useRef(false);
  const { root, fetchChild, fetchRootLayers } = useGraphData();
  const { data: sampledChain } = useSampleChain(samplingMode);
  const chainId = sampledChain?.chainId ?? null;
  const chainRef = chainId
    ?? (sampledChain?.nodes[0]?.node.id
      ? `candidate:${sampledChain.nodes[0].node.id.slice(0, 10)}`
      : "candidate");
  const chainNodeCount = sampledChain?.nodes.length ?? 0;
  const overlayNodeIds = sampledChain
    ? sampledChain.nodes.map((entry) => entry.node.id)
    : null;
  const { data: chainOverlay } = useChainOverlay(overlayNodeIds);
  const [swapHopDepth, setSwapHopDepth] = useState(DEFAULT_SWAP_HOPS);
  const { data: chainSubstitutions } = useChainSubstitutions(overlayNodeIds, swapHopDepth);
  const [octreeAreas, setOctreeAreas] = useState<GraphAreaLabel[]>([]);
  const [positionsReady, setPositionsReady] = useState(false);
  const [focusIds, setFocusIds] = useState<string[]>([]);
  const [telemetry, setTelemetry] = useState<GraphTelemetry | null>(null);
  const [chainTelemetry, setChainTelemetry] = useState<ChainNodeTelemetry[]>([]);
  const [layerVisibility, setLayerVisibility] = useState<GraphLayerVisibility>(
    DEFAULT_LAYER_VISIBILITY,
  );
  const [layerControlPanels, setLayerControlPanels] = useState<LayerControlPanel[]>([]);
  const [layerControlValues, setLayerControlValues] = useState<LayerControlValueMap>({});
  const [activeDockTab, setActiveDockTab] = useState<GraphTelemetryDockTab>("nebula");
  const { data: pointLabels } = usePointLabels(focusIds);
  const { data: chainNodeSnippets } = useNodeTexts(
    chainOverlay?.nodeIds ?? overlayNodeIds,
    "snippet",
  );
  const { data: focusNodeTexts } = useNodeTexts(focusIds, "full");
  useContourTopologyLayer({
    contourEnabled: layerVisibility.contour,
    textureEnabled: layerVisibility.topologyTexture,
    volumeEnabled: layerVisibility.topologyVolume,
    dissolveVolumeEnabled: layerVisibility.topologyVolumeDissolve,
    cutVolumeEnabled: layerVisibility.topologyVolumeCut,
    stellarLinksEnabled: layerVisibility.stellarLinks,
    rendererRef,
    topologyLoadedRef,
    contourRevisionRef,
    fetchRootLayers,
  });
  useGraphRuntimePolling({
    rendererRef,
    setFocusIds,
    setTelemetry,
    setChainTelemetry,
  });
  useEffect(() => {
    if (!root) return;
    let cancelled = false;
    void fetchRootLayers(["areas"]).then((layers) => {
      if (cancelled) return;
      const nextAreas = layers.areas ?? [];
      octreeAreasRef.current = nextAreas;
      setOctreeAreas(nextAreas);
    });
    return () => {
      cancelled = true;
    };
  }, [root, fetchRootLayers]);

  const syncLayerControlState = useCallback((renderer: GraphRenderer) => {
    const panels = renderer.getLayerControlPanels();
    setLayerControlPanels(panels);
    setLayerControlValues(getPanelValues(panels));
    return panels;
  }, []);

  const applyLayerControlValues = useCallback(
    (
      renderer: GraphRenderer,
      panels: LayerControlPanel[],
      values: LayerControlValueMap,
    ) => {
      const normalizedValues = normalizeLegacyTextLayerZoomCaps(values);
      setSwapHopDepth(resolveSwapHops(panels, normalizedValues));
      for (const panel of panels) {
        const panelValues = normalizedValues[panel.id] ?? panel.values;
        for (const control of panel.controls) {
          const value = panelValues[control.id] ?? panel.values[control.id];
          renderer.setLayerControlValue(panel.id, control.id, value);
        }
      }
      syncLayerControlState(renderer);
    },
    [syncLayerControlState],
  );

  const onLayerControlChange = useCallback(
    (panelId: string, controlId: string, value: LayerControlValue) => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      if (panelId === "chainSubstitutions" && controlId === "hopDepth") {
        setSwapHopDepth(normalizeSwapHops(value));
      }
      renderer.setLayerControlValue(panelId, controlId, value);
      syncLayerControlState(renderer);
    },
    [syncLayerControlState],
  );

  const onResetPanel = useCallback(
    (panelId: string) => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      renderer.resetLayerControlPanel(panelId);
      const panels = syncLayerControlState(renderer);
      if (panelId === "chainSubstitutions") {
        const panel = panels.find((candidate) => candidate.id === "chainSubstitutions");
        setSwapHopDepth(normalizeSwapHops(panel?.values.hopDepth));
      }
    },
    [syncLayerControlState],
  );

  const onToggleLayer = useCallback((layer: keyof GraphLayerVisibility) => {
    setLayerVisibility((prev) => ({ ...prev, [layer]: !prev[layer] }));
  }, []);

  const updateAreaLayers = useCallback((cells: OctreeCell[]) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const areas = octreeAreasRef.current;
    renderer.setAreaLabelEntries(
      buildMacroAreaEntries(areas),
      buildMicroAreaEntries(cells, areas),
    );
  }, []);

  useEffect(() => {
    updateAreaLayers(visibleCellsRef.current);
  }, [octreeAreas, updateAreaLayers]);

  const requestSectionEdges = useCallback((points: OctreeCellPosition[]) => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (!layerVisibilityRef.current.octreeSectionEdges) {
      renderer.setOctreeSectionEdges([]);
      return;
    }

    const { key, ids } = createSectionNodeKey(points, SECTION_EDGE_NODE_LIMIT);
    if (!key) {
      sectionEdgeKeyRef.current = "";
      renderer.setOctreeSectionEdges([]);
      return;
    }
    if (sectionEdgeKeyRef.current === key) return;
    sectionEdgeKeyRef.current = key;

    const cached = sectionEdgeCacheRef.current.get(key);
    if (cached) {
      renderer.setOctreeSectionEdges(cached);
      return;
    }

    if (sectionEdgeTimerRef.current) {
      clearTimeout(sectionEdgeTimerRef.current);
      sectionEdgeTimerRef.current = null;
    }
    if (sectionEdgeAbortRef.current) {
      sectionEdgeAbortRef.current.abort();
      sectionEdgeAbortRef.current = null;
    }

    sectionEdgeTimerRef.current = setTimeout(() => {
      const ctrl = new AbortController();
      sectionEdgeAbortRef.current = ctrl;
      void fetch("/api/v1/graph/edges", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nodeIds: ids }),
        signal: ctrl.signal,
      })
        .then(async (res) => {
          if (!res.ok) return [];
          return (await res.json()) as SectionEdgeResponse[];
        })
        .then((edges) => {
          if (!layerVisibilityRef.current.octreeSectionEdges) return;
          if (sectionEdgeKeyRef.current !== key) return;
          const segments = buildSectionEdgeSegments(points, edges, SECTION_EDGE_LIMIT);
          sectionEdgeCacheRef.current.set(key, segments);
          if (sectionEdgeCacheRef.current.size > SECTION_EDGE_CACHE_LIMIT) {
            const oldestKey = sectionEdgeCacheRef.current.keys().next().value;
            if (oldestKey) sectionEdgeCacheRef.current.delete(oldestKey);
          }
          rendererRef.current?.setOctreeSectionEdges(segments);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
        })
        .finally(() => {
          if (sectionEdgeAbortRef.current === ctrl) {
            sectionEdgeAbortRef.current = null;
          }
        });
    }, SECTION_EDGE_FETCH_DEBOUNCE_MS);
  }, []);

  const updateSectionLayers = useCallback(
    (
      cells: OctreeCell[],
      camera: { x: number; y: number; z: number },
      pivot: { x: number; y: number; z: number },
    ) => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      const visibility = layerVisibilityRef.current;
      if (!visibility.octreeSectionPoints && !visibility.octreeSectionEdges) {
        renderer.setOctreeSectionPoints([]);
        renderer.setOctreeSectionEdges([]);
        return;
      }
      const zoomLevel = renderer.getTelemetry()?.zoomLevel ?? 1;
      const pointSettings: SectionSamplingSettings = renderer.getSectionPointSamplingSettings();
      const edgeSettings: SectionSamplingSettings = renderer.getSectionEdgeSamplingSettings();
      const cutSettings: CutWallSamplingSettings = renderer.getVolumeCutSelectionSettings();
      const chainPath = renderer.getChainPathForSampling();
      const chainNodes = renderer.getChainNodesForSampling();
      const pointZoom = cutSettings.enabled
        ? Math.max(zoomLevel, pointSettings.startZoom)
        : zoomLevel;
      const edgeZoom = cutSettings.enabled
        ? Math.max(zoomLevel, edgeSettings.startZoom)
        : zoomLevel;
      const pointQuerySettings = cutSettings.enabled
        ? {
          ...pointSettings,
          radiusMul: Math.max(pointSettings.radiusMul, 1.2),
          radiusMin: Math.max(pointSettings.radiusMin, 24),
          frontBias: Math.min(pointSettings.frontBias, -0.9),
        }
        : pointSettings;
      const edgeQuerySettings = cutSettings.enabled
        ? {
          ...edgeSettings,
          radiusMul: Math.max(edgeSettings.radiusMul, 1.35),
          radiusMin: Math.max(edgeSettings.radiusMin, 28),
          frontBias: Math.min(edgeSettings.frontBias, -0.92),
        }
        : edgeSettings;

      const rawSectionPoints = visibility.octreeSectionPoints
        ? selectSectionPoints(
          cells,
          camera,
          pivot,
          SECTION_POINT_LIMIT,
          pointZoom,
          pointQuerySettings,
        )
        : [];
      const sectionPoints = filterPointsForCutWall(
        rawSectionPoints,
        camera,
        chainPath,
        SECTION_POINT_LIMIT,
        cutSettings,
      );
      renderer.setOctreeSectionPoints(sectionPoints);

      const rawEdgePoints = visibility.octreeSectionEdges
        ? selectSectionPoints(
          cells,
          camera,
          pivot,
          SECTION_POINT_LIMIT,
          edgeZoom,
          edgeQuerySettings,
        )
        : [];
      const edgeWallPoints = filterPointsForCutWall(
        rawEdgePoints,
        camera,
        chainPath,
        SECTION_POINT_LIMIT,
        cutSettings,
      );
      const edgeSamplePoints = cutSettings.enabled
        ? mergeSamplePoints(edgeWallPoints, chainNodes, SECTION_POINT_LIMIT)
        : edgeWallPoints;
      requestSectionEdges(edgeSamplePoints);
    },
    [requestSectionEdges],
  );

  const rebuildAnchorPositions = useCallback(() => {
    const cache = cellCacheRef.current;
    const pinnedCells: OctreeCell[] = [];
    for (const id of pinnedCellIdsRef.current) {
      const cell = cache.get(id);
      if (cell && cell.positions.length > 0) pinnedCells.push(cell);
    }
    anchorPositionsRef.current = sampleCoverageByCells(
      pinnedCells,
      MAX_ANCHOR_POSITIONS,
    );
  }, []);

  const rebuildPersistentPositions = useCallback(() => {
    const coarseCells: OctreeCell[] = [];
    for (const cell of cellCacheRef.current.values()) {
      if (cell.level <= COARSE_PERSIST_LEVEL && cell.positions.length > 0) {
        coarseCells.push(cell);
      }
    }
    persistentPositionsRef.current = sampleCoverageByCells(
      coarseCells,
      MAX_PERSISTENT_POSITIONS,
    );
  }, []);

  const buildRenderPositions = useCallback((cells: OctreeCell[]) => {
    const pinnedIds = pinnedCellIdsRef.current;
    const dynamicCells = cells.filter((cell) => !pinnedIds.has(cell.id));
    const dynamicPositions = sampleCoverageByCells(
      dynamicCells,
      MAX_DYNAMIC_POSITIONS,
    );
    const byId = new Map<string, OctreeCellPosition>();
    for (const pos of anchorPositionsRef.current) byId.set(pos.id, pos);
    for (const pos of persistentPositionsRef.current) byId.set(pos.id, pos);
    for (const pos of dynamicPositions) byId.set(pos.id, pos);
    return Array.from(byId.values());
  }, []);
  const buildStellarPositions = useCallback(() => {
    const candidateCells: OctreeCell[] = [];
    for (const cell of cellCacheRef.current.values()) {
      if (cell.level <= STELLAR_MAX_CELL_LEVEL && cell.positions.length > 0) {
        candidateCells.push(cell);
      }
    }
    return sampleCoverageByCells(candidateCells, STELLAR_POSITION_LIMIT);
  }, []);
  const pushPositionsToRenderer = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (visibleVersionRef.current === lastRenderedVersionRef.current) return;
    const cells = visibleCellsRef.current;
    const allPositions = buildRenderPositions(cells);
    const stellarPositions = buildStellarPositions();
    const contourSourceCells: OctreeCell[] = [];
    for (const id of pinnedCellIdsRef.current) {
      const cell = cellCacheRef.current.get(id);
      if (cell && cell.positions.length > 0) {
        contourSourceCells.push(cell);
      }
    }
    const contourPositions = sampleCoverageByCells(
      contourSourceCells.length > 0 ? contourSourceCells : cells,
      MAX_CONTOUR_POSITIONS,
    );
    if (allPositions.length > 0) {
      renderer.setPositions(allPositions);
      renderer.setStellarPositions(
        stellarPositions.length > 0 ? stellarPositions : allPositions,
      );
      const contourRevision = cellCacheRef.current.size;
      if (!topologyLoadedRef.current && contourRevision !== contourRevisionRef.current) {
        renderer.setTopologyShellPositions(contourPositions.length > 0 ? contourPositions : allPositions);
        renderer.setTopologyTexturePositions(
          contourPositions.length > 0 ? contourPositions : allPositions,
        );
        renderer.setTopologyVolumePositions(
          contourPositions.length > 0 ? contourPositions : allPositions,
        );
        contourRevisionRef.current = contourRevision;
      }
      lastRenderedVersionRef.current = visibleVersionRef.current;
      if (!positionsReady) setPositionsReady(true);
    }
  }, [buildRenderPositions, buildStellarPositions, positionsReady]);
  const scheduleRenderUpdate = useCallback(() => {
    if (renderDebounceRef.current) {
      clearTimeout(renderDebounceRef.current);
    }
    const delay = fetchingRef.current.size > 0
      ? LOADING_DEBOUNCE_MS
      : IDLE_DEBOUNCE_MS;
    renderDebounceRef.current = setTimeout(() => {
      pushPositionsToRenderer();
      renderDebounceRef.current = null;
    }, delay);
  }, [pushPositionsToRenderer]);

  const runTraversal = useCallback(() => {
    const renderer = rendererRef.current;
    const traversal = traversalRef.current;
    if (!renderer || !traversal) return;

    const cam = renderer.getCameraPosition();
    const dx = cam.x - lastCamRef.current.x;
    const dy = cam.y - lastCamRef.current.y;
    const dz = cam.z - lastCamRef.current.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < CAMERA_MOVE_THRESHOLD && cellCacheRef.current.size > 1) return;
    lastCamRef.current = cam;

    const frustumTest = renderer.getFrustumTest();
    const pivot = renderer.getOrbitTarget();

    const result = traversal.traverse(
      cellCacheRef.current,
      cam.x, cam.y, cam.z,
      frustumTest,
      pivot.x, pivot.y, pivot.z,
    );
    const prioritizedCells = result.renderCells
      .map((cell) => {
        const px = cell.centroid.x - cam.x;
        const py = cell.centroid.y - cam.y;
        const pz = cell.centroid.z - cam.z;
        const dist = Math.sqrt(px * px + py * py + pz * pz);
        return { cell, dist };
      })
      .sort((a, b) => {
        if (a.dist === b.dist) return b.cell.level - a.cell.level;
        return a.dist - b.dist;
      })
      .slice(0, MAX_VISIBLE_CELLS)
      .map((entry) => entry.cell);

    visibleCellsRef.current = prioritizedCells;
    const now = performance.now();
    for (const cell of prioritizedCells) {
      seenAtRef.current.set(cell.id, now);
    }
    visibleVersionRef.current++;
    scheduleRenderUpdate();
    updateSectionLayers(prioritizedCells, cam, pivot);
    updateAreaLayers(prioritizedCells);

    if (result.fetchIds.length > 0) {
      loadChildren(result.fetchIds.slice(0, MAX_FETCH_PER_TICK));
    }

    pruneCellCache();
  }, [updateSectionLayers, updateAreaLayers]);

  const pruneCellCache = useCallback(() => {
    const cache = cellCacheRef.current;
    if (cache.size <= MAX_CACHE_CELLS) return;
    const rootId = rootIdRef.current;
    const visibleIds = new Set(visibleCellsRef.current.map((c) => c.id));
    const removable = Array.from(cache.keys())
      .filter((id) =>
        id !== rootId &&
        (cache.get(id)?.level ?? Number.MAX_SAFE_INTEGER) > COARSE_PERSIST_LEVEL &&
        !pinnedCellIdsRef.current.has(id) &&
        !visibleIds.has(id) &&
        !fetchingRef.current.has(id),
      )
      .sort((a, b) =>
        (seenAtRef.current.get(a) ?? 0) - (seenAtRef.current.get(b) ?? 0),
      );

    let idx = 0;
    while (cache.size > MAX_CACHE_CELLS && idx < removable.length) {
      const id = removable[idx++];
      cache.delete(id);
      seenAtRef.current.delete(id);
    }
  }, []);

  const loadChildren = useCallback(
    async (ids: string[]) => {
      const newIds = ids.filter((id) =>
        !fetchingRef.current.has(id) && !cellCacheRef.current.has(id),
      );
      if (newIds.length === 0) return;

      for (const id of newIds) {
        fetchingRef.current.add(id);
      }

      const results = await Promise.all(newIds.map((id) => fetchChild(id)));

      let addedAny = false;
      for (let i = 0; i < results.length; i++) {
        const cell = results[i];
        if (cell) {
          cellCacheRef.current.set(cell.id, cell);
          addedAny = true;
        }
        fetchingRef.current.delete(newIds[i]);
      }

      if (addedAny) {
        lastCamRef.current = { x: 0, y: 0, z: 0 };
        rebuildAnchorPositions();
        rebuildPersistentPositions();
      }

      if (fetchingRef.current.size === 0 && addedAny) {
        if (renderDebounceRef.current) {
          clearTimeout(renderDebounceRef.current);
        }
        renderDebounceRef.current = setTimeout(() => {
          runTraversal();
          pushPositionsToRenderer();
          renderDebounceRef.current = null;
        }, IDLE_DEBOUNCE_MS);
      }
    },
    [fetchChild, runTraversal, pushPositionsToRenderer, rebuildAnchorPositions, rebuildPersistentPositions],
  );

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !root) return;

    cellCacheRef.current.set(root.id, root);
    sectionEdgeKeyRef.current = "";
    sectionEdgeCacheRef.current.clear();
    topologyLoadedRef.current = false;
    rootIdRef.current = root.id;
    pinnedCellIdsRef.current = new Set([root.id, ...root.childIds]);
    seenAtRef.current.set(root.id, performance.now());
    renderer.frameBounds(root.centroid, root.spread, root.bounds);
    rebuildAnchorPositions();
    rebuildPersistentPositions();

    visibleCellsRef.current = [root];
    visibleVersionRef.current++;
    updateAreaLayers([root]);
    pushPositionsToRenderer();

    const container = containerRef.current;
    if (!container) return;

    const traversal = new OctreeTraversal(
      container.clientHeight,
      60,
      OCTREE_SSE_THRESHOLD,
    );
    traversalRef.current = traversal;

    lastCamRef.current = { x: 0, y: 0, z: 0 };
    void loadChildren(root.childIds);
    runTraversal();

    traversalTimerRef.current = setInterval(runTraversal, TRAVERSAL_INTERVAL);

    return () => {
      if (traversalTimerRef.current) {
        clearInterval(traversalTimerRef.current);
        traversalTimerRef.current = null;
      }
    };
  }, [root, runTraversal, pushPositionsToRenderer, rebuildAnchorPositions, rebuildPersistentPositions, loadChildren, updateAreaLayers]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new GraphRenderer(container);
    rendererRef.current = renderer;
    renderer.init();
    const persistedLayerVisibility = readLayerVisibility(DEFAULT_LAYER_VISIBILITY);
    const initialVisibility = (
      persistedLayerVisibility.areaLabelsMacro || persistedLayerVisibility.areaLabelsMicro
    )
      ? persistedLayerVisibility
      : { ...persistedLayerVisibility, areaLabelsMacro: true, areaLabelsMicro: true };
    setLayerVisibility(initialVisibility);
    layerVisibilityRef.current = initialVisibility;
    renderer.setLayerVisibility(initialVisibility);
    const panels = renderer.getLayerControlPanels();
    const persistedControlValues = readLayerControlValues(panels);
    applyLayerControlValues(renderer, panels, persistedControlValues);
    setActiveDockTab(readActiveTab("nebula"));
    preferencesHydratedRef.current = true;
    updateAreaLayers(visibleCellsRef.current);

    const globalWindow = window as GraphDebugWindow;
    globalWindow.__graphDebug = {
      applyViewToken: (token: string) => {
        const decoded = decodeGraphViewToken(token);
        if (!decoded) return false;
        return renderer.applyViewSnapshot(decoded);
      },
    };

    const handleResize = () => {
      renderer.resize(container.clientWidth, container.clientHeight);
      traversalRef.current?.updateScreen(container.clientHeight, 60);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (traversalTimerRef.current) {
        clearInterval(traversalTimerRef.current);
        traversalTimerRef.current = null;
      }
      if (renderDebounceRef.current) {
        clearTimeout(renderDebounceRef.current);
      }
      if (sectionEdgeTimerRef.current) {
        clearTimeout(sectionEdgeTimerRef.current);
        sectionEdgeTimerRef.current = null;
      }
      if (sectionEdgeAbortRef.current) {
        sectionEdgeAbortRef.current.abort();
        sectionEdgeAbortRef.current = null;
      }
      renderer.dispose();
      rendererRef.current = null;
      traversalRef.current = null;
      rootIdRef.current = null;
      pinnedCellIdsRef.current.clear();
      anchorPositionsRef.current = [];
      persistentPositionsRef.current = [];
      seenAtRef.current.clear();
      const globalWindow = window as GraphDebugWindow;
      if (globalWindow.__graphDebug) {
        delete globalWindow.__graphDebug;
      }
      preferencesHydratedRef.current = false;
    };
  }, [applyLayerControlValues, updateAreaLayers]);

  useEffect(() => {
    layerVisibilityRef.current = layerVisibility;
    rendererRef.current?.setLayerVisibility(layerVisibility);
    if (!layerVisibility.octreeSectionPoints) {
      rendererRef.current?.setOctreeSectionPoints([]);
    }
    if (!layerVisibility.octreeSectionEdges) {
      if (sectionEdgeTimerRef.current) {
        clearTimeout(sectionEdgeTimerRef.current);
        sectionEdgeTimerRef.current = null;
      }
      if (sectionEdgeAbortRef.current) {
        sectionEdgeAbortRef.current.abort();
        sectionEdgeAbortRef.current = null;
      }
      sectionEdgeKeyRef.current = "";
      rendererRef.current?.setOctreeSectionEdges([]);
    }
    if (layerVisibility.octreeSectionPoints || layerVisibility.octreeSectionEdges) {
      lastCamRef.current = { x: 0, y: 0, z: 0 };
      runTraversal();
    }
    if (!preferencesHydratedRef.current) return;
    writeLayerVisibility(layerVisibility);
  }, [layerVisibility, runTraversal]);

  useEffect(() => {
    if (!preferencesHydratedRef.current) return;
    writeLayerControlValues(layerControlValues);
  }, [layerControlValues]);

  useEffect(() => {
    if (!preferencesHydratedRef.current) return;
    writeActiveTab(activeDockTab);
  }, [activeDockTab]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setFocusWindow(focusWindow);
  }, [focusWindow]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (!chainOverlay || chainOverlay.positions.length < 2) {
      renderer.setChainPositions([], []);
      return;
    }
    if (!positionsReady) return;

    renderer.setChainPositions(chainOverlay.positions, chainOverlay.nodeIds);
  }, [chainOverlay, positionsReady]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setChainSubstitutionOverlay(chainSubstitutions ?? null);
  }, [chainSubstitutions]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (!chainOverlay || chainOverlay.positions.length === 0) {
      renderer.setChainTextEntries([], []);
      return;
    }

    const snippetById = new Map((chainNodeSnippets ?? []).map((entry) => [entry.id, entry]));
    const chainEntries: Array<{
      id: string;
      text: string;
      x: number;
      y: number;
      z: number;
      weight: number;
    }> = [];
    for (let i = 0; i < chainOverlay.nodeIds.length; i++) {
      const id = chainOverlay.nodeIds[i];
      const pos = chainOverlay.positions[i];
      if (!pos) continue;
      const snippet = snippetById.get(id);
      chainEntries.push({
        id: `chain:${id}`,
        text: snippet?.text ?? `Chain ${i + 1}`,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        weight: 3 - i * 0.08,
      });
    }

    const adjacentById = new Map<string, {
      id: string;
      text: string;
      x: number;
      y: number;
      z: number;
      weight: number;
    }>();
    for (const node of chainSubstitutions?.substitutions ?? []) {
      const entry = {
        id: `adj:${node.id}`,
        text: node.text ?? (node.kind === "strict" ? "Strict branch" : "Adjacent"),
        x: node.x,
        y: node.y,
        z: node.z,
        weight: node.score + (node.kind === "strict" ? 2.5 : 0.8),
      };
      const existing = adjacentById.get(entry.id);
      if (!existing || existing.weight < entry.weight) {
        adjacentById.set(entry.id, entry);
      }
    }

    renderer.setChainTextEntries(chainEntries, Array.from(adjacentById.values()));
  }, [chainOverlay, chainSubstitutions, chainNodeSnippets]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const entries = (focusNodeTexts ?? []).map((entry, idx) => ({
      id: `full:${entry.id}`,
      text: entry.text,
      x: entry.x,
      y: entry.y,
      z: entry.z,
      weight: 2 - idx * 0.08,
    }));
    renderer.setChainFullTextEntries(entries);
  }, [focusNodeTexts]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setFocusScope(chainOverlay?.nodeIds ?? overlayNodeIds ?? []);
  }, [overlayNodeIds, chainOverlay]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setFocusLabels(pointLabels ?? []);
  }, [pointLabels]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setHoveredChainNodeId(hoveredChainNodeId);
  }, [hoveredChainNodeId]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    renderer.setHoveredChainNodeChangeHandler(onHoveredChainNodeChange ?? null);
    return () => {
      renderer.setHoveredChainNodeChangeHandler(null);
    };
  }, [onHoveredChainNodeChange]);

  return (
    <div
      className="relative w-full h-full"
      aria-label="Graph visualization"
    >
      <div ref={containerRef} className="w-full h-full" />
      {showDebugDock ? (
        <GraphTelemetryDock
          telemetry={telemetry}
          chainId={chainRef}
          chainNodeCount={chainNodeCount}
          nodeTelemetry={chainTelemetry}
          layerVisibility={layerVisibility}
          layerControlPanels={layerControlPanels}
          layerControlValues={layerControlValues}
          activeTab={activeDockTab}
          onTabChange={setActiveDockTab}
          onToggleLayer={onToggleLayer}
          onLayerControlChange={onLayerControlChange}
          onResetPanel={onResetPanel}
        />
      ) : null}
    </div>
  );
}
