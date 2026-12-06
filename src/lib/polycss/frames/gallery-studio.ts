import type { Polygon, Vec3 } from "@layoutit/polycss";
import {
  box,
  buildMiteredFrame,
  cylinder,
  quad,
  rotatePolys,
  translatePolys,
  tri,
} from "../geometry";
import type { PolyCostumeSpec } from "../types";

export const id = "gallery-studio";

/**
 * StarQuest: Competition Dance-Studio Practice Mirror & Pageant Trophy.
 * Full-height brushed-chrome rehearsal mirror on a dark marley dance floor with
 * magenta/teal spike-tape X spin marks, six backstage vanity bulbs, a blonde
 * maple ballet barre strictly below the 16:9 opening, a dark vinyl confessional
 * stool at front-left, and a towering three-tier pink-and-gold 5-point star
 * pageant trophy at front-right.
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 7.2;
  const openH = 4.05;
  const cy = -0.25;
  const cz = 0.72;
  const floorZ = -2.48;
  const wallFrontX = -0.34;
  const wallBackX = -1.12;
  const leftEdgeY = -5.45;
  const rightEdgeY = 5.55;
  const topWallZ = 3.42;

  const openLeftY = cy - openW / 2;
  const openRightY = cy + openW / 2;
  const openBotZ = cz - openH / 2;
  const mirrorBotZ = -2.35;
  const mirrorCenterZ = (mirrorBotZ + (cz + openH / 2)) / 2;
  const mirrorFullH = cz + openH / 2 - mirrorBotZ;

  polygons.push(
    ...box([wallBackX, leftEdgeY, -2.92], [3.25, rightEdgeY, floorZ], "#221e2c", {
      top: { color: "#181520" },
    }),
    quad(
      [2.65, -4.4, floorZ + 0.015],
      [2.82, -4.4, floorZ + 0.015],
      [2.82, 3.8, floorZ + 0.015],
      [2.65, 3.8, floorZ + 0.015],
      "#ff4fa3"
    )
  );

  const buildTapeX = (tx: number, ty: number, color: string): Polygon[] => {
    const stripA = box([-0.42, -0.055, 0], [0.42, 0.055, 0.014], color, { bottom: false });
    const stripB = box([-0.055, -0.42, 0], [0.055, 0.42, 0.014], color, { bottom: false });
    return translatePolys(rotatePolys([...stripA, ...stripB], [0, 0, 45]), [tx, ty, floorZ + 0.008]);
  };
  polygons.push(
    ...buildTapeX(1.35, -1.55, "#ff4fa3"),
    ...buildTapeX(1.55, 1.45, "#39e0d0")
  );

  polygons.push(
    ...box([wallBackX, leftEdgeY, floorZ], [wallFrontX, rightEdgeY, topWallZ], "#211b2d", {
      bottom: false,
    }),
    quad(
      [-0.28, openLeftY, mirrorBotZ],
      [-0.28, openRightY, mirrorBotZ],
      [-0.28, openRightY, openBotZ],
      [-0.28, openLeftY, openBotZ],
      "#292438"
    ),
    quad(
      [-0.26, openLeftY + 0.9, mirrorBotZ + 0.05],
      [-0.26, openLeftY + 1.85, mirrorBotZ + 0.05],
      [-0.26, openLeftY + 2.55, openBotZ - 0.05],
      [-0.26, openLeftY + 1.6, openBotZ - 0.05],
      "#3a334e"
    ),
    ...buildMiteredFrame({
      innerW: openW,
      innerH: mirrorFullH,
      cy,
      cz: mirrorCenterZ,
      backX: wallFrontX,
      sideColor: "#6d7382",
      profile: [
        { innerOffset: 0.0, outerOffset: 0.08, innerX: -0.28, outerX: -0.1, color: "#7f8596" },
        { innerOffset: 0.08, outerOffset: 0.24, innerX: -0.1, outerX: -0.02, color: "#eef0f6" },
        { innerOffset: 0.24, outerOffset: 0.36, innerX: -0.02, outerX: -0.16, color: "#b6bcc8" },
      ],
    })
  );

  for (let i = 0; i < 6; i += 1) {
    const by = openLeftY + 0.6 + i * ((openW - 1.2) / 5);
    const bz = cz + openH / 2 + 0.17;
    polygons.push(
      ...box([-0.04, by - 0.09, bz - 0.09], [0.07, by + 0.09, bz + 0.09], "#7f8596"),
      ...box([0.07, by - 0.11, bz - 0.11], [0.25, by + 0.11, bz + 0.11], "#fff8dc")
    );
  }

  const barreZ = -1.82;
  const barreX = 0.56;
  polygons.push(
    ...cylinder({
      radius: 0.068,
      height: openW - 0.15,
      radialSegments: 8,
      color: "#dfc192",
      center: [barreX, cy, barreZ],
      rotation: [90, 0, 0],
    })
  );
  for (const brY of [openLeftY + 0.75, cy, openRightY - 0.75]) {
    polygons.push(
      ...box([-0.26, brY - 0.09, barreZ - 0.22], [-0.14, brY + 0.09, barreZ + 0.04], "#9ba2b2"),
      ...box([-0.14, brY - 0.04, barreZ - 0.14], [barreX + 0.04, brY + 0.04, barreZ - 0.06], "#c2c8d6"),
      ...box([barreX - 0.05, brY - 0.05, barreZ - 0.14], [barreX + 0.05, brY + 0.05, barreZ - 0.04], "#d6dce8")
    );
  }

  polygons.push(
    ...box([-0.35, -4.4, topWallZ + 0.08], [0.55, 2.2, topWallZ + 0.24], "#1a1724"),
    ...box([0.42, -3.15, topWallZ + 0.12], [0.58, -2.99, topWallZ + 0.42], "#2c2838"),
    ...translatePolys(
      rotatePolys(
        [
          ...box([-0.34, -0.18, -0.18], [0.34, 0.18, 0.18], "#1c1926", {
            right: { color: "#efe4ff" },
          }),
        ],
        [0, 18, 12]
      ),
      [0.72, -3.08, topWallZ + 0.36]
    )
  );

  const stoolX = 1.85;
  const stoolY = -4.62;
  polygons.push(
    ...cylinder({
      radius: 0.44,
      height: 0.18,
      radialSegments: 8,
      color: "#352847",
      center: [stoolX, stoolY, floorZ + 1.02],
    }),
    ...cylinder({
      radius: 0.06,
      height: 0.92,
      radialSegments: 6,
      color: "#b6becd",
      center: [stoolX, stoolY, floorZ + 0.48],
    }),
    ...cylinder({
      radius: 0.36,
      radiusTop: 0.3,
      height: 0.08,
      radialSegments: 8,
      color: "#8f97a8",
      center: [stoolX, stoolY, floorZ + 0.04],
    })
  );

  const trX = 1.88;
  const trY = 4.52;
  polygons.push(
    ...box([trX - 0.64, trY - 0.72, floorZ], [trX + 0.64, trY + 0.72, floorZ + 0.44], "#f4f1f7"),
    ...box([trX - 0.56, trY - 0.62, floorZ + 0.44], [trX + 0.56, trY + 0.62, floorZ + 0.68], "#ded7e8"),
    ...box([trX - 0.48, trY - 0.54, floorZ + 0.68], [trX + 0.48, trY + 0.54, floorZ + 0.86], "#f2eef6")
  );

  const colZ0 = floorZ + 0.86;
  const colH = 1.85;
  for (const [dx, dy] of [
    [-0.32, -0.36],
    [0.32, -0.36],
    [-0.32, 0.36],
    [0.32, 0.36],
  ]) {
    polygons.push(
      ...cylinder({
        radius: 0.075,
        height: colH,
        radialSegments: 6,
        color: "#e8b6d8",
        center: [trX + dx, trY + dy, colZ0 + colH / 2],
      })
    );
  }

  const tier2Z = colZ0 + colH;
  polygons.push(
    ...box([trX - 0.52, trY - 0.58, tier2Z], [trX + 0.52, trY + 0.58, tier2Z + 0.16], "#b98fd0"),
    ...cylinder({
      radius: 0.12,
      height: 1.05,
      radialSegments: 6,
      color: "#f2c6e2",
      center: [trX, trY, tier2Z + 0.16 + 0.525],
    }),
    ...box([trX - 0.3, trY - 0.34, tier2Z + 1.21], [trX + 0.3, trY + 0.34, tier2Z + 1.35], "#d2a8e4")
  );

  const starZ = tier2Z + 1.88;
  const starOuterR = 0.62;
  const starInnerR = 0.25;
  const starHalfD = 0.1;
  const starPts: Array<[number, number]> = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? starOuterR : starInnerR;
    starPts.push([trY + Math.cos(angle) * r, starZ + Math.sin(angle) * r]);
  }
  const starFrontApex: Vec3 = [trX + starHalfD + 0.06, trY, starZ];
  const starBackApex: Vec3 = [trX - starHalfD - 0.06, trY, starZ];
  for (let i = 0; i < 10; i += 1) {
    const [y0, z0] = starPts[i];
    const [y1, z1] = starPts[(i + 1) % 10];
    const f0: Vec3 = [trX + starHalfD, y0, z0];
    const f1: Vec3 = [trX + starHalfD, y1, z1];
    const b0: Vec3 = [trX - starHalfD, y0, z0];
    const b1: Vec3 = [trX - starHalfD, y1, z1];
    polygons.push(
      tri(starFrontApex, f0, f1, i % 2 === 0 ? "#ffe078" : "#f0bd42"),
      tri(starBackApex, b1, b0, "#c8962a"),
      quad(f0, b0, b1, f1, "#d9a632")
    );
  }

  return {
    id,
    mountLabel: "competition dance-studio mirror and pageant trophy rendered with PolyCSS",
    orbitCue: "Drag studio mirror to orbit",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 46% 84% at 42% 0%, rgba(214, 184, 255, 0.17) 0%, rgba(255, 79, 163, 0.08) 38%, transparent 74%)",
        "radial-gradient(ellipse 68% 66% at 46% 56%, rgba(57, 224, 208, 0.08) 0%, rgba(126, 74, 152, 0.14) 48%, transparent 76%)",
        "linear-gradient(180deg, #120d1c 0%, #0c0914 70%, #08070e 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(25% - 1px), rgba(226,208,255,0.032) 25%, transparent calc(25% + 1px), transparent calc(50% - 1px), rgba(226,208,255,0.032) 50%, transparent calc(50% + 1px), transparent calc(75% - 1px), rgba(226,208,255,0.032) 75%, transparent calc(75% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(223,216,255,0.05) 18%, rgba(255,79,163,0.16) 46%, rgba(57,224,208,0.08) 82%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 56% 48% at 44% 14%, rgba(255, 79, 163, 0.11) 0%, rgba(57, 224, 208, 0.08) 46%, transparent 78%)",
        "linear-gradient(180deg, #110e17 0%, #0c0a11 46%, #08070d 100%)",
      ].join(", "),
    },
    polygons,
    opening: {
      cx: -0.24,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "mirror",
      hideOverlayWhenLive: true,
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 85,
      rotY: -15,
      target: [0.32, -0.05, 0.2],
      perspective: 1850,
      fitWidth: 12.2,
      fitHeight: 9.8,
      minRotY: -30,
      maxRotY: 16,
      minRotX: 76,
      maxRotX: 92,
    },
    directionalLight: {
      direction: [0.76, -0.45, 0.95],
      color: "#f6f0ff",
      intensity: 0.88,
    },
    pointLights: [
      { position: [1.4, -3.2, 2.8], color: "#ff5ca8", intensity: 0.62 },
      { position: [2.4, 4.4, 0.4], color: "#39e0d0", intensity: 0.45 },
      { position: [1.2, -0.2, 3.2], color: "#fff0cf", intensity: 0.36 },
    ],
    ambientLight: {
      color: "#b4a2ca",
      intensity: 0.56,
    },
    makerMark: {
      cx: trX + 0.66,
      cy: trY,
      cz: floorZ + 0.22,
      width: 1.32,
      height: 0.24,
      color: "rgba(42, 34, 56, 0.42)",
      textShadow: "0 0.5px 0 rgba(255, 255, 255, 0.35)",
    },
    replayHotspot: {
      cx: trX + 0.2,
      cy: trY,
      cz: starZ,
      width: 1.15,
      height: 1.15,
      ariaLabel: "Tap the competition trophy star to replay the routine",
    },
    showFloorShadow: true,
  };
}
