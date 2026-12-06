import type { Polygon } from "@layoutit/polycss";
import { box, buildScaleVisitor, quad } from "../geometry";
import type { PolyCostumeSpec } from "../types";

export const id = "gallery-monolith";

/**
 * Unsupervised: 1:50 MoMA Gund Lobby Cutaway Architectural Model.
 * Pale limestone far wall with deep flush floor-to-soffit aperture, cutaway
 * left museum wall + cantilevered mezzanine balcony + skylight soffit,
 * terrazzo floor slab with artwork color bounce, travertine gallery bench,
 * and three dark backlit architectural scale visitors.
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 6.9;
  const openH = 5.05;
  const cy = 0.45;
  const cz = 0.05;
  const floorZ = -2.48;
  const wallFrontX = 0.25;
  const wallBackX = -1.65;
  const leftEdgeY = -5.45;
  const rightEdgeY = 4.95;
  const topWallZ = 3.45;

  polygons.push(
    ...box([wallBackX, leftEdgeY, -2.95], [3.65, rightEdgeY, floorZ], "#242731", {
      top: { color: "#dce2ec" },
    }),
    ...box([wallFrontX, leftEdgeY + 0.44, floorZ], [wallFrontX + 0.04, -3.0, floorZ + 0.1], "#b2bac8"),
    ...box([wallFrontX, 3.9, floorZ], [wallFrontX + 0.04, rightEdgeY, floorZ + 0.1], "#b2bac8")
  );

  polygons.push(
    quad(
      [0.28, cy - openW / 2 - 0.15, floorZ + 0.02],
      [2.15, cy - openW / 2 + 0.35, floorZ + 0.02],
      [2.15, cy + openW / 2 - 0.35, floorZ + 0.02],
      [0.28, cy + openW / 2 + 0.15, floorZ + 0.02],
      "#6f8fa0"
    ),
    quad(
      [0.35, cy - 1.6, floorZ + 0.03],
      [1.35, cy - 1.2, floorZ + 0.03],
      [1.35, cy + 1.4, floorZ + 0.03],
      [0.35, cy + 1.8, floorZ + 0.03],
      "#9d9678"
    )
  );

  const openLeftY = cy - openW / 2;
  const openRightY = cy + openW / 2;
  const openTopZ = cz + openH / 2;

  polygons.push(
    ...box([wallBackX, leftEdgeY + 0.44, floorZ], [wallFrontX, openLeftY, topWallZ], "#dce0e8", {
      bottom: false,
      back: false,
    }),
    ...box([wallBackX, openRightY, floorZ], [wallFrontX, rightEdgeY, topWallZ], "#d6dce5", {
      bottom: false,
      front: { color: "#242731" },
    }),
    ...box([wallBackX, openLeftY, openTopZ], [wallFrontX, openRightY, topWallZ], "#d8dde6", {
      top: false,
    }),
    ...box([wallBackX, openLeftY, floorZ], [-0.58, openRightY, openTopZ], "#232630", {
      right: false,
    }),
    ...box([wallFrontX, -4.35, -1.05], [wallFrontX + 0.05, -3.55, -0.25], "#272b36"),
    ...box([wallFrontX + 0.01, -4.25, -0.45], [wallFrontX + 0.06, -3.72, -0.35], "#cfd5df")
  );

  polygons.push(
    ...box([wallBackX, leftEdgeY, floorZ], [2.45, leftEdgeY + 0.44, topWallZ], "#d4dae3", {
      back: { color: "#252833" },
      bottom: false,
    }),
    ...box([-0.25, leftEdgeY + 0.44, 1.38], [2.25, leftEdgeY + 1.55, 1.66], "#c7ceda", {
      back: false,
    }),
    ...box([0.1, leftEdgeY + 1.44, 2.26], [2.22, leftEdgeY + 1.52, 2.34], "#7e8798"),
    ...box([2.14, leftEdgeY + 0.44, 2.26], [2.22, leftEdgeY + 1.52, 2.34], "#7e8798"),
    ...box([0.35, leftEdgeY + 1.45, 1.66], [0.43, leftEdgeY + 1.51, 2.28], "#697182"),
    ...box([1.25, leftEdgeY + 1.45, 1.66], [1.33, leftEdgeY + 1.51, 2.28], "#697182"),
    ...box([2.14, leftEdgeY + 1.45, 1.66], [2.22, leftEdgeY + 1.51, 2.28], "#697182"),
    ...box([wallBackX, leftEdgeY, topWallZ], [1.35, rightEdgeY, topWallZ + 0.36], "#252833", {
      top: { color: "#cfd5df" },
      bottom: { color: "#e5e9f0" },
    }),
    quad(
      [0.35, 3.8, topWallZ - 0.02],
      [1.05, 3.8, topWallZ - 0.02],
      [1.05, -3.4, topWallZ - 0.02],
      [0.35, -3.4, topWallZ - 0.02],
      "#f2f6ff"
    )
  );

  const benchY0 = -1.4;
  const benchY1 = 1.9;
  const benchX0 = 1.65;
  const benchX1 = 2.35;
  polygons.push(
    ...box([benchX0, benchY0, floorZ + 0.42], [benchX1, benchY1, floorZ + 0.6], "#d7cdbc"),
    ...box([benchX0 + 0.1, benchY0 + 0.25, floorZ], [benchX1 - 0.1, benchY0 + 0.55, floorZ + 0.42], "#252833", {
      top: false,
      bottom: false,
    }),
    ...box([benchX0 + 0.1, benchY1 - 0.55, floorZ], [benchX1 - 0.1, benchY1 - 0.25, floorZ + 0.42], "#252833", {
      top: false,
      bottom: false,
    })
  );

  polygons.push(
    ...buildScaleVisitor({
      x: 2.02,
      y: 0.62,
      floorZ,
      height: 1.44,
      color: "#161924",
      headColor: "#252a3a",
      seated: true,
    }),
    ...buildScaleVisitor({
      x: 2.75,
      y: -3.28,
      floorZ,
      height: 1.56,
      color: "#151822",
      headColor: "#252a3a",
    }),
    ...buildScaleVisitor({
      x: 2.38,
      y: -2.52,
      floorZ,
      height: 1.42,
      color: "#1a1d28",
      headColor: "#282e3f",
    })
  );

  return {
    id,
    mountLabel: "1:50 museum lobby architectural model rendered with PolyCSS",
    orbitCue: "Drag lobby model to orbit",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 50% 84% at 44% 0%, rgba(178, 198, 236, 0.14) 0%, rgba(122, 160, 210, 0.05) 40%, transparent 74%)",
        "radial-gradient(ellipse 64% 64% at 44% 54%, rgba(212, 168, 42, 0.08) 0%, rgba(82, 152, 164, 0.09) 46%, transparent 76%)",
        "linear-gradient(180deg, #0b0c12 0%, #090a10 70%, #07080d 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(20% - 1px), rgba(255,255,255,0.026) 20%, transparent calc(20% + 1px), transparent calc(50% - 1px), rgba(255,255,255,0.028) 50%, transparent calc(50% + 1px), transparent calc(80% - 1px), rgba(255,255,255,0.026) 80%, transparent calc(80% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.04) 16%, rgba(160,196,220,0.12) 44%, rgba(255,255,255,0.04) 84%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 56% 52% at 44% 14%, rgba(132, 186, 196, 0.11) 0%, rgba(212, 168, 42, 0.06) 44%, transparent 78%)",
        "linear-gradient(180deg, #11131b 0%, #0c0d14 46%, #0a0a0f 100%)",
      ].join(", "),
    },
    polygons,
    opening: {
      cx: -0.46,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "led",
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 82,
      rotY: -20,
      target: [0.55, -0.2, 0.2],
      perspective: 1850,
      fitWidth: 12.6,
      fitHeight: 10.2,
      minRotY: -48,
      maxRotY: 20,
      minRotX: 70,
      maxRotX: 90,
    },
    directionalLight: {
      direction: [0.75, -0.45, 1.05],
      color: "#edf3ff",
      intensity: 0.9,
    },
    pointLights: [
      { position: [0.8, 0.45, 0.2], color: "#7cc8dc", intensity: 0.52 },
      { position: [2.2, -2.5, 3.6], color: "#fff0d6", intensity: 0.32 },
    ],
    ambientLight: {
      color: "#bcc8da",
      intensity: 0.62,
    },
    makerMark: {
      cx: 3.69,
      cy: 3.65,
      cz: -2.72,
      width: 1.55,
      height: 0.34,
      color: "rgba(210, 218, 232, 0.3)",
    },
    replayHotspot: {
      cx: 0.31,
      cy: -3.95,
      cz: -0.65,
      width: 0.9,
      height: 0.9,
      ariaLabel: "Tap gallery wall label to replay convergence",
    },
    showFloorShadow: true,
  };
}
