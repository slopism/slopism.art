"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type {
  VoxCameraProps,
  VoxMergeMode,
  VoxProjection,
  VoxSceneProps,
  VoxVoxel,
} from "./types";

type CameraState = {
  zoom: number;
  rotX: number;
  rotY: number;
  pan: number;
  tilt: number;
  perspective: number;
};

type DragState = {
  active: boolean;
  x: number;
  y: number;
};

type Bounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  span: number;
};

type ProjectedVoxel = {
  x: number;
  y: number;
  depth: number;
  color: string;
  size: number;
  alpha: number;
};

const DEFAULT_CAMERA: CameraState = {
  zoom: 0.12,
  rotX: 68,
  rotY: 95,
  pan: 0,
  tilt: 0,
  perspective: 5600,
};

const CameraContext = createContext<CameraState>(DEFAULT_CAMERA);

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function resolveBounds(voxels: VoxVoxel[], cols: number, rows: number, depth: number): Bounds {
  let minX = 0;
  let maxX = Math.max(0, cols - 1);
  let minY = 0;
  let maxY = Math.max(0, rows - 1);
  let minZ = 0;
  let maxZ = Math.max(0, depth - 1);

  for (const voxel of voxels) {
    minX = Math.min(minX, voxel.x);
    maxX = Math.max(maxX, voxel.x);
    minY = Math.min(minY, voxel.y);
    maxY = Math.max(maxY, voxel.y);
    minZ = Math.min(minZ, voxel.z);
    maxZ = Math.max(maxZ, voxel.z);
  }

  const spanX = Math.max(1, maxX - minX + 1);
  const spanY = Math.max(1, maxY - minY + 1);
  const spanZ = Math.max(1, maxZ - minZ + 1);

  return {
    minX,
    maxX,
    minY,
    maxY,
    minZ,
    maxZ,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    centerZ: (minZ + maxZ) / 2,
    span: Math.max(spanX, spanY, spanZ),
  };
}

function projectVoxel(
  voxel: VoxVoxel,
  bounds: Bounds,
  camera: CameraState,
  projection: VoxProjection,
  mergeVoxels: VoxMergeMode,
  width: number,
  height: number,
): ProjectedVoxel {
  const baseScale = Math.max(0.2, Math.min(width, height) / (bounds.span * 6));
  const zoomScale = clamp(camera.zoom * 28, 0.8, 8);
  const mergeScale = mergeVoxels === "3d" ? 1.3 : mergeVoxels === "2d" ? 1.15 : 1;
  const projectionScale = projection === "dimetric" ? 0.88 : 1;
  const scale = baseScale * zoomScale * projectionScale;

  const localX = voxel.x - bounds.centerX;
  const localY = (voxel.y - bounds.centerY) * (projection === "dimetric" ? 0.82 : 1);
  const localZ = voxel.z - bounds.centerZ;

  const sinY = Math.sin(toRadians(camera.rotY));
  const cosY = Math.cos(toRadians(camera.rotY));
  const rotX = toRadians(camera.rotX - 90);
  const sinX = Math.sin(rotX);
  const cosX = Math.cos(rotX);

  const afterYx = localX * cosY - localZ * sinY;
  const afterYz = localX * sinY + localZ * cosY;
  const afterXy = localY * cosX - afterYz * sinX;
  const afterXz = localY * sinX + afterYz * cosX;

  const perspective = Math.max(800, camera.perspective);
  const perspectiveRatio = perspective / Math.max(1, perspective - afterXz * 42);
  const depthFactor = clamp((afterXz + bounds.span * 0.5) / (bounds.span + 1), 0, 1);

  const x = width / 2 + afterYx * scale * perspectiveRatio + camera.pan * 22;
  const y = height / 2 - afterXy * scale * perspectiveRatio + camera.tilt * 16;

  return {
    x,
    y,
    depth: afterXz,
    color: voxel.color,
    size: clamp(scale * 0.55 * mergeScale * perspectiveRatio, 1, 26),
    alpha: clamp(0.22 + depthFactor * 0.78, 0.15, 1),
  };
}

