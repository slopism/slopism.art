import type { GraphLayerVisibility } from "../GraphRenderer";
import type { LayerControlPanel, LayerControlValue } from "../controls/layerControls";
import type { GraphTelemetryDockTab } from "./GraphTelemetryDock";
import { GRAPH_LAYER_KEYS } from "./layerMeta";

const STORAGE_KEYS = {
  layerVisibility: "graph.debug.layerVisibility",
  layerControls: "graph.debug.layerControls",
  activeTab: "graph.debug.activeTab",
} as const;

export type LayerControlValueMap = Record<string, Record<string, LayerControlValue>>;

export function readLayerVisibility(
  fallback: GraphLayerVisibility,
): GraphLayerVisibility {
  const raw = readJSON<unknown>(STORAGE_KEYS.layerVisibility);
  if (!raw || typeof raw !== "object") return fallback;
  const input = raw as Record<string, unknown>;
  const next = { ...fallback };
  for (const key of GRAPH_LAYER_KEYS) {
    if (typeof input[key] === "boolean") {
      next[key] = input[key];
    }
  }
  return next;
}

export function writeLayerVisibility(
  visibility: GraphLayerVisibility,
): void {
  writeJSON(STORAGE_KEYS.layerVisibility, visibility);
}

export function readLayerControlValues(
  panels: LayerControlPanel[],
): LayerControlValueMap {
  const raw = readJSON<unknown>(STORAGE_KEYS.layerControls);
  return sanitizeLayerControlValues(panels, raw);
}

export function writeLayerControlValues(values: LayerControlValueMap): void {
  writeJSON(STORAGE_KEYS.layerControls, values);
}

export function readActiveTab(
  fallback: GraphTelemetryDockTab = "topologyVolume",
): GraphTelemetryDockTab {
  const raw = readJSON<unknown>(STORAGE_KEYS.activeTab);
  if (typeof raw !== "string") return fallback;
  if (GRAPH_LAYER_KEYS.includes(raw as keyof GraphLayerVisibility)) {
    return raw as GraphTelemetryDockTab;
  }
  return fallback;
}

export function writeActiveTab(tab: GraphTelemetryDockTab): void {
  writeJSON(STORAGE_KEYS.activeTab, tab);
}

export function getPanelValues(
  panels: LayerControlPanel[],
): LayerControlValueMap {
  const values: LayerControlValueMap = {};
  for (const panel of panels) {
    values[panel.id] = { ...panel.values };
  }
  return values;
}

function sanitizeLayerControlValues(
  panels: LayerControlPanel[],
  raw: unknown,
): LayerControlValueMap {
  const root = raw && typeof raw === "object"
    ? (raw as Record<string, unknown>)
    : {};
  const values: LayerControlValueMap = {};

  for (const panel of panels) {
    const panelRaw = root[panel.id];
    const input = panelRaw && typeof panelRaw === "object"
      ? (panelRaw as Record<string, unknown>)
      : {};
    const resolved: Record<string, LayerControlValue> = { ...panel.values };
    for (const control of panel.controls) {
      const candidate = input[control.id];
      if (control.kind === "toggle") {
        if (typeof candidate === "boolean") resolved[control.id] = candidate;
        continue;
      }
      if (control.kind === "slider") {
        if (typeof candidate === "number" && Number.isFinite(candidate)) {
          resolved[control.id] = clamp(candidate, control.min, control.max);
        }
        continue;
      }
      if (
        control.kind === "select"
        && typeof candidate === "string"
        && control.options.some((option) => option.value === candidate)
      ) {
        resolved[control.id] = candidate;
      }
    }
    values[panel.id] = resolved;
  }

  return values;
}

function readJSON<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJSON(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // no-op when storage is unavailable
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
