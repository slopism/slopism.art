import {
  createPolyPerspectiveCamera,
  createPolyScene,
  cylinderPolygons,
  BASE_TILE,
  type Vec3,
  type Polygon,
} from "@layoutit/polycss";
import { trackEvent } from "@/lib/analytics";
import type { Artwork } from "@/lib/gallery";
import { withReferal } from "@/lib/links";
import { box } from "../geometry";
import { flowers, bloom, type Triangle } from "./model";
import { flowerLayer, indexFlower, type Placement } from "./petals";

const defaults: Record<"wall" | "frame" | "one", [number, number]> = {
  wall: [81, -21],
  frame: [81, -18],
  one: [83, -38],
};
export type View = keyof typeof defaults;
export type FlowerCache = Map<
  string,
  { flower: ReturnType<typeof indexFlower>; shadow: HTMLCanvasElement }
>;
const perspective = 1900;

function element(name: string, text?: string) {
  const node = document.createElement("div");
  node.className = name;
  if (text) node.textContent = text;
  return node;
}

function cast(polys: Triangle[]) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = 300;
  const ctx = surface.getContext("2d")!;
  ctx.beginPath();
  function project([x, y, z]: Vec3): [number, number] {
    return [150 + (y + 0.29 * x) * 117, 150 + (-z + 0.5 * x) * 117];
  }
  for (const { vertices } of polys) {
    const [a, b, c] = vertices.map(project);
    if ((b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])) continue;
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.lineTo(...c);
    ctx.closePath();
  }
  // The silhouette never changes when the camera turns.
  ctx.filter = "blur(6px)";
  ctx.fillStyle = "#020107";
  ctx.fill();
  return surface;
}

