const MODES = {
  trimmings: "/data/gallery/trimmings.json",
  sculptures: "/data/gallery/sculptures.json",
};

const canvas = document.querySelector("#graphCanvas");
const ctx = canvas.getContext("2d");
const modeButtons = [...document.querySelectorAll("[data-mode]")];
const stepButtons = [...document.querySelectorAll("[data-step]")];
const label = document.querySelector("#variantLabel");
const meta = document.querySelector("#variantMeta");

let mode = "trimmings";
let index = 0;
let cache = new Map();
let active = null;
let points = [];
let t = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

async function loadMode(nextMode) {
  mode = nextMode;
  modeButtons.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.mode === mode);
  });
  if (!cache.has(mode)) {
    const response = await fetch(MODES[mode]);
    if (!response.ok) throw new Error(`Failed to load ${mode}`);
    cache.set(mode, await response.json());
  }
  index = Math.min(index, cache.get(mode).variants.length - 1);
  setVariant(index);
}

function setVariant(nextIndex) {
  const data = cache.get(mode);
  if (!data) return;
  const total = data.variants.length;
  index = (nextIndex + total) % total;
  active = data.variants[index];
  const keep = active.keep ?? [];
  const stride = Math.max(1, Math.ceil(keep.length / 9000));
  points = [];
  for (let i = 0; i < keep.length; i += stride) {
    const sourceIndex = keep[i];
    const position = data.positions[sourceIndex];
    if (!position) continue;
    points.push(position);
  }
  label.textContent = `${mode === "trimmings" ? "Trimming" : "Variant"} ${active.id ?? index + 1}/${total}`;
  const stat = active.stats ? `${active.stats.edges.toLocaleString()} edges` : `${keep.length.toLocaleString()} nodes`;
  meta.textContent = `${active.name ?? "untitled"} - ${stat}`;
}

function bounds() {
  if (points.length === 0) return { cx: 0, cy: 0, cz: 0, scale: 1 };
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const [x, y, z] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  const spread = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);
  return {
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    cz: (minZ + maxZ) / 2,
    scale: Math.min(canvas.clientWidth, canvas.clientHeight) / spread * 0.72,
  };
}

function draw() {
  t += 0.004;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0a0a0f";
  ctx.fillRect(0, 0, w, h);
  const b = bounds();
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  for (const point of points) {
    const x0 = point[0] - b.cx;
    const y0 = point[1] - b.cy;
    const z0 = point[2] - b.cz;
    const x = x0 * cos - z0 * sin;
    const z = x0 * sin + z0 * cos;
    const y = y0;
    const depth = 1 / (1 + Math.max(-0.55, z / 480));
    const sx = w * 0.5 + x * b.scale * depth;
    const sy = h * 0.5 + y * b.scale * depth;
    if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;
    const alpha = Math.max(0.18, Math.min(0.95, 0.35 + depth * 0.25));
    ctx.fillStyle = `rgba(212, 168, 42, ${alpha})`;
    ctx.fillRect(sx, sy, 1.3 * depth, 1.3 * depth);
  }
  requestAnimationFrame(draw);
}

modeButtons.forEach((button) => {
  button.addEventListener("click", () => loadMode(button.dataset.mode));
});

stepButtons.forEach((button) => {
  button.addEventListener("click", () => setVariant(index + Number(button.dataset.step)));
});

window.addEventListener("resize", resize);
resize();
loadMode(mode).catch((error) => {
  label.textContent = "Static dataset missing";
  meta.textContent = error.message;
});
draw();
