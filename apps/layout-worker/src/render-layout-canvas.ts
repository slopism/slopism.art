import fs from "node:fs/promises";
import path from "node:path";
import type { LayoutResult } from "./lab/types.js";

function parseStringArg(args: string[], name: string): string | null {
  const fromArg = args.find((arg) => arg.startsWith(`--${name}=`));
  if (!fromArg) return null;
  return fromArg.slice(name.length + 3);
}

function buildHtml(result: LayoutResult): string {
  const payload = JSON.stringify(result);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Layout Lab</title>
  <style>
    html, body { margin: 0; height: 100%; background: #06070d; color: #e8e4dc; font-family: "Space Mono", monospace; }
    #hud { position: fixed; top: 16px; left: 16px; z-index: 2; background: rgba(8,10,18,0.78); padding: 12px 14px; border-radius: 14px; max-width: 420px; }
    #hud label { display: block; margin-top: 8px; font-size: 12px; }
    #hud input { vertical-align: middle; }
    #meta { margin-top: 8px; font-size: 12px; line-height: 1.45; white-space: pre-wrap; color: #c8c3b8; }
    canvas { display: block; width: 100vw; height: 100vh; }
  </style>
</head>
<body>
  <div id="hud">
    <div><strong>Layout Lab</strong></div>
    <label><input id="showAllEdges" type="checkbox" checked /> show background edges</label>
    <label><input id="showNodes" type="checkbox" checked /> show nodes</label>
    <label><input id="autoRotate" type="checkbox" /> auto rotate</label>
    <div id="meta"></div>
  </div>
  <canvas id="canvas"></canvas>
  <script id="payload" type="application/json">${payload}</script>
  <script>
    const result = JSON.parse(document.getElementById("payload").textContent);
    const canvas = document.getElementById("canvas");
    const ctx = canvas.getContext("2d");
    const showAllEdges = document.getElementById("showAllEdges");
    const showNodes = document.getElementById("showNodes");
    const autoRotate = document.getElementById("autoRotate");
    const meta = document.getElementById("meta");

    const activeEdgeIds = new Set(result.activeEdgeIds);
    const projectedMap = new Map();
    let width = 0;
    let height = 0;
    let scale = 1;
    let yaw = result.view?.yaw ?? 0.72;
    let pitch = result.view?.pitch ?? 0.48;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const points = result.nodes.map((node) => ({ ...node, sx: 0, sy: 0, depth: 0 }));

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * devicePixelRatio);
      canvas.height = Math.floor(height * devicePixelRatio);
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      fitScale();
      draw();
    }

    function rotate(x, y, z) {
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      return { x: x1, y: y2, z: z2 };
    }

    function fitScale() {
      let maxAbs = 1;
      for (const node of result.nodes) {
        const p = rotate(node.x, node.y, node.z);
        maxAbs = Math.max(maxAbs, Math.abs(p.x), Math.abs(p.y));
      }
      scale = Math.min(width, height) * 0.42 / maxAbs;
    }

    function project() {
      projectedMap.clear();
      for (const point of points) {
        const p = rotate(point.x, point.y, point.z);
        point.sx = width / 2 + p.x * scale;
        point.sy = height / 2 + p.y * scale;
        point.depth = p.z;
        projectedMap.set(point.id, point);
      }
    }

    function drawEdge(edge, alpha, color) {
      const a = projectedMap.get(edge.parentId);
      const b = projectedMap.get(edge.childId);
      if (!a || !b) return;
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.stroke();
    }

    function draw() {
      project();
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#06070d";
      ctx.fillRect(0, 0, width, height);
      ctx.lineWidth = 1;

      if (showAllEdges.checked) {
        for (const edge of result.edges) {
          if (activeEdgeIds.has(edge.id)) continue;
          drawEdge(edge, 0.055, "#6d8cff");
        }
      }

      for (const edge of result.edges) {
        if (!activeEdgeIds.has(edge.id)) continue;
        drawEdge(edge, 0.68, "#d4a82a");
      }

      if (showNodes.checked) {
        const sorted = [...points].sort((a, b) => a.depth - b.depth);
        for (const point of sorted) {
          ctx.globalAlpha = point.fixed ? 0.95 : 0.8;
          ctx.fillStyle = point.fixed ? "#d4a82a" : "#f4f6ff";
          ctx.beginPath();
          ctx.arc(point.sx, point.sy, point.fixed ? 2.8 : 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      meta.textContent = [
        "nodes: " + result.metrics.nodeCount,
        "edges: " + result.metrics.edgeCount,
        "active edges: " + result.metrics.activeEdgeCount,
        "score: " + result.metrics.score.toFixed(3),
        "axis imbalance: " + result.metrics.axisImbalance.toFixed(3),
        "core ratio: " + result.metrics.coreRatio.toFixed(3),
        "peripheral ratio: " + result.metrics.peripheralRatio.toFixed(3),
        "nn cv: " + result.metrics.nearestNeighborCv.toFixed(3)
      ].join("\\n");
    }

    canvas.addEventListener("pointerdown", (event) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
    });
    window.addEventListener("pointerup", () => {
      dragging = false;
    });
    window.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      yaw += (event.clientX - lastX) * 0.004;
      pitch += (event.clientY - lastY) * 0.004;
      lastX = event.clientX;
      lastY = event.clientY;
      fitScale();
      draw();
    });
    canvas.addEventListener("wheel", (event) => {
      event.preventDefault();
      scale *= event.deltaY > 0 ? 0.92 : 1.08;
      draw();
    }, { passive: false });

    let lastTs = 0;
    function frame(ts) {
      if (autoRotate.checked && ts - lastTs > 16) {
        yaw += 0.003;
        draw();
        lastTs = ts;
      }
      requestAnimationFrame(frame);
    }

    showAllEdges.addEventListener("change", draw);
    showNodes.addEventListener("change", draw);
    window.addEventListener("resize", resize);
    resize();
    requestAnimationFrame(frame);
  </script>
</body>
</html>`;
}

async function main() {
  const args = process.argv.slice(2);
  const inputPath = parseStringArg(args, "input")
    ?? path.resolve(process.cwd(), "tmp/layout-result.json");
  const outputPath = parseStringArg(args, "output")
    ?? path.resolve(process.cwd(), "tmp/layout-view.html");

  const result = JSON.parse(await fs.readFile(inputPath, "utf8")) as LayoutResult;
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, buildHtml(result));
  console.log(JSON.stringify({ outputPath }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
