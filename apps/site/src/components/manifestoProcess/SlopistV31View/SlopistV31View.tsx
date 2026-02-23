"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import { VoxCamera, VoxScene } from "@layoutit/voxcss/react";
import { cn } from "@/lib/cn";
import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand } from "../SlopistShared";
import { buildSectionLayout } from "./geometry";
import { buildV31Scene, buildV31Voices } from "./utils";

type SlopistV31ViewProps = {
  data: ManifestoProcessData;
};

type ProjectionMode = "cubic" | "dimetric";
type MergeMode = false | "2d" | "3d";
type ViewMode = "front" | "topology" | "genealogy";

const STAGE_NOTES = [
  "front: segmented final manifesto lattice",
  "winners: per-section selected synthesis",
  "candidates: 40 candidate lattices (5 per section)",
  "cluster stages: research · drafts · model finals · converted · blind · synthesis",
  "branch strands: visible merge and filtration paths",
  "dead path branch: discarded material kept as visible archive",
] as const;

function asPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function ControlButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center rounded-full border px-3 py-1.5 transition-colors",
        "font-display text-[0.625rem] tracking-[0.1em] uppercase",
        active
          ? "border-app-accent/35 bg-app-accent/10 text-app-accent"
          : "border-app-border text-app-muted hover:border-app-accent/25 hover:text-app-accent",
      )}
    >
      {children}
    </button>
  );
}

export function SlopistV31View({ data }: SlopistV31ViewProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [projection, setProjection] = useState<ProjectionMode>("cubic");
  const [mergeMode, setMergeMode] = useState<MergeMode>("3d");
  const [viewMode, setViewMode] = useState<ViewMode>("topology");
  const [showPipeline, setShowPipeline] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [showDeadPaths, setShowDeadPaths] = useState(false);
  const [showStageRings, setShowStageRings] = useState(true);

  const voices = useMemo(() => buildV31Voices(data), [data]);

  const scene = useMemo(
    () =>
      buildV31Scene(data, voices, {
        showPipeline,
        showFlows,
        showDeadPaths,
        showStageRings,
      }),
    [data, voices, showPipeline, showFlows, showDeadPaths, showStageRings],
  );

  const sections = useMemo(() => buildSectionLayout(data), [data]);
  const totalSectionWidth = useMemo(
    () => sections.reduce((acc, section) => acc + section.width, 0) || 1,
    [sections],
  );

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const sync = () => setIsMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const camera =
    viewMode === "front" || !showPipeline
      ? isMobile
        ? { zoom: 0.13, rotX: 66, rotY: 96, pan: -4, tilt: 0, perspective: 5600 }
        : { zoom: 0.11, rotX: 64, rotY: 96, pan: -6, tilt: 0, perspective: 7600 }
      : viewMode === "topology"
        ? isMobile
          ? { zoom: 0.1, rotX: 62, rotY: 156, pan: -9, tilt: -2, perspective: 4300 }
          : { zoom: 0.09, rotX: 58, rotY: 152, pan: -11, tilt: -3, perspective: 6200 }
        : isMobile
          ? { zoom: 0.1, rotX: 74, rotY: 214, pan: -9, tilt: -2, perspective: 4200 }
          : { zoom: 0.09, rotX: 72, rotY: 210, pan: -12, tilt: -4, perspective: 6000 };

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v31 · VoxCSS Cluster Lattice Graph
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Process artifacts are rendered as explicit lattice clusters with branch strands. From the
          front, the final manifesto appears as one sectioned face. Rotate and the buried genealogy
          opens: five model clusters, three drafts per model, distillation, conversion, blind
          analysis, synthesis, ballots, winners, and dead paths.
        </p>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Voice Identity
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {voices.map((voice) => {
            const contribution = scene.contributionByVoice[voice.voice] ?? 0;
            return (
              <article
                key={voice.voice}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-app-border/60 bg-app-bg/65">
                    <Image src={voice.palette.icon} alt={`${voice.model} icon`} width={12} height={12} />
                  </span>
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                    {voice.voice}
                  </p>
                </div>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">{voice.model}</p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  Final face share {asPercent(contribution)}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
            Final Section Slices
          </p>
          <p className="font-body text-[0.75rem] text-app-muted">
            Final face keeps each section separated with visible boundaries and winner markers.
          </p>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {sections.map((section) => {
            const sectionMeta = data.sections[section.key];
            const winner = sectionMeta.selectedSynthesis;
            const widthShare = section.width / totalSectionWidth;
            return (
              <article
                key={section.key}
                className="rounded-xl border border-app-border/60 bg-app-bg/45 px-3 py-2"
              >
                <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                  {sectionMeta.roman} {sectionMeta.title}
                </p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  Width {asPercent(widthShare)} · winner {winner?.voice ?? "curated"}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          Scene Controls
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <ControlButton active={viewMode === "front"} onClick={() => setViewMode("front")}>Front Face</ControlButton>
          <ControlButton active={viewMode === "topology"} onClick={() => setViewMode("topology")}>Cluster Topology</ControlButton>
          <ControlButton active={viewMode === "genealogy"} onClick={() => setViewMode("genealogy")}>Genealogy Cut</ControlButton>
          <ControlButton active={showPipeline} onClick={() => setShowPipeline((value) => !value)}>
            {showPipeline ? "Final + Pipeline" : "Final Only"}
          </ControlButton>
          <ControlButton active={showFlows} onClick={() => setShowFlows((value) => !value)}>
            {showFlows ? "Hide Strands" : "Show Strands"}
          </ControlButton>
          <ControlButton active={showStageRings} onClick={() => setShowStageRings((value) => !value)}>
            {showStageRings ? "Hide Rings" : "Show Rings"}
          </ControlButton>
          <ControlButton active={showDeadPaths} onClick={() => setShowDeadPaths((value) => !value)}>
            {showDeadPaths ? "Hide Buried" : "Show Buried"}
          </ControlButton>
          <ControlButton active={projection === "cubic"} onClick={() => setProjection("cubic")}>Cubic</ControlButton>
          <ControlButton active={projection === "dimetric"} onClick={() => setProjection("dimetric")}>Dimetric</ControlButton>
          <ControlButton active={mergeMode === "3d"} onClick={() => setMergeMode("3d")}>3D Merge</ControlButton>
          <ControlButton active={mergeMode === "2d"} onClick={() => setMergeMode("2d")}>2D Merge</ControlButton>
          <ControlButton active={mergeMode === false} onClick={() => setMergeMode(false)}>No Merge</ControlButton>
        </div>

        <div className="mt-5 rounded-xl border border-app-border/60 bg-app-bg/55 p-3 sm:p-4">
          <div className="h-[36rem] min-h-[30rem] overflow-hidden rounded-lg border border-app-border/50 sm:h-[50rem] lg:h-[62rem]">
            <VoxCamera
              interactive
              zoom={camera.zoom}
              rotX={camera.rotX}
              rotY={camera.rotY}
              pan={camera.pan}
              tilt={camera.tilt}
              perspective={camera.perspective}
            >
              <VoxScene
                voxels={scene.voxels}
                rows={scene.rows}
                cols={scene.cols}
                depth={scene.depth}
                showFloor={false}
                showWalls={false}
                projection={projection}
                mergeVoxels={mergeMode}
              />
            </VoxCamera>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {STAGE_NOTES.map((note) => (
            <span
              key={note}
              className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase"
            >
              {note}
            </span>
          ))}
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
