"use client";

import { useEffect, useRef } from "react";
import { GraphRenderer } from "../GraphRenderer";
import { generateMockGraph } from "../mock/generateMockGraph";

/**
 * Thin React wrapper for the Three.js graph renderer.
 * Renders a <div ref/>, mounts renderer on mount, disposes on unmount.
 * No Three.js knowledge — just lifecycle management.
 */
export function GraphPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<GraphRenderer | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new GraphRenderer(container);
    rendererRef.current = renderer;

    renderer.init();
    renderer.setData(generateMockGraph(42));

    const handleResize = () => {
      renderer.resize(container.clientWidth, container.clientHeight);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      aria-label="Graph visualization"
    />
  );
}