function drawScene(
  canvas: HTMLCanvasElement,
  voxels: VoxVoxel[],
  rows: number,
  cols: number,
  depth: number,
  camera: CameraState,
  projection: VoxProjection,
  mergeVoxels: VoxMergeMode,
  showFloor: boolean,
  showWalls: boolean,
) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width <= 0 || height <= 0) return;

  const dpr = window.devicePixelRatio || 1;
  const pixelWidth = Math.max(1, Math.floor(width * dpr));
  const pixelHeight = Math.max(1, Math.floor(height * dpr));
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  const context = canvas.getContext("2d");
  if (!context) return;

  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  context.clearRect(0, 0, width, height);

  if (showFloor || showWalls) {
    context.strokeStyle = "rgba(212, 168, 42, 0.15)";
    context.lineWidth = 1;
    context.beginPath();
    if (showFloor) {
      context.moveTo(width * 0.1, height * 0.84);
      context.lineTo(width * 0.9, height * 0.84);
    }
    if (showWalls) {
      context.moveTo(width * 0.1, height * 0.16);
      context.lineTo(width * 0.1, height * 0.84);
      context.moveTo(width * 0.9, height * 0.16);
      context.lineTo(width * 0.9, height * 0.84);
    }
    context.stroke();
  }

  const bounds = resolveBounds(voxels, cols, rows, depth);
  const projected = voxels
    .map((voxel) => projectVoxel(voxel, bounds, camera, projection, mergeVoxels, width, height))
    .sort((a, b) => a.depth - b.depth);

  for (const voxel of projected) {
    const half = voxel.size / 2;
    context.globalAlpha = voxel.alpha * 0.75;
    context.fillStyle = voxel.color;
    context.fillRect(voxel.x - half, voxel.y - half, voxel.size, voxel.size);
    context.globalAlpha = Math.min(1, voxel.alpha);
    context.fillRect(voxel.x - half * 0.45, voxel.y - half * 0.45, voxel.size * 0.45, voxel.size * 0.45);
  }
}

export function VoxCamera({
  children,
  interactive = false,
  zoom = DEFAULT_CAMERA.zoom,
  rotX = DEFAULT_CAMERA.rotX,
  rotY = DEFAULT_CAMERA.rotY,
  pan = DEFAULT_CAMERA.pan,
  tilt = DEFAULT_CAMERA.tilt,
  perspective = DEFAULT_CAMERA.perspective,
}: VoxCameraProps) {
  const [drag, setDrag] = useState<DragState>({ active: false, x: 0, y: 0 });
  const [delta, setDelta] = useState<CameraState>({
    zoom: 1,
    rotX: 0,
    rotY: 0,
    pan: 0,
    tilt: 0,
    perspective: 0,
  });

  const state = useMemo<CameraState>(
    () => ({
      zoom: clamp(zoom * delta.zoom, 0.02, 2.5),
      rotX: rotX + delta.rotX,
      rotY: rotY + delta.rotY,
      pan: pan + delta.pan,
      tilt: tilt + delta.tilt,
      perspective,
    }),
    [delta.pan, delta.rotX, delta.rotY, delta.tilt, delta.zoom, pan, perspective, rotX, rotY, tilt, zoom],
  );

  return (
    <CameraContext.Provider value={state}>
      <div
        className="h-full w-full touch-none select-none"
        onPointerDown={(event) => {
          if (!interactive) return;
          setDrag({ active: true, x: event.clientX, y: event.clientY });
        }}
        onPointerMove={(event) => {
          if (!interactive || !drag.active) return;
          const dx = event.clientX - drag.x;
          const dy = event.clientY - drag.y;
          setDrag({ active: true, x: event.clientX, y: event.clientY });
          setDelta((prev) => ({
            ...prev,
            rotY: prev.rotY + dx * 0.2,
            rotX: prev.rotX + dy * 0.12,
            pan: prev.pan + dx * 0.01,
            tilt: prev.tilt - dy * 0.006,
          }));
        }}
        onPointerUp={() => setDrag({ active: false, x: 0, y: 0 })}
        onPointerCancel={() => setDrag({ active: false, x: 0, y: 0 })}
        onWheel={(event) => {
          if (!interactive) return;
          event.preventDefault();
          const scaleStep = event.deltaY > 0 ? 0.94 : 1.06;
          setDelta((prev) => ({ ...prev, zoom: clamp(prev.zoom * scaleStep, 0.25, 8) }));
        }}
      >
        {children}
      </div>
    </CameraContext.Provider>
  );
}

export function VoxScene({
  voxels = [],
  rows = 1,
  cols = 1,
  depth = 1,
  showFloor = false,
  showWalls = false,
  projection = "cubic",
  mergeVoxels = false,
  className,
}: VoxSceneProps) {
  const camera = useContext(CameraContext);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const redraw = () => {
      drawScene(canvas, voxels, rows, cols, depth, camera, projection, mergeVoxels, showFloor, showWalls);
    };

    redraw();
    const observer = new ResizeObserver(redraw);
    observer.observe(canvas);

    return () => observer.disconnect();
  }, [camera, cols, depth, mergeVoxels, projection, rows, showFloor, showWalls, voxels]);

  return (
    <div className={cn("h-full w-full bg-app-bg/85", className)}>
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}
