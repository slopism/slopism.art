"use client";

import { useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import type {
  ChainNodeTelemetry,
  GraphLayerVisibility,
  GraphTelemetry,
} from "../GraphRenderer";
import type {
  LayerControlPanel,
  LayerControlDefinition,
  LayerControlValue,
} from "../controls/layerControls";
import { GRAPH_LAYER_META } from "./layerMeta";
import {
  encodeGraphViewToken,
  type GraphViewSnapshot,
} from "../utils/viewToken";

export type GraphTelemetryDockTab = keyof GraphLayerVisibility;

type GraphTelemetryDockProps = {
  telemetry: GraphTelemetry | null;
  chainId: string;
  chainNodeCount: number;
  nodeTelemetry: ChainNodeTelemetry[];
  layerVisibility: GraphLayerVisibility;
  layerControlPanels: LayerControlPanel[];
  layerControlValues: Record<string, Record<string, LayerControlValue>>;
  activeTab: GraphTelemetryDockTab;
  onTabChange: (tab: GraphTelemetryDockTab) => void;
  onToggleLayer: (layer: keyof GraphLayerVisibility) => void;
  onLayerControlChange: (
    panelId: string,
    controlId: string,
    value: LayerControlValue,
  ) => void;
  onResetPanel: (panelId: string) => void;
  onClose: () => void;
};

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

function format(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "0";
  return value.toFixed(digits);
}

function directionFromAzimuth(azimuthRad: number): string {
  const heading = (toDegrees(azimuthRad) % 360 + 360) % 360;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(heading / 45) % 8];
}

