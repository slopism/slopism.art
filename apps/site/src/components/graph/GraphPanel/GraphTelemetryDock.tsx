"use client";

import { useMemo, useState } from "react";
import type { ChangeEvent } from "react";
import type {
  ChainNodeTelemetry,
  GraphLayerVisibility,
  GraphTelemetry,
  GraphVolumeLighting,
} from "../GraphRenderer";
import {
  encodeGraphViewToken,
  type GraphViewSnapshot,
} from "../utils/viewToken";

type GraphTelemetryDockProps = {
  telemetry: GraphTelemetry | null;
  chainId: string;
  chainNodeCount: number;
  nodeTelemetry: ChainNodeTelemetry[];
  layerVisibility: GraphLayerVisibility;
  volumeLighting: GraphVolumeLighting;
  onToggleLayer: (layer: keyof GraphLayerVisibility) => void;
  onVolumeLightingChange: (next: Partial<GraphVolumeLighting>) => void;
  onResetVolumeLighting: () => void;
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
  volumeLighting,
  onToggleLayer,
  onVolumeLightingChange,
  onResetVolumeLighting,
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
    return {
      token: encodeGraphViewToken(snapshot),
      nodeTelemetry: nodeTelemetry.map((node) => ({
        id: node.id,
        index: node.index,
        distance: Number(format(node.distance, 3)),
        relX: Number(format(node.relX, 3)),
        relY: Number(format(node.relY, 3)),
        relZ: Number(format(node.relZ, 3)),
      })),
    };
  }, [chainId, chainNodeCount, layerVisibility, nodeTelemetry, telemetry]);

  const copySnapshot = async () => {
    if (!payload) return;
    await navigator.clipboard.writeText(payload.token);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const setLighting = (
    key: "ambient" | "key" | "rim" | "spec",
    min: number,
    max: number,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    onVolumeLightingChange({
      [key]: clampNumber(event.target.valueAsNumber, min, max),
    });
  };

  return (
    <div className="pointer-events-none absolute top-3 left-3 z-20">
      <div className="pointer-events-auto rounded-2xl border border-app-border/70 bg-app-elevated/70 px-3 py-2 text-[10px] text-app-muted backdrop-blur-sm">
        <div className="mb-1 font-mono tracking-[0.2em] uppercase text-app-subtle">
          Graph View
        </div>
        <div className="max-w-[320px] space-y-0.5 font-mono leading-tight">
          <div className="text-app-ink">chain: {chainId}</div>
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
          <div className="pt-1 text-app-subtle">layers:</div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["nebula", "neb"],
                ["chain", "chn"],
                ["detail", "det"],
                ["labels", "lbl"],
                ["nodeTelemetry", "n-tel"],
                ["contour", "ctr"],
                ["topologyTexture", "tex"],
                ["topologyVolume", "vol"],
              ] as const
            ).map(([key, short]) => (
              <button
                key={key}
                type="button"
                onClick={() => onToggleLayer(key)}
                className={`rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] ${
                  layerVisibility[key]
                    ? "border-app-accent-dim bg-app-accent/20 text-app-ink"
                    : "border-app-border bg-app-bg/70 text-app-muted"
                }`}
              >
                {short}
              </button>
            ))}
          </div>
          <div className="pt-1 text-app-subtle">vol lighting:</div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onVolumeLightingChange({ enabled: !volumeLighting.enabled })}
              className={`rounded-full border px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] ${
                volumeLighting.enabled
                  ? "border-app-accent-dim bg-app-accent/20 text-app-ink"
                  : "border-app-border bg-app-bg/70 text-app-muted"
              }`}
            >
              {volumeLighting.enabled ? "lit" : "flat"}
            </button>
            <button
              type="button"
              onClick={onResetVolumeLighting}
              className="rounded-full border border-app-border bg-app-bg/70 px-2 py-0.5 text-[9px] uppercase tracking-[0.1em] text-app-muted"
            >
              reset
            </button>
          </div>
          <LightingSlider
            label="amb"
            value={volumeLighting.ambient}
            min={0}
            max={1.4}
            step={0.01}
            onChange={(event) => setLighting("ambient", 0, 1.4, event)}
          />
          <LightingSlider
            label="key"
            value={volumeLighting.key}
            min={0}
            max={1.4}
            step={0.01}
            onChange={(event) => setLighting("key", 0, 1.4, event)}
          />
          <LightingSlider
            label="rim"
            value={volumeLighting.rim}
            min={0}
            max={0.5}
            step={0.005}
            onChange={(event) => setLighting("rim", 0, 0.5, event)}
          />
          <LightingSlider
            label="spec"
            value={volumeLighting.spec}
            min={0}
            max={2}
            step={0.01}
            onChange={(event) => setLighting("spec", 0, 2, event)}
          />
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
        </div>
        <button
          type="button"
          onClick={copySnapshot}
          className="mt-2 w-full rounded-full border border-app-border bg-app-bg/80 px-2 py-1 font-mono text-[10px] tracking-[0.12em] text-app-ink uppercase transition-colors hover:bg-app-bg"
        >
          {copied ? "copied" : "copy token"}
        </button>
      </div>
    </div>
  );
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

type LightingSliderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

function LightingSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: LightingSliderProps) {
  return (
    <div className="grid grid-cols-[42px_1fr_34px] items-center gap-1.5 pt-0.5">
      <span className="text-app-subtle">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={onChange}
        className="h-3 w-full accent-app-accent"
      />
      <span className="text-right text-app-ink/90">{format(value, 2)}</span>
    </div>
  );
}
