"use client";

import { useEffect, useRef, useCallback } from "react";
import { GraphRenderer } from "../GraphRenderer";
import { generateMockGraph } from "../mock/generateMockGraph";
import { useGraphData } from "../hooks/useGraphData";
import { OctreeTraversal } from "../systems/OctreeTraversal";
import type { OctreeCell } from "../types";

/** How often to re-check camera for traversal (ms). */
const TRAVERSAL_INTERVAL = 500;
/** Minimum camera movement to trigger re-traversal. */
const CAMERA_MOVE_THRESHOLD = 5;

/**
 * Thin React wrapper for the Three.js graph renderer.
 * Renders a <div ref/>, mounts renderer on mount, disposes on unmount.
 * Fetches real octree data; falls back to mock data if unavailable.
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

  const { root, isLoading, fetchChild } = useGraphData();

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

    const result = traversal.traverse(
      cellCacheRef.current,
      cam.x, cam.y, cam.z,
    );

    renderer.setOctreeData(result.renderCells);

    if (result.fetchIds.length > 0) {
      loadChildren(result.fetchIds);
    }
  }, []);

  // Fetch children and update the renderer when they arrive
  const loadChildren = useCallback(
    async (ids: string[]) => {
      const newIds = ids.filter((id) => !fetchingRef.current.has(id));
      if (newIds.length === 0) return;

      for (const id of newIds) {
        fetchingRef.current.add(id);
      }

      const results = await Promise.all(newIds.map((id) => fetchChild(id)));

      for (let i = 0; i < results.length; i++) {
        const cell = results[i];
        if (cell) {
          cellCacheRef.current.set(cell.id, cell);
        }
        // Always clear from fetching set — failed ids can be retried next traversal
        fetchingRef.current.delete(newIds[i]);
      }

      // Re-run traversal with updated cells
      lastCamRef.current = { x: 0, y: 0, z: 0 }; // force re-traversal
      runTraversal();
    },
    [fetchChild, runTraversal],
  );

  // When root data arrives, set up traversal
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !root) return;

    usingOctreeRef.current = true;
    cellCacheRef.current.set(root.id, root);

    const container = containerRef.current;
    if (!container) return;

    const traversal = new OctreeTraversal(container.clientHeight, 60);
    traversalRef.current = traversal;

    // Run initial traversal
    lastCamRef.current = { x: 0, y: 0, z: 0 };
    runTraversal();

    // Set up periodic re-traversal on camera movement
    traversalTimerRef.current = setInterval(runTraversal, TRAVERSAL_INTERVAL);

    return () => {
      if (traversalTimerRef.current) {
        clearInterval(traversalTimerRef.current);
        traversalTimerRef.current = null;
      }
    };
  }, [root, runTraversal]);

  // Mount renderer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new GraphRenderer(container);
    rendererRef.current = renderer;

    renderer.init();

    // Start with mock data — will be replaced when octree loads
    if (!usingOctreeRef.current) {
      renderer.setData(generateMockGraph(42));
    }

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
      renderer.dispose();
      rendererRef.current = null;
      traversalRef.current = null;
    };
  }, []);

  // If octree fetch settles with no data, ensure mock is showing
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
