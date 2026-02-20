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
 * The traversal decides which cached cells are relevant for the current
 * camera state. Only those cells' positions are pushed to the renderer.
 * Cells that were loaded but are no longer relevant (e.g. on the far
 * side of the pivot) stay in cache (instant if you pan back) but are
 * NOT rendered — keeping the GPU load proportional to what's on screen.
 */
export function GraphPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GraphRenderer | null>(null);
  const cellCacheRef = useRef<Map<string, OctreeCell>>(new Map());
  const traversalRef = useRef<OctreeTraversal | null>(null);
  const fetchingRef = useRef<Set<string>>(new Set());
  const usingOctreeRef = useRef(false);
  const massBuiltRef = useRef(false);
  const lastCamRef = useRef({ x: 0, y: 0, z: 0 });
  const traversalTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const renderDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The set of cells the traversal says should be rendered right now. */
  const visibleCellsRef = useRef<OctreeCell[]>([]);
  const visibleVersionRef = useRef(0);
  const lastRenderedVersionRef = useRef(-1);
  const edgesFetchedForVersionRef = useRef(-1);

  const { root, isLoading, fetchChild } = useGraphData();

  /**
   * Push only the VISIBLE cells' positions to the renderer.
   * Visible = what the last traversal decided should render.
   */
  const pushPositionsToRenderer = useCallback(() => {
    const renderer = rendererRef.current;
    if (!renderer) { console.log("[graph] pushPositions: no renderer"); return; }
    if (visibleVersionRef.current === lastRenderedVersionRef.current) { console.log("[graph] pushPositions: version unchanged", visibleVersionRef.current); return; }

    const cells = visibleCellsRef.current;
    const allPositions: OctreeCellPosition[] = [];
    for (const cell of cells) {
      for (const pos of cell.positions) {
        allPositions.push(pos);
      }
    }

    console.log(`[graph] pushPositions: ${cells.length} cells, ${allPositions.length} positions, version ${visibleVersionRef.current}`);

    if (allPositions.length > 0) {
      renderer.setPositions(allPositions);
      lastRenderedVersionRef.current = visibleVersionRef.current;

      // TODO: fetch edges only when zoomed in to street level.
      // Disabled at galaxy zoom — impostor wireframe substitutes for real edges.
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

  /**
   * Run SSE traversal to determine which cells are visible and which
   * children to fetch. Updates visibleCellsRef and triggers a render.
   */
  const runTraversal = useCallback(() => {
    const renderer = rendererRef.current;
    const traversal = traversalRef.current;
    if (!renderer || !traversal || massBuiltRef.current) {
      console.log(`[graph] runTraversal skip: renderer=${!!renderer} traversal=${!!traversal} massBuilt=${massBuiltRef.current}`);
      return;
    }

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

    // Update visible set — only these cells' positions get rendered
    visibleCellsRef.current = result.renderCells;
    visibleVersionRef.current++;
    scheduleRenderUpdate();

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
          console.log(`[graph] loadChildren: cached ${cell.id} (L${cell.level}, ${cell.positions.length} pos)`);
        } else {
          console.log(`[graph] loadChildren: null result for ${newIds[i]}`);
        }
        fetchingRef.current.delete(newIds[i]);
      }

      if (addedAny) {
        // Force re-traversal to pick up new cells
        lastCamRef.current = { x: 0, y: 0, z: 0 };
      }

      // When all fetches complete, check if L1 is fully loaded
      if (fetchingRef.current.size === 0 && addedAny) {
        // Check if all root children are cached → stop traversal
        const rootCell = cellCacheRef.current.values().next().value;
        console.log(`[graph] loadChildren: fetching done. firstCell.level=${rootCell?.level} childIds=${rootCell?.childIds?.length}`);
        if (rootCell && rootCell.level === 0) {
          const allL1Loaded = rootCell.childIds.every(
            (id: string) => cellCacheRef.current.has(id),
          );
          console.log(`[graph] loadChildren: allL1Loaded=${allL1Loaded} (${cellCacheRef.current.size} cells cached)`);
          if (allL1Loaded) {
            massBuiltRef.current = true;
            console.log("[graph] L1 fully loaded — stopping traversal");
            if (traversalTimerRef.current) {
              clearInterval(traversalTimerRef.current);
              traversalTimerRef.current = null;
            }
            // Set ALL cached cells as visible (root + L1) for the final push
            visibleCellsRef.current = Array.from(cellCacheRef.current.values());
            visibleVersionRef.current++;
          }
        }

        if (renderDebounceRef.current) {
          clearTimeout(renderDebounceRef.current);
        }
        // Final push to build the fan mass
        renderDebounceRef.current = setTimeout(() => {
          if (!massBuiltRef.current) runTraversal();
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
    console.log(`[graph] root effect: renderer=${!!renderer} root=${!!root} root.positions=${root?.positions?.length}`);
    if (!renderer || !root) return;

    // If mass is already built (re-render / strict mode), don't reset state
    if (massBuiltRef.current) {
      console.log("[graph] root effect: mass already built, skipping reset");
      return;
    }

    usingOctreeRef.current = true;
    cellCacheRef.current.set(root.id, root);

    // Frame camera to root's bounds
    renderer.frameBounds(root.centroid, root.spread);

    // Set root as initially visible and push immediately
    visibleCellsRef.current = [root];
    visibleVersionRef.current++;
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
