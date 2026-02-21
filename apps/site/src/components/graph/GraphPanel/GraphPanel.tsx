"use client";

import { useEffect, useRef, useCallback, useState } from "react";
import { GraphRenderer } from "../GraphRenderer";

import { useGraphData } from "../hooks/useGraphData";
import { useChainOverlay } from "../hooks/useChainOverlay";
import { OctreeTraversal } from "../systems/OctreeTraversal";
import type { OctreeCell, OctreeCellPosition } from "../types";
import { useSampleChain } from "@/hooks/useSampleChain";

/** How often to re-check camera for traversal (ms). */
const TRAVERSAL_INTERVAL = 500;
/** Minimum camera movement to trigger re-traversal. */
const CAMERA_MOVE_THRESHOLD = 5;
/** Debounce while fetches are in-flight. */
const LOADING_DEBOUNCE_MS = 2000;
/** Debounce when loading has settled. */
const IDLE_DEBOUNCE_MS = 200;

/**
 * Thin React wrapper for the Three.js graph renderer.
 *
 * V2: No edge fetching. Traversal feeds positions to the nebula layer
 * (built once) and stores them for the detail layer (camera-driven).
 */
export function GraphPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GraphRenderer | null>(null);
  const cellCacheRef = useRef<Map<string, OctreeCell>>(new Map());
  const traversalRef = useRef<OctreeTraversal | null>(null);
  const fetchingRef = useRef<Set<string>>(new Set());
  const massBuiltRef = useRef(false);
  const lastCamRef = useRef({ x: 0, y: 0, z: 0 });
  const traversalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const renderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const visibleCellsRef = useRef<OctreeCell[]>([]);
  const visibleVersionRef = useRef(0);
  const lastRenderedVersionRef = useRef(-1);

  const { root, fetchChild } = useGraphData();
  const { data: sampledChain } = useSampleChain("random");
  const overlayNodeIds = sampledChain
    ? sampledChain.nodes.map((entry) => entry.node.id)
    : null;
  const { data: chainOverlay } = useChainOverlay(overlayNodeIds);
  const [positionsReady, setPositionsReady] = useState(false);

  /** Push visible cells' positions to the renderer. */
  const pushPositionsToRenderer = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (visibleVersionRef.current === lastRenderedVersionRef.current) return;

    const cells = visibleCellsRef.current;
    const allPositions: OctreeCellPosition[] = [];
    for (const cell of cells) {
      for (const pos of cell.positions) {
        allPositions.push(pos);
      }
    }

    if (allPositions.length > 0) {
      renderer.setPositions(allPositions);
      lastRenderedVersionRef.current = visibleVersionRef.current;
      if (!positionsReady) setPositionsReady(true);
    }
  }, []);

  /** Schedule a debounced position push. */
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

  /** Run SSE traversal to determine visible cells and fetch children. */
  const runTraversal = useCallback(() => {
    const renderer = rendererRef.current;
    const traversal = traversalRef.current;
    if (!renderer || !traversal || massBuiltRef.current) return;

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

    visibleCellsRef.current = result.renderCells;
    visibleVersionRef.current++;
    scheduleRenderUpdate();

    if (result.fetchIds.length > 0) {
      loadChildren(result.fetchIds);
    }
  }, []);

  /** Fetch children and add to cache. */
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
      }

      if (fetchingRef.current.size === 0 && addedAny) {
        const rootCell = cellCacheRef.current.values().next().value;
        if (rootCell && rootCell.level === 0) {
          const allL1Loaded = rootCell.childIds.every(
            (id: string) => cellCacheRef.current.has(id),
          );
          if (allL1Loaded) {
            massBuiltRef.current = true;
            if (traversalTimerRef.current) {
              clearInterval(traversalTimerRef.current);
              traversalTimerRef.current = null;
            }
            visibleCellsRef.current = Array.from(cellCacheRef.current.values());
            visibleVersionRef.current++;
          }
        }

        if (renderDebounceRef.current) {
          clearTimeout(renderDebounceRef.current);
        }
        renderDebounceRef.current = setTimeout(() => {
          if (!massBuiltRef.current) runTraversal();
          pushPositionsToRenderer();
          renderDebounceRef.current = null;
        }, IDLE_DEBOUNCE_MS);
      }
    },
    [fetchChild, scheduleRenderUpdate],
  );

  // When root data arrives, set up traversal
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !root) return;
    if (massBuiltRef.current) return;

    cellCacheRef.current.set(root.id, root);
    renderer.frameBounds(root.centroid, root.spread);

    visibleCellsRef.current = [root];
    visibleVersionRef.current++;
    pushPositionsToRenderer();

    const container = containerRef.current;
    if (!container) return;

    const traversal = new OctreeTraversal(container.clientHeight, 60);
    traversalRef.current = traversal;

    lastCamRef.current = { x: 0, y: 0, z: 0 };
    runTraversal();

    traversalTimerRef.current = setInterval(runTraversal, TRAVERSAL_INTERVAL);

    return () => {
      if (traversalTimerRef.current) {
        clearInterval(traversalTimerRef.current);
        traversalTimerRef.current = null;
      }
    };
  }, [root, runTraversal, pushPositionsToRenderer]);

  // Mount renderer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new GraphRenderer(container);
    rendererRef.current = renderer;
    renderer.init();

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
      renderer.dispose();
      rendererRef.current = null;
      traversalRef.current = null;
    };
  }, []);

  // When chain overlay data arrives (and octree has set extent), pass to renderer
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !chainOverlay) return;
    if (chainOverlay.positions.length < 2) return;
    // Wait until octree positions have been pushed (so extent is correct)
    if (!positionsReady) return;

    renderer.setChainPositions(chainOverlay.positions);
  }, [chainOverlay, positionsReady]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      aria-label="Graph visualization"
    />
  );
}
