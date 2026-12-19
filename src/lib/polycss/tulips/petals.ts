import { BASE_TILE, type PolySceneHandle, type Vec3 } from "@layoutit/polycss";
import type { Triangle } from "./model";

export type Placement = {
  flower: ReturnType<typeof indexFlower>;
  lift: (v: Vec3) => Vec3;
};
type Tile = {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  original: Float32Array;
  screen: Float32Array;
  triangles: Uint16Array;
  colors: Uint32Array;
  buffer?: { image: ImageData; pixels: Uint32Array; depth: Float32Array };
};

// Cache compact, indexed meshes across views. Each shared point is projected once.
export function indexFlower(polygons: Triangle[]) {
  const ids = new Map<Vec3, number>(),
    vertices: Vec3[] = [];
  const indices = new Uint16Array(polygons.length * 3);
  const colors = new Uint32Array(polygons.length);
  let j = 0;
  for (const { vertices: triangle, color } of polygons) {
    const rgb = parseInt(color.slice(1), 16);
    colors[j / 3] = 0xff000000 | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16);
    for (const vertex of triangle) {
      if (!ids.has(vertex)) {
        ids.set(vertex, vertices.length * 3);
        vertices.push(vertex);
      }
      indices[j++] = ids.get(vertex)!;
    }
  }
  return { vertices, indices, colors };
}

// Each relief owns a tight drawing surface. Only the small tiles move and upload,
// never a transparent image the size of the whole display.
export function flowerLayer(perspective: number) {
  let tiles: Tile[] = [],
    scale: number,
    centerX: number,
    centerY: number;
  function mount(host: HTMLElement, placements: Placement[]) {
    tiles = placements.map(({ flower, lift }) => {
      const canvas = document.createElement("canvas");
      canvas.className = "flowers";
      canvas.setAttribute("aria-hidden", "true");
      host.append(canvas);
      const original = new Float32Array(flower.vertices.length * 3);
      let i = 0;
      for (const [a, b, d] of flower.vertices) {
        const [x, y, z] = lift([a, b, d + 0.247]);
        original[i++] = y * BASE_TILE;
        original[i++] = x * BASE_TILE;
        original[i++] = z * BASE_TILE;
      }
      return {
        canvas,
        context: canvas.getContext("2d")!,
        original,
        screen: new Float32Array(original.length),
        triangles: flower.indices,
        colors: flower.colors,
      };
    });
  }
  function resize(w: number, h: number) {
    scale = Math.min(2, Math.sqrt(1500000 / Math.max(1, w * h)));
    centerX = w * scale * 0.5;
    centerY = h * scale * 0.5;
    for (const tile of tiles) tile.buffer = undefined;
  }
  function paint(scene: PolySceneHandle) {
    // Fetch the coefficients once. Reading DOMMatrix getters for every vertex is costly.
    const matrix = new DOMMatrix(scene.sceneElement.style.transform).toFloat64Array();
    for (const tile of tiles) drawTile(tile, matrix);
  }
  function drawTile(tile: Tile, m: Float64Array) {
    const { canvas, context, original, screen: p, triangles, colors } = tile;
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (let i = 0; i < original.length; i += 3) {
      const x = original[i],
        y = original[i + 1],
        z = original[i + 2];
      const w = 1 / (1 - (m[2] * x + m[6] * y + m[10] * z + m[14]) / perspective);
      const px = centerX + scale * w * (m[0] * x + m[4] * y + m[8] * z + m[12]);
      const py = centerY + scale * w * (m[1] * x + m[5] * y + m[9] * z + m[13]);
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
      p[i] = px;
      p[i + 1] = py;
      p[i + 2] = w;
    }
    left = Math.floor(left);
    top = Math.floor(top);
    const w = Math.ceil(right) - left,
      h = Math.ceil(bottom) - top;
    // Keep headroom for perspective so that a turn seldom reallocates a tile.
    if (!tile.buffer || w > canvas.width || h > canvas.height) {
      canvas.width = Math.max(tile.buffer?.image.width ?? 0, Math.ceil(w * 1.24));
      canvas.height = Math.max(tile.buffer?.image.height ?? 0, Math.ceil(h * 1.24));
      canvas.style.width = canvas.width / scale + "px";
      canvas.style.height = canvas.height / scale + "px";
      const image = context.createImageData(canvas.width, canvas.height);
      const pixels = new Uint32Array(image.data.buffer);
      tile.buffer = { image, pixels, depth: new Float32Array(pixels.length) };
    }
    canvas.style.transform = "translate3d(" + left / scale + "px," + top / scale + "px,0)";
    const { pixels, image, depth } = tile.buffer;
    const { width, height } = image;
    for (let i = 0; i < p.length; i += 3) {
      p[i] -= left;
      p[i + 1] -= top;
    }
    pixels.fill(0);
    depth.fill(0);
    for (let f = 0; f < colors.length; f++) {
      const a = triangles[3 * f],
        b = triangles[3 * f + 1],
        c = triangles[3 * f + 2];
      const ax = p[a],
        ay = p[a + 1],
        bx = p[b],
        by = p[b + 1],
        cx = p[c],
        cy = p[c + 1];
      const ux = cx - ax,
        uy = cy - ay,
        vx = bx - ax,
        vy = by - ay;
      const area = ux * vy - uy * vx;
      if (area <= 0) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
      const x1 = Math.min(width, Math.floor(Math.max(ax, bx, cx) + 0.5));
      const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
      const y1 = Math.min(height, Math.floor(Math.max(ay, by, cy) + 0.5));
      const z = p[a + 2],
        dzU = (p[c + 2] - z) / area,
        dzV = (p[b + 2] - z) / area;
      const ink = colors[f];
      for (let y = y0; y < y1; y++) {
        let u = (x0 + 0.5 - ax) * vy - (y + 0.5 - ay) * vx;
        let v = (y + 0.5 - ay) * ux - (x0 + 0.5 - ax) * uy;
        for (let j = y * width + x0, end = y * width + x1; j < end; j++, u += vy, v -= uy) {
          if (u < 0 || v < 0 || u + v > area) continue;
          const d = z + u * dzU + v * dzV;
          if (d > depth[j]) {
            depth[j] = d;
            pixels[j] = ink;
          }
        }
      }
    }
    context.putImageData(image, 0, 0);
  }
  function destroy() {
    for (const tile of tiles) tile.canvas.remove();
    tiles = [];
  }
  return { mount, resize, paint, destroy };
}
