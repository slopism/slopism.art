import { BASE_TILE, cylinderPolygons, type Vec3 } from "@layoutit/polycss";
import { box } from "../geometry";
import type { PolyCostumeSpec } from "../types";
import { bloom, flowers, type Triangle } from "../tulips/model";
import { flowerLayer, indexFlower, type Placement } from "../tulips/petals";
import "../tulips/prints.css";

export const id = "gallery-pinboard";
const w = 15.9,
  h = 8.97,
  perspective = 1900;
const cards = [
  { index: 0, y: -5.95, z: 2.135, angle: -1.85 },
  { index: 2, y: 5.95, z: 2.135, angle: 1.2 },
  { index: 1, y: -5.95, z: -2.06, angle: 0.7 },
  { index: 3, y: 5.95, z: -2.06, angle: -1.5 },
].map((card) => {
  const theta = (card.angle * Math.PI) / 180;
  const c = Math.cos(theta),
    s = Math.sin(theta);
  const lift = ([a, b, d]: Vec3): Vec3 => [a + 0.062, card.y + b * c + d * s, card.z + d * c - b * s];
  return { ...card, lift };
});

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

export function build(): PolyCostumeSpec {
  const polygons = box([-0.28, -w / 2, -h / 2], [0, w / 2, h / 2], "#262327", {
    // The textured board covers +X, and the camera never reaches the back.
    right: false,
    left: false,
    front: { color: "#383334" },
    top: { color: "#655d56" },
    back: { color: "#151517" },
  });

  // The print surfaces already supply the paper. Extra box edges split the
  // center iframe into strips when the browser sorts the 3D faces.
  const pin = cylinderPolygons({ radius: 0.071, height: 0.075, radialSegments: 8, color: "#434448" })
    .filter((p) => p.vertices.length === 4)
    .map((p) => ({ ...p, vertices: p.vertices.map(([u, v, w]): Vec3 => [w + 0.044, u, 1.718 + v]) }));
  for (const { lift } of cards) {
    for (const p of pin) polygons.push({ ...p, vertices: p.vertices.map(lift) });
  }
  return {
    id,
    mountLabel: "3D tulip print wall rendered with PolyCSS",
    orbitCue: "Drag print wall to orbit",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 50% 80% at 46% 0%, rgba(255, 244, 228, 0.12) 0%, rgba(214, 60, 70, 0.05) 40%, transparent 74%)",
        "radial-gradient(ellipse 70% 62% at 46% 56%, rgba(120, 118, 128, 0.12) 0%, transparent 72%)",
        "linear-gradient(180deg, #121216 0%, #0d0d10 70%, #09090c 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(20% - 1px), rgba(240,236,228,0.03) 20%, transparent calc(20% + 1px), transparent calc(80% - 1px), rgba(240,236,228,0.03) 80%, transparent calc(80% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(240,236,228,0.05) 20%, rgba(216,38,47,0.1) 50%, rgba(240,236,228,0.05) 80%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 54% 46% at 46% 14%, rgba(255, 244, 228, 0.09) 0%, transparent 76%)",
        "linear-gradient(180deg, #121215 0%, #0d0d10 48%, #0a0a0d 100%)",
      ].join(", "),
    },
    polygons,
    opening: {
      cx: 0.08,
      cy: 0,
      cz: 0.355,
      width: 7.46,
      height: 4.3,
      surface: "canvas",
      hideOverlayWhenLive: true,
      // Show the first carousel below Ridler's header in the 1040px page viewport.
      pageOffsetY: 345,
    },
    camera: {
      rotX: 81,
      rotY: -18,
      target: [0.31, 0, 0],
      perspective,
      fitWidth: 16.22,
      fitHeight: 9.46,
      minZoom: 0,
      minRotX: 58,
      maxRotX: 108,
      minRotY: -63,
      maxRotY: 63,
    },
    directionalLight: { direction: [1, 0, 1], intensity: 0, color: "#fff" },
    ambientLight: { color: "#fff", intensity: Math.PI },
    pointLights: [],
    makerMark: {
      cx: 0.024,
      cy: w / 2 - 1.05,
      cz: -h / 2 + 0.189,
      width: 1.68,
      height: 0.36,
      color: "#c5bdae",
    },
    replayHotspot: {
      cx: 0.15,
      cy: 0,
      cz: 2.985,
      width: 0.5,
      height: 0.42,
      ariaLabel: "Tap the center magnet to replay the print coming into focus",
    },
    showFloorShadow: true,
    mountDetails(host, scene, artwork) {
      function face(
        x: number,
        y: number,
        z: number,
        width: number,
        height: number,
        cls: string,
        rot = 0,
      ) {
        const node = element("surface " + cls);
        node.style.width = width * BASE_TILE * 2 + "px";
        node.style.height = height * BASE_TILE * 2 + "px";
        node.style.transform = `translate3d(${y * BASE_TILE}px,${x * BASE_TILE}px,${z * BASE_TILE}px) rotateX(-90deg) rotateZ(${rot}deg) scale(.5) translate(-50%,-50%)`;
        scene.sceneElement.append(node);
        return node;
      }

      face(0.006, 0, 0, w, h, "board");
      const placements: Placement[] = [];
      for (const { index, y, z, angle, lift } of cards) {
        const f = flowers[index];
        const triangles = bloom(f);
        placements.push({ flower: indexFlower(triangles), lift });
        const paper = face(0.063, y, z, 3.12, 3.78, "paper", angle);
        paper.append(element("mag"));
        const print = element("ground");
        print.append(cast(triangles));
        const label = element("writing");
        label.style.transform = `rotate(${-1.5 + (index % 3)}deg)`;
        label.append(f.name, document.createElement("br"), f.note);
        paper.append(print, label);
        const [mx, my, mz] = lift([0.086, 0, 1.718]);
        face(mx, my, mz, 0.145, 0.145, "pin");
      }

      const center = face(0.075, 0, 0.025, 8, 6.26, "hero");
      const caption = element("caption");
      caption.append(
        element("title", artwork.title),
        element("artist", artwork.artist + " / " + artwork.year),
      );
      center.append(element("mag"), caption);
      face(0.148, 0, 2.985, 0.149, 0.149, "pin");

      // Only flowers need depth-tested pixels. The stage owns the camera and the live page.
      const layer = flowerLayer(perspective);
      layer.mount(host, placements);
      return layer;
    },
  };
}