export function GraphTelemetryDock({
  telemetry,
  chainId,
  chainNodeCount,
  nodeTelemetry,
  layerVisibility,
  layerControlPanels,
  layerControlValues,
  activeTab,
  onTabChange,
  onToggleLayer,
  onLayerControlChange,
  onResetPanel,
  onClose,
}: GraphTelemetryDockProps) {
  const [copied, setCopied] = useState(false);

  const nodeLines = nodeTelemetry.map((node) =>
    `#${node.index + 1} ${node.id.slice(0, 8)} d:${format(node.distance, 1)} rel:${format(node.relX, 1)},${format(node.relY, 1)},${format(node.relZ, 1)}`,
  );

  const payload = useMemo(() => {
    if (!telemetry) return null;
    const snapshot: GraphViewSnapshot = {
      camera: telemetry.camera,
      target: telemetry.target,
      fov: telemetry.fov,
      autoRotate: telemetry.autoRotate,
      layerVisibility,
      chainId,
    };
    return encodeGraphViewToken(snapshot);
  }, [chainId, layerVisibility, telemetry]);

  const tabs: Array<{ id: GraphTelemetryDockTab; label: string }> = [
    ...GRAPH_LAYER_META.map((layer) => ({
      id: layer.key,
      label: layer.tab,
    })),
  ];

  const copySnapshot = async () => {
    if (!payload) return;
    await navigator.clipboard.writeText(payload);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const activePanel = layerControlPanels.find((panel) => panel.id === activeTab) ?? null;
  const activeLayerLabel = GRAPH_LAYER_META.find((layer) => layer.key === activeTab)?.label
    ?? activeTab;

  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-[60] md:inset-x-auto md:left-3 md:z-20">
      <div className="pointer-events-auto max-h-[70svh] overflow-y-auto rounded-2xl border border-app-border/70 bg-app-elevated/95 px-3 py-2 text-[10px] text-app-muted backdrop-blur-sm md:bg-app-elevated/70">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="font-mono tracking-[0.2em] uppercase text-app-subtle">
            Graph View
          </span>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 cursor-pointer rounded-full border border-app-border px-2 py-0.5 font-display text-[9px] tracking-[0.14em] uppercase text-app-muted transition-colors hover:border-app-accent-dim hover:text-app-ink"
          >
            close
          </button>
        </div>
        <div className="max-w-[340px] space-y-0.5 font-mono leading-tight">
          {/* <div className="text-app-ink">chain: {chainId}</div> */}
          <div className="text-app-ink">nodes: {chainNodeCount}</div>
          <div className="text-app-ink">
            zoom: {telemetry ? format(telemetry.zoomLevel, 3) : "-"}
          </div>
          <div className="text-app-ink">
            dist: {telemetry ? format(telemetry.distance) : "-"}
          </div>
          <div className="text-app-ink">
            fov: {telemetry ? format(telemetry.fov, 1) : "-"}
          </div>
          <div className="text-app-ink">
            dir: {telemetry ? directionFromAzimuth(telemetry.azimuth) : "-"}
          </div>
          <div className="text-app-ink">
            az/pol: {telemetry
              ? `${format(toDegrees(telemetry.azimuth), 1)} / ${format(toDegrees(telemetry.polar), 1)}`
              : "-"}
          </div>
          <div className="text-app-ink">
            autorot: {telemetry?.autoRotate ? "on" : "off"}
          </div>
          {nodeLines.length > 0 ? (
            <>
              <div className="pt-1 text-app-subtle">rendered nodes:</div>
              {nodeLines.map((line) => (
                <div key={line} className="text-app-ink/95">
                  {line}
                </div>
              ))}
            </>
          ) : (
            <div className="pt-1 text-app-subtle">rendered nodes: none</div>
          )}
          <div className="mt-2 border-t border-app-border/70 pt-2 text-[9px] uppercase tracking-[0.1em] text-app-subtle">
            Layers
          </div>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`w-11 rounded-full border px-1 py-0.5 text-[9px] uppercase tracking-[0.08em] leading-none ${
                  activeTab === tab.id
                    ? "border-app-accent-dim bg-app-accent/20 text-app-ink"
                    : "border-app-border bg-app-bg/70 text-app-muted"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="text-app-subtle">
            layer: {activeLayerLabel}
          </div>
          <div className="grid grid-cols-[60px_1fr] items-center gap-1.5 pt-0.5">
            <span className="text-app-subtle">visible</span>
            <button
              type="button"
              onClick={() => onToggleLayer(activeTab)}
              className={`w-fit rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] ${
                layerVisibility[activeTab]
                  ? "border-app-accent-dim bg-app-accent/20 text-app-ink"
                  : "border-app-border bg-app-bg/70 text-app-muted"
              }`}
            >
              {layerVisibility[activeTab] ? "on" : "off"}
            </button>
          </div>
          {activePanel ? (
            <LayerControlPanelView
              panel={activePanel}
              values={layerControlValues[activePanel.id] ?? activePanel.values}
              onChange={(controlId, value) =>
                onLayerControlChange(activePanel.id, controlId, value)}
              onReset={() => onResetPanel(activePanel.id)}
            />
          ) : (
            <div className="pt-1 text-app-subtle">no controls for this layer yet</div>
          )}
        </div>
        {/* <button
          type="button"
          onClick={copySnapshot}
          className="mt-2 w-full rounded-full border border-app-border bg-app-bg/80 px-2 py-1 font-mono text-[10px] tracking-[0.12em] text-app-ink uppercase transition-colors hover:bg-app-bg"
        >
          {copied ? "copied" : "copy token"}
        </button> */}
      </div>
    </div>
  );
}

type LayerControlPanelViewProps = {
  panel: LayerControlPanel;
  values: Record<string, LayerControlValue>;
  onChange: (controlId: string, value: LayerControlValue) => void;
  onReset: () => void;
};

function LayerControlPanelView({
  panel,
  values,
  onChange,
  onReset,
}: LayerControlPanelViewProps) {
  return (
    <>
      <div className="flex items-center justify-between pt-0.5">
        <div className="text-app-subtle">{panel.label.toLowerCase()} controls</div>
        <button
          type="button"
          onClick={onReset}
          className="rounded-full border border-app-border bg-app-bg/70 px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] text-app-muted"
        >
          reset
        </button>
      </div>
      {panel.controls.map((control) => (
        <LayerControlRow
          key={control.id}
          control={control}
          value={values[control.id] ?? panel.values[control.id]}
          onChange={onChange}
        />
      ))}
    </>
  );
}

type LayerControlRowProps = {
  control: LayerControlDefinition;
  value: LayerControlValue;
  onChange: (controlId: string, value: LayerControlValue) => void;
};

function LayerControlRow({ control, value, onChange }: LayerControlRowProps) {
  if (control.kind === "toggle") {
    const current = Boolean(value);
    return (
      <div className="grid grid-cols-[60px_1fr] items-center gap-1.5 pt-0.5">
        <span className="text-app-subtle">{control.label}</span>
        <button
          type="button"
          onClick={() => onChange(control.id, !current)}
          className={`w-fit rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] ${
            current
              ? "border-app-accent-dim bg-app-accent/20 text-app-ink"
              : "border-app-border bg-app-bg/70 text-app-muted"
          }`}
        >
          {current ? "on" : "off"}
        </button>
      </div>
    );
  }
  if (control.kind === "select") {
    const current = String(value);
    return (
      <div className="grid grid-cols-[60px_1fr] items-center gap-1.5 pt-0.5">
        <span className="text-app-subtle">{control.label}</span>
        <select
          value={current}
          onChange={(event) => onChange(control.id, event.target.value)}
          className="rounded border border-app-border bg-app-bg/70 px-1 py-0.5 text-[10px] text-app-ink"
        >
          {control.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const current = typeof value === "number" ? value : control.min;
  const onSliderChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(control.id, clampNumber(event.target.valueAsNumber, control.min, control.max));
  };

  return (
    <div className="grid grid-cols-[60px_1fr_34px] items-center gap-1.5 pt-0.5">
      <span className="text-app-subtle">{control.label}</span>
      <input
        type="range"
        min={control.min}
        max={control.max}
        step={control.step}
        value={current}
        onChange={onSliderChange}
        className="h-3 w-full accent-app-accent"
      />
      <span className="text-right text-app-ink/90">{format(current, 2)}</span>
    </div>
  );
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
