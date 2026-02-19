"use client";

import { useEffect, useRef, useCallback } from "react";
import { GraphRenderer } from "../GraphRenderer";
import { generateMockGraph } from "../mock/generateMockGraph";
import { useGraphData } from "../hooks/useGraphData";
import { OctreeTraversal } from "../systems/OctreeTraversal";
import type { OctreeCell } from "../types";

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

  const { root, isLoading, fetchChild } = useGraphData();

  // Fetch children and update the renderer when they arrive
  const loadChildren = useCallback(
    async (ids: string[]) => {
      const newIds = ids.filter((id) => !fetchingRef.current.has(id));
      if (newIds.length === 0) return;

      for (const id of newIds) {
        fetchingRef.current.add(id);
      }

      const results = await Promise.all(newIds.map((id) => fetchChild(id)));

      for (const cell of results) {
        if (cell) {
          cellCacheRef.current.set(cell.id, cell);
        }
      }

      // Re-run traversal with updated cells
      const renderer = rendererRef.current;
      const traversal = traversalRef.current;
      if (!renderer || !traversal) return;

      const result = traversal.traverse(
        cellCacheRef.current,
        0, 10, 100, // default camera position
      );

      renderer.setOctreeData(result.renderCells);

      // Fetch any newly needed children
      if (result.fetchIds.length > 0) {
        loadChildren(result.fetchIds);
      }
    },
    [fetchChild],
  );

  // When root data arrives, run traversal
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !root) return;

    usingOctreeRef.current = true;
    cellCacheRef.current.set(root.id, root);

    const container = containerRef.current;
    if (!container) return;

    const traversal = new OctreeTraversal(container.clientHeight, 60);
    traversalRef.current = traversal;

    const result = traversal.traverse(
      cellCacheRef.current,
      0, 10, 100,
    );

    renderer.setOctreeData(result.renderCells);

    if (result.fetchIds.length > 0) {
      loadChildren(result.fetchIds);
    }
  }, [root, loadChildren]);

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
