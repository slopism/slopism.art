import type { Polygon, Vec3 } from "@layoutit/polycss";
import {
  box,
  buildAcousticWedge,
  cylinder,
  ring,
  rotatePolys,
  translatePolys,
} from "../geometry";
import type { PolyCostumeSpec } from "../types";

export const id = "gallery-wall";

/**
 * Holly+: 3D Recording Studio Acoustic Vocal Booth.
 * Warm walnut architectural cutaway booth with charcoal-plum acoustic foam
 * wedge panels, deep walnut control-room glass sill, glowing red ON AIR studio
 * lintel sign box, and a sculpted foreground 3D silver condenser microphone +
 * circular pop filter on a boom stand.
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 6.8;
  const openH = 4.85;
  const cy = 0.52;
  const cz = 0.14;
  const floorZ = -2.48;
  const wallBackX = -1.4;
  const wallFrontX = 0.18;
  const leftEdgeY = -5.2;
  const rightEdgeY = 4.85;
  const topWallZ = 3.32;

  polygons.push(
    ...box([wallBackX, leftEdgeY, -2.92], [3.55, rightEdgeY, floorZ], "#6b452c", {
      top: { color: "#3d2834" },
    }),
    ...box([3.42, leftEdgeY, -2.92], [3.58, rightEdgeY, floorZ + 0.04], "#845638")
  );

  const openLeftY = cy - openW / 2;
  const openRightY = cy + openW / 2;
  const openBotZ = cz - openH / 2;
  const openTopZ = cz + openH / 2;

  polygons.push(
    ...box([wallBackX, leftEdgeY + 0.52, floorZ], [wallFrontX, openLeftY - 0.16, topWallZ], "#4e3342", {
      bottom: false,
      back: false,
    }),
    ...box([wallBackX, openRightY + 0.16, floorZ], [wallFrontX, rightEdgeY, topWallZ], "#4c3240", {
      bottom: false,
      front: { color: "#68432b" },
    }),
    ...box([wallBackX, openLeftY - 0.16, openTopZ + 0.16], [wallFrontX, openRightY + 0.16, topWallZ], "#442c39", {
      top: false,
    }),
    ...box([-0.46, openLeftY - 0.16, openBotZ - 0.16], [0.28, openLeftY, openTopZ + 0.16], "#875939"),
    ...box([-0.46, openRightY, openBotZ - 0.16], [0.28, openRightY + 0.16, openTopZ + 0.16], "#875939"),
    ...box([-0.46, openLeftY, openTopZ], [0.28, openRightY, openTopZ + 0.16], "#92613f"),
    ...box([-0.46, openLeftY - 0.2, openBotZ - 0.18], [0.56, openRightY + 0.2, openBotZ], "#9d6844"),
    ...box([wallBackX, openLeftY, openBotZ], [-0.46, openRightY, openTopZ], "#181218", {
      right: false,
    })
  );

  polygons.push(
    ...box([wallBackX, leftEdgeY, floorZ], [2.65, leftEdgeY + 0.52, topWallZ], "#68432b", {
      front: { color: "#4a303e" },
      bottom: false,
    }),
    ...box([wallBackX, leftEdgeY, topWallZ], [1.45, rightEdgeY, topWallZ + 0.36], "#754c31", {
      bottom: { color: "#36222d" },
    })
  );

  for (let i = 0; i < 5; i += 1) {
    const wx = -0.7 + i * 0.72;
    polygons.push(
      ...buildAcousticWedge({
        facing: "+Y",
        x: wx,
        y: leftEdgeY + 0.52,
        z0: -1.75,
        z1: 2.55,
        width: 0.64,
        depth: 0.36,
        colorA: "#8d5872",
        colorB: "#422635",
        capColor: "#663e52",
      })
    );
  }
  for (let i = 0; i < 2; i += 1) {
    const wy = -4.25 + i * 0.66;
    polygons.push(
      ...buildAcousticWedge({
        facing: "+X",
        x: wallFrontX,
        y: wy,
        z0: -1.75,
        z1: 2.55,
        width: 0.6,
        depth: 0.34,
        colorA: "#8d5872",
        colorB: "#452837",
        capColor: "#663e52",
      })
    );
  }

  const signBotZ = topWallZ + 0.36;
  const signTopZ = signBotZ + 0.84;
  polygons.push(
    ...box([0.62, -1.25, signBotZ], [1.44, 1.95, signTopZ], "#2c2f3c", {
      right: { color: "#e3323d" },
    }),
    ...box([1.4, -1.28, signBotZ], [1.48, 1.98, signBotZ + 0.09], "#1d1f28"),
    ...box([1.4, -1.28, signTopZ - 0.09], [1.48, 1.98, signTopZ + 0.02], "#1d1f28")
  );

  const standX = 2.28;
  const standY = -3.62;
  polygons.push(
    ...cylinder({
      radius: 0.58,
      radiusTop: 0.52,
      height: 0.14,
      radialSegments: 8,
      color: "#22242e",
      center: [standX, standY, floorZ + 0.07],
    }),
    ...cylinder({
      radius: 0.055,
      height: 2.25,
      radialSegments: 6,
      color: "#b4bccb",
      center: [standX, standY, floorZ + 1.2],
    }),
    ...cylinder({
      radius: 0.11,
      height: 0.2,
      radialSegments: 6,
      color: "#262936",
      center: [standX, standY, floorZ + 2.28],
    }),
    ...translatePolys(
      rotatePolys(box([-0.045, -0.46, -0.045], [0.045, 0.46, 0.045], "#adb5c4"), [22, 0, -14]),
      [standX - 0.08, standY + 0.36, floorZ + 2.46]
    )
  );

  const micCenter: Vec3 = [2.14, -2.98, -0.02];
  polygons.push(
    ...cylinder({
      radius: 0.17,
      radiusTop: 0.17,
      height: 0.54,
      radialSegments: 8,
      color: "#dde3ed",
      center: [micCenter[0], micCenter[1], micCenter[2] - 0.12],
    }),
    ...cylinder({
      radius: 0.185,
      radiusTop: 0.185,
      height: 0.08,
      radialSegments: 8,
      color: "#e2b846",
      center: [micCenter[0], micCenter[1], micCenter[2] + 0.17],
    }),
    ...cylinder({
      radius: 0.175,
      radiusTop: 0.12,
      height: 0.32,
      radialSegments: 8,
      color: "#c0c8d6",
      center: [micCenter[0], micCenter[1], micCenter[2] + 0.36],
    }),
    ...ring({
      axis: 2,
      radius: 0.25,
      halfThickness: 0.036,
      segments: 8,
      color: "#1f222b",
      center: [micCenter[0], micCenter[1], micCenter[2] - 0.08],
      doubleSided: true,
    }),
    ...ring({
      axis: 0,
      radius: 0.34,
      halfThickness: 0.036,
      segments: 10,
      color: "#1e2029",
      center: [micCenter[0] + 0.42, micCenter[1] + 0.1, micCenter[2] + 0.3],
      rotation: [0, 0, -18],
      doubleSided: true,
    }),
    ...box([micCenter[0] + 0.1, micCenter[1] - 0.32, micCenter[2] - 0.16], [micCenter[0] + 0.42, micCenter[1] - 0.27, micCenter[2] - 0.11], "#242731"),
    ...box([micCenter[0] + 0.37, micCenter[1] - 0.32, micCenter[2] - 0.16], [micCenter[0] + 0.42, micCenter[1] + 0.1, micCenter[2] - 0.11], "#242731")
  );

  polygons.push(
    ...box([1.85, 2.75, floorZ], [2.65, 3.85, floorZ + 0.26], "#282b38", {
      top: { color: "#3a3e50" },
    }),
    ...box([2.18, 3.22, floorZ + 0.26], [2.34, 3.38, floorZ + 0.33], "#e2b846")
  );

  return {
    id,
    mountLabel: "3D recording studio vocal booth rendered with PolyCSS",
    orbitCue: "Drag vocal booth to orbit",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 46% 84% at 44% 0%, rgba(224, 96, 84, 0.14) 0%, rgba(196, 134, 66, 0.06) 38%, transparent 74%)",
        "radial-gradient(ellipse 68% 64% at 44% 56%, rgba(86, 48, 66, 0.16) 0%, transparent 72%)",
        "linear-gradient(180deg, #0e0a0e 0%, #0a080c 70%, #07060a 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(28% - 1px), rgba(255,225,215,0.025) 28%, transparent calc(28% + 1px), transparent calc(72% - 1px), rgba(255,225,215,0.025) 72%, transparent calc(72% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(255,220,210,0.04) 18%, rgba(214,72,76,0.12) 45%, rgba(255,220,210,0.04) 82%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 52% 46% at 44% 14%, rgba(212, 146, 78, 0.1) 0%, rgba(92, 46, 64, 0.09) 46%, transparent 78%)",
        "linear-gradient(180deg, #110c11 0%, #0c090e 48%, #0a0a0f 100%)",
      ].join(", "),
    },
    polygons,
    opening: {
      cx: -0.32,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "vocal",
      borderRadiusPx: 2,
    },
    signOverlay: {
      text: "ON AIR",
      cx: 1.48,
      cy: 0.35,
      cz: signBotZ + 0.42,
      width: 2.8,
      height: 0.62,
      variant: "on-air",
    },
    camera: {
      rotX: 83,
      rotY: -19,
      target: [0.45, -0.2, 0.36],
      perspective: 1850,
      fitWidth: 12.2,
      fitHeight: 10.6,
      minRotY: -46,
      maxRotY: 22,
      minRotX: 72,
      maxRotX: 91,
    },
    directionalLight: {
      direction: [0.82, -0.45, 0.95],
      color: "#ffebd4",
      intensity: 0.95,
    },
    pointLights: [
      { position: [1.8, 0.35, 4.3], color: "#ff4852", intensity: 0.62 },
      { position: [1.4, -2.0, 2.7], color: "#ffda9c", intensity: 0.92 },
      { position: [3.2, -3.0, 1.1], color: "#ffe2b2", intensity: 0.55 },
    ],
    ambientLight: {
      color: "#c2a8b4",
      intensity: 0.64,
    },
    makerMark: {
      cx: 3.62,
      cy: 3.55,
      cz: -2.69,
      width: 1.55,
      height: 0.34,
      color: "rgba(235, 200, 160, 0.3)",
    },
    replayHotspot: {
      cx: 2.68,
      cy: 3.3,
      cz: -2.28,
      width: 1.1,
      height: 0.6,
      ariaLabel: "Press studio talkback switch to replay convergence",
    },
    showFloorShadow: true,
  };
}
