"use client";

import { useEffect, useRef, useCallback } from "react";
import { GraphRenderer } from "../GraphRenderer";
import { generateMockGraph } from "../mock/generateMockGraph";
import { useGraphData } from "../hooks/useGraphData";
import { OctreeTraversal } from "../systems/OctreeTraversal";
import type { OctreeCell, OctreeCellPosition } from "../types";
import type { GraphRenderer as GraphRendererType } from "../GraphRenderer";

/** How often to re-check camera for traversal (ms). */
const TRAVERSAL_INTERVAL = 500;
/** Minimum camera movement to trigger re-traversal. */
const CAMERA_MOVE_THRESHOLD = 5;
/** Debounce while fetches are in-flight — don't thrash during loading. */
const LOADING_DEBOUNCE_MS = 2000;
/** Debounce when loading has settled — quick response to final state. */
const IDLE_DEBOUNCE_MS = 200;

/** Fetch edges between visible nodes and push to renderer. */
let edgeFetchController: AbortController | null = null;

async function fetchEdges(
  nodeIds: string[],
  renderer: GraphRendererType,
): Promise<void> {
  if (edgeFetchController) edgeFetchController.abort();
  edgeFetchController = new AbortController();

  try {
    const res = await fetch("/api/v1/graph/edges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeIds }),
      signal: edgeFetchController.signal,
    });
    if (!res.ok) return;
    const edges = await res.json();
    renderer.setEdges(edges);
  } catch {
    // Abort or network error — ignore
  }
}

/**
 * Thin React wrapper for the Three.js graph renderer.
 *
 * Additive LOD: all loaded octree cells contribute positions simultaneously.
 * The traversal decides which children to fetch — parents are never removed.
 * When new cells arrive, their positions get ADDED to the visible set.
 *
 * During active loading, updates are heavily debounced (2s) to avoid
 * thrashing. Once loading settles, a final fast update fires.
 */
export function GraphPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GraphRenderer | null>(null);
  const cellCacheRef = useRef<Map<string, OctreeCell>>(new Map());
  const traversalRef = useRef<OctreeTraversal | null>(null);
  const fetchingRef = useRef<Set<string>>(new Set());
  const usingOctreeRef = useRef(false);
  const lastCamRef = useRef({ x: 0, y: 0, z: 0 });
  const traversalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const renderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cacheVersionRef = useRef(0);
  const lastRenderedVersionRef = useRef(-1);
  /** Whether edges have been fetched for the current position set. */
  const edgesFetchedForVersionRef = useRef(-1);

  const { root, isLoading, fetchChild } = useGraphData();

  /**
   * Collect ALL positions from all cached cells and feed to renderer.
   * Passes positions directly — no intermediate object allocation.
   */
  const pushPositionsToRenderer = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    if (cacheVersionRef.current === lastRenderedVersionRef.current) return;

    const allPositions: OctreeCellPosition[] = [];
    for (const cell of cellCacheRef.current.values()) {
      for (const pos of cell.positions) {
        allPositions.push(pos);
      }
    }

    if (allPositions.length > 0) {
      renderer.setPositions(allPositions);
      lastRenderedVersionRef.current = cacheVersionRef.current;

      // Fetch edges once loading settles. Server handles up to 10k IDs.
      if (
        fetchingRef.current.size === 0 &&
        edgesFetchedForVersionRef.current !== cacheVersionRef.current &&
        allPositions.length <= 10_000
      ) {
        edgesFetchedForVersionRef.current = cacheVersionRef.current;
        fetchEdges(allPositions.map((p) => p.id), renderer);
      }
    }
  }, []);

  /**
   * Schedule a debounced position push.
   * Uses long debounce while fetches are in-flight, short when idle.
   */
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

  /** Run SSE traversal to determine which children to fetch. */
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

    const result = traversal.traverse(
      cellCacheRef.current,
      cam.x, cam.y, cam.z,
      frustumTest,
    );

    if (result.fetchIds.length > 0) {
      loadChildren(result.fetchIds);
    }
  }, []);

  /** Fetch children and add their positions to the cache. */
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
        cacheVersionRef.current++;
        scheduleRenderUpdate();
        // Queue another traversal to discover deeper children
        lastCamRef.current = { x: 0, y: 0, z: 0 };
      }

      // When all fetches complete, do a fast final render
      if (fetchingRef.current.size === 0 && addedAny) {
        if (renderDebounceRef.current) {
          clearTimeout(renderDebounceRef.current);
        }
        renderDebounceRef.current = setTimeout(() => {
          pushPositionsToRenderer();
          renderDebounceRef.current = null;
        }, IDLE_DEBOUNCE_MS);
      }
    },
    [fetchChild, scheduleRenderUpdate],
  );

  // When root data arrives, set up additive traversal
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !root) return;

    usingOctreeRef.current = true;
    cellCacheRef.current.set(root.id, root);
    cacheVersionRef.current++;

    // Frame camera to root's bounds
    renderer.frameBounds(root.centroid, root.spread);

    // Push root positions immediately (no debounce for first load)
    pushPositionsToRenderer();

    const container = containerRef.current;
    if (!container) return;

    const traversal = new OctreeTraversal(container.clientHeight, 60);
    traversalRef.current = traversal;

    // Run initial traversal to start fetching children
    lastCamRef.current = { x: 0, y: 0, z: 0 };
    runTraversal();

    // Periodic re-traversal picks up camera movement AND discovers
    // deeper children when previous fetches complete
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

  // If octree fetch settles with no data, show mock
  useEffect(() => {
    if (!isLoading && !root && rendererRef.current && !usingOctreeRef.current) {
      rendererRef.current.setData(generateMockGraph(42));
    }
  }, [isLoading, root]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      aria-label="Graph visualization"
    />
  );
}
