"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import { VoxCamera, VoxScene } from "@layoutit/voxcss/react";
import { cn } from "@/lib/cn";
import type { ManifestoProcessData } from "@/lib/manifesto-process";
import { SlopistPhaseBand } from "../SlopistShared";
import { buildLatticeScene, buildVoiceLayers } from "./utils";

type SlopistV25ViewProps = {
  data: ManifestoProcessData;
};

type ProjectionMode = "cubic" | "dimetric";
type MergeMode = false | "2d" | "3d";
type ViewMode = "front" | "strata";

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
        "inline-flex items-center rounded-full px-3 py-1.5 border transition-colors",
        "font-display text-[0.625rem] tracking-[0.1em] uppercase",
        active
          ? "text-app-accent border-app-accent/35 bg-app-accent/10"
          : "text-app-muted border-app-border hover:text-app-accent hover:border-app-accent/25",
      )}
    >
      {children}
    </button>
  );
}

export function SlopistV25View({ data }: SlopistV25ViewProps) {
  const [isMobile, setIsMobile] = useState(false);
  const [projection, setProjection] = useState<ProjectionMode>("cubic");
  const [mergeMode, setMergeMode] = useState<MergeMode>("3d");
  const [viewMode, setViewMode] = useState<ViewMode>("front");
  const [showFinalFaceOnly, setShowFinalFaceOnly] = useState(false);
  const [showResearch, setShowResearch] = useState(true);
  const [showDrafts, setShowDrafts] = useState(true);
  const [showDistilled, setShowDistilled] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [showDeliberation, setShowDeliberation] = useState(true);
  const [showDeadPaths, setShowDeadPaths] = useState(true);

  const voices = useMemo(() => buildVoiceLayers(data), [data]);

  const scene = useMemo(
    () =>
      buildLatticeScene(data, voices, {
        showResearch: showFinalFaceOnly ? false : showResearch,
        showDrafts: showFinalFaceOnly ? false : showDrafts,
        showDistilled: showFinalFaceOnly ? false : showDistilled,
        showFlows: showFinalFaceOnly ? false : showFlows,
        showDeliberation: showFinalFaceOnly ? false : showDeliberation,
        showDeadPaths: showFinalFaceOnly ? false : showDeadPaths,
      }),
    [
      data,
      voices,
      showResearch,
      showDrafts,
      showDistilled,
      showFlows,
      showDeliberation,
      showDeadPaths,
      showFinalFaceOnly,
    ],
  );

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const sync = () => setIsMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const camera =
    viewMode === "front"
      ? isMobile
        ? { zoom: 0.22, rotX: 70, rotY: 90, pan: -4, tilt: 0, perspective: 4500 }
        : { zoom: 0.2, rotX: 68, rotY: 90, pan: -6, tilt: 0, perspective: 6000 }
      : isMobile
        ? { zoom: 0.16, rotX: 74, rotY: 205, pan: -8, tilt: -2, perspective: 3000 }
        : { zoom: 0.13, rotX: 72, rotY: 205, pan: -10, tilt: -2, perspective: 4200 };

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-app-border/60 bg-app-elevated/65 p-6">
        <p className="font-display text-[0.6875rem] tracking-[0.18em] uppercase text-app-subtle">
          v25 · VoxCSS Layered Lattice
        </p>
        <p className="mt-3 font-body text-[0.875rem] leading-relaxed text-app-muted">
          Front face is the final manifesto NxM lattice, proportionally colored by model
          contribution. Behind it sit deliberation, distilled synthesis, draft variants, and research
          strata in one navigable growth-object.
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
                    <Image
                      src={voice.palette.icon}
                      alt={`${voice.model} icon`}
                      width={12}
                      height={12}
                    />
                  </span>
                  <p className="font-display text-[0.625rem] tracking-[0.1em] uppercase text-app-ink">
                    {voice.voice}
                  </p>
                </div>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">{voice.model}</p>
                <p className="mt-1 font-body text-[0.75rem] text-app-muted">
                  Final lattice share {asPercent(contribution)}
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
          <ControlButton active={viewMode === "front"} onClick={() => setViewMode("front")}>
            Front Face
          </ControlButton>
          <ControlButton active={viewMode === "strata"} onClick={() => setViewMode("strata")}>
            Genealogy Angle
          </ControlButton>
          <ControlButton
            active={showFinalFaceOnly}
            onClick={() => setShowFinalFaceOnly((value) => !value)}
          >
            {showFinalFaceOnly ? "Show Full Stack" : "Final Face Only"}
          </ControlButton>
          <ControlButton active={projection === "cubic"} onClick={() => setProjection("cubic")}>
            Cubic
          </ControlButton>
          <ControlButton active={projection === "dimetric"} onClick={() => setProjection("dimetric")}>
            Dimetric
          </ControlButton>
          <ControlButton active={mergeMode === false} onClick={() => setMergeMode(false)}>No Merge</ControlButton>
          <ControlButton active={mergeMode === "2d"} onClick={() => setMergeMode("2d")}>2D Merge</ControlButton>
          <ControlButton active={mergeMode === "3d"} onClick={() => setMergeMode("3d")}>3D Merge</ControlButton>
          <ControlButton active={showResearch} onClick={() => setShowResearch((value) => !value)}>
            {showResearch ? "Hide Research" : "Show Research"}
          </ControlButton>
          <ControlButton active={showDrafts} onClick={() => setShowDrafts((value) => !value)}>
            {showDrafts ? "Hide Drafts" : "Show Drafts"}
          </ControlButton>
          <ControlButton active={showDistilled} onClick={() => setShowDistilled((value) => !value)}>
            {showDistilled ? "Hide Distilled" : "Show Distilled"}
          </ControlButton>
          <ControlButton active={showFlows} onClick={() => setShowFlows((value) => !value)}>
            {showFlows ? "Hide Flows" : "Show Flows"}
          </ControlButton>
          <ControlButton active={showDeliberation} onClick={() => setShowDeliberation((value) => !value)}>
            {showDeliberation ? "Hide Deliberation" : "Show Deliberation"}
          </ControlButton>
          <ControlButton active={showDeadPaths} onClick={() => setShowDeadPaths((value) => !value)}>
            {showDeadPaths ? "Hide Buried" : "Show Buried"}
          </ControlButton>
        </div>

        <div className="mt-5 rounded-xl border border-app-border/60 bg-app-bg/55 p-3 sm:p-4">
          <div className="h-[36rem] min-h-[30rem] overflow-hidden rounded-lg border border-app-border/50 sm:h-[44rem] lg:h-[56rem]">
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
          <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase">
            Front wall: final NxM manifesto lattice
          </span>
          <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase">
            Mid-depth: ballots + distilled synthesis
          </span>
          <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase">
            Back depth: 15 drafts + research strata
          </span>
          <span className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.1em] text-app-muted uppercase">
            drag to reveal buried genealogy
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {data.sectionOrder.map((sectionKey) => {
            const section = data.sections[sectionKey];
            return (
              <span
                key={sectionKey}
                className="rounded-full border border-app-border px-3 py-1 font-display text-[0.625rem] tracking-[0.08em] text-app-subtle uppercase"
              >
                {section.roman} {section.title}
              </span>
            );
          })}
        </div>
      </section>

      <SlopistPhaseBand data={data} compact />
    </div>
  );
}