export function mountTulips(
  host: HTMLDivElement,
  artwork: Artwork,
  mode: View,
  index: number,
  cache: FlowerCache,
) {
  const one = mode === "one",
    group = mode === "wall";
  const w = one ? 4.25 : group ? 11.33 : 15.9,
    h = one ? 4.76 : 8.97;
  const span = one ? 5.1 : w + 1.36,
    verticalSpan = h + 1.31;
  const sizing = () => Math.min(width / span, height / verticalSpan);
  let width = host.clientWidth;
  let height = host.clientHeight;
  let [rx, ry] = defaults[mode];
  const cam = createPolyPerspectiveCamera({
    rotX: rx,
    rotY: ry,
    zoom: sizing(),
    target: [0.31, 0, 0],
    perspective,
  });
  const scene = createPolyScene(host, {
    camera: cam,
    directionalLight: { direction: [1, 0, 1], intensity: 0, color: "#ffffff" },
    ambientLight: { color: "#ffffff", intensity: Math.PI },
    seamBleed: one ? 0.13 : 0.32,
    autoCenter: false,
    textureLighting: "baked",
  });
  scene.cameraEl.style.overflow = "visible";

  scene.sceneElement.removeAttribute("aria-hidden");
  const layer = flowerLayer(perspective);
  const placements: Placement[] = [];
  const polys = box([-0.28, -w / 2, -h / 2], [0, w / 2, h / 2], "#262327", {
    front: { color: "#383334" },
    top: { color: "#655d56" },
    back: { color: "#151517" },
  });

  function face<K extends "div" | "a" = "div">(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    cls: string,
    rot = 0,
    tag?: K,
  ) {
    const node = document.createElement(tag ?? "div") as HTMLElementTagNameMap[K];
    node.className = "surface " + cls;
    node.style.width = w * BASE_TILE * 2 + "px";
    node.style.height = h * BASE_TILE * 2 + "px";
    node.style.transform = `translate3d(${y * BASE_TILE}px,${x * BASE_TILE}px,${z * BASE_TILE}px) rotateX(-90deg) rotateZ(${rot}deg) scale(.5) translate(-50%,-50%)`;
    scene.sceneElement.append(node);
    return node;
  }
  function mount(idNumber: number, y: number, z: number, angle: number, detail: boolean) {
    const f = flowers[idNumber],
      key = idNumber + "/" + detail;
    if (!cache.has(key)) {
      const polygons = bloom(f, detail);
      cache.set(key, { flower: indexFlower(polygons), shadow: cast(polygons) });
    }
    const { flower, shadow } = cache.get(key)!;
    const c = Math.cos((angle * Math.PI) / 180),
      s = Math.sin((angle * Math.PI) / 180);
    const lift = ([a, b, d]: Vec3): Vec3 => [a + 0.062, y + b * c + d * s, z + d * c - b * s];
    // The paper and the metal cap already cover both ends of each pin.
    const piece: Polygon[] = [
      ...box([-0.063, -1.56, -1.89], [-0.008, 1.56, 1.89], "#a09884"),
      ...cylinderPolygons({ radius: 0.071, height: 0.075, radialSegments: 8, color: "#434448" })
        .filter((p) => p.vertices.length === 4)
        .map((p) => ({
          ...p,
          vertices: p.vertices.map(([u, v, w]): Vec3 => [w + 0.044, u, 1.718 + v]),
        })),
    ];
    placements.push({ flower, lift });
    for (const p of piece) polys.push({ ...p, vertices: p.vertices.map(lift) });
    const paper = face(0.063, y, z, 3.12, 3.78, "paper", angle);
    paper.append(element("mag"));
    const print = element("ground");
    print.append(shadow);
    const label = element("writing");
    label.style.transform = `rotate(${-1.5 + (idNumber % 3)}deg)`;
    label.append(f.name, document.createElement("br"), f.note);
    paper.append(print, label);
    const [mx, my, mz] = lift([0.086, 0, 1.718]);
    face(mx, my, mz, 0.145, 0.145, "pin");
  }

  face(0.006, 0, 0, w, h, "board");
  if (one) mount(index, 0, 0.065, -1.6, true);
  else if (group)
    flowers.forEach((f, j) =>
      mount(
        j,
        ((j % 3) - 1) * 3.58,
        j < 3 ? 2.135 : -2.06,
        [-2.15, 0.42, 1.38, 0.8, -1.76, 1.05][j],
        false,
      ),
    );
  else {
    [0, 1, 2, 3].forEach((j) =>
      mount(
        [0, 2, 1, 3][j],
        j % 2 ? 5.95 : -5.95,
        j < 2 ? 2.135 : -2.06,
        [-1.85, 1.2, 0.7, -1.5][j],
        false,
      ),
    );

    const center = face(0.075, 0, 0.025, 8, 6.26, "hero");
    const opening = element("opening");
    opening.dataset.polyOpening = "true";
    const photo = new Image();
    photo.src = artwork.visual.image;
    photo.alt = artwork.visual.caption;
    photo.draggable = false;
    opening.append(photo);
    if (artwork.embed) {
      const viewport = element("viewport");
      const frame = document.createElement("iframe");
      frame.title = artwork.title + " by " + artwork.artist;
      frame.src = artwork.embedUrl ?? artwork.externalUrl;
      frame.sandbox.value =
        "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation";
      frame.allow = "fullscreen; picture-in-picture";
      viewport.append(frame);
      opening.append(viewport);
    }
    const caption = element("caption");
    caption.append(
      element("title", artwork.title),
      element("artist", artwork.artist + " / " + artwork.year),
    );
    center.append(element("mag"), opening, caption);
    // At the site's 1040px page width, the first carousel starts below the header.
    // Scroll our wrapper so visitors can still scroll back to the top of the page.
    const viewport = opening.querySelector(".viewport");
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
    face(0.148, 0, 2.985, 0.149, 0.149, "pin");
  }
  const mark = face(
    0.024,
    w / 2 - (one ? 0.68 : 1.05),
    -h / 2 + 0.189,
    one ? 1.1 : 1.68,
    0.36,
    "maker",
    0,
    "a",
  );
  mark.href = withReferal("https://polycss.com/");
  mark.onclick = () => trackEvent("click_polycss", { artwork: artwork.slug, mount: artwork.stage });
  mark.target = "_blank";
  mark.rel = "noopener";
  mark.title = "Rendered with PolyCSS";
  mark.textContent = "polycss.com";
  mark.style.fontSize = one ? "12px" : "20px";
  const mesh = scene.add(
    { polygons: polys, objectUrls: [], warnings: [], dispose() {} },
    { id: "tulip-relief", merge: false, meshResolution: "lossless" },
  );
  mesh.element.style.pointerEvents = "none";

  layer.mount(host, placements);
  layer.resize(width, height);
  layer.paint(scene);
  const clampX = (x: number) => Math.min(108, Math.max(58, x));
  const clampY = (y: number) => Math.min(63, Math.max(-63, y));
  function orbit(x: number, y: number, resize = false) {
    x = clampX(x);
    y = clampY(y);
    if (!resize && x === rx && y === ry) return;
    rx = x;
    ry = y;
    cam.update({ rotX: rx, rotY: ry, zoom: sizing() });
    scene.applyCamera();
    layer.paint(scene);
  }

  let pending = 0;
  let drag: { id: number; left: number; top: number; x: number; y: number; speed: number } | null =
    null;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  // Integrate from the last sample, including at a limit. Reversing the pointer
  // then reverses the frame immediately, even after a long swipe past the edge.
  function applyDrag() {
    pending = 0;
    if (drag) orbit(drag.x, drag.y);
  }
  host.addEventListener(
    "pointerdown",
    (e) => {
      if (
        drag ||
        e.button !== 0 ||
        (e.target instanceof Element && e.target.closest("a,[data-poly-opening]"))
      )
        return;
      e.preventDefault();
      host.focus({ preventScroll: true });
      host.setPointerCapture(e.pointerId);
      drag = {
        id: e.pointerId,
        left: e.clientX,
        top: e.clientY,
        x: rx,
        y: ry,
        speed: Math.min(0.46, Math.max(0.3, 160 / width)),
      };
    },
    options,
  );
  host.addEventListener(
    "pointermove",
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      drag.x = clampX(drag.x - (e.clientY - drag.top) * drag.speed * 0.7);
      drag.y = clampY(drag.y - (e.clientX - drag.left) * drag.speed);
      drag.left = e.clientX;
      drag.top = e.clientY;
      if (!pending) pending = requestAnimationFrame(applyDrag);
    },
    options,
  );
  const stopDrag = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (pending) {
      cancelAnimationFrame(pending);
      applyDrag();
    }
    drag = null;
  };
  for (const event of ["pointercancel", "pointerup", "lostpointercapture"] as const)
    host.addEventListener(event, stopDrag, options);
  host.addEventListener(
    "dblclick",
    () => {
      orbit(...defaults[mode]);
    },
    options,
  );
  host.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Home") {
        e.preventDefault();
        orbit(...defaults[mode]);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        orbit(
          rx + ({ ArrowUp: 6, ArrowDown: -6 }[e.key] || 0),
          ry + ({ ArrowLeft: 9, ArrowRight: -9 }[e.key] || 0),
        );
      }
    },
    options,
  );
  const observer = new ResizeObserver(() => {
    if (width === host.clientWidth && height === host.clientHeight) return;
    width = host.clientWidth;
    height = host.clientHeight;
    layer.resize(width, height);
    orbit(rx, ry, true);
  });
  observer.observe(host);
  return {
    reset: () => orbit(...defaults[mode]),
    destroy() {
      controller.abort();
      observer.disconnect();
      cancelAnimationFrame(pending);
      scene.destroy();
      host.replaceChildren();
    },
  };
}
