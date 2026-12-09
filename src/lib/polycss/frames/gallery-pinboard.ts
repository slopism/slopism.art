import type { Polygon } from "@layoutit/polycss";
import { box, cylinder, rotatePolys, translatePolys } from "../geometry";
import type { PolyCostumeSpec } from "../types";

export const id = "gallery-pinboard";

/** Only the +X (viewer-facing) face of a thin box. */
const FACE_ONLY = {
  left: false,
  front: false,
  back: false,
  top: false,
  bottom: false,
} as const;

const TULIP_COLORS = [
  "#d8262f",
  "#e8452c",
  "#c81d4f",
  "#f06aa0",
  "#f39a2a",
  "#f5c542",
  "#9b3fa6",
  "#e8e0d6",
  "#b0172a",
  "#ff7a59",
];

/** Deterministic hash so the print grid never reshuffles between builds. */
function pick(i: number, n: number): number {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return Math.floor((x - Math.floor(x)) * n);
}

/** One small labeled print: white paper, dark photo, tulip bloom, ink label. */
function smallPrint(y: number, z: number, x: number, seed: number): Polygon[] {
  const w = 0.32;
  const h = 0.4;
  const photo = 0.26;
  const photoTop = z + h / 2 - 0.03;
  const bloomY = y + (pick(seed + 3, 5) - 2) * 0.012;
  const bloomZ = photoTop - photo * 0.42;
  const bloom = TULIP_COLORS[pick(seed, TULIP_COLORS.length)];
  return [
    ...box([x, y - w / 2, z - h / 2], [x + 0.01, y + w / 2, z + h / 2], "#f1eee7", FACE_ONLY),
    ...box([x + 0.01, y - photo / 2, photoTop - photo], [x + 0.02, y + photo / 2, photoTop], "#120f18", FACE_ONLY),
    ...box([x + 0.02, bloomY - 0.05, bloomZ - 0.05], [x + 0.03, bloomY + 0.05, bloomZ + 0.06], bloom, FACE_ONLY),
    ...box([x + 0.01, y - 0.1, z - h / 2 + 0.045], [x + 0.02, y + 0.06 + pick(seed + 7, 4) * 0.012, z - h / 2 + 0.065], "#5a5660", FACE_ONLY),
  ];
}

/**
 * Myriad (Tulips): the labeled print wall.
 * A matte black gallery wall papered in a grid of small white tulip prints, each
 * with a dark photo ground, one bloom and a hand-written ink label. The live work
 * hangs in the middle as one print blown up, with a wide paper foot and its own
 * label. In front, a sorting table holds print stacks, a pencil and a vase of
 * striped tulips (the replay hotspot).
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const floorZ = -2.6;
  const wallX = -0.6;
  const wallLeftY = -5.7;
  const wallRightY = 5.7;
  const wallTopZ = 3.7;

  const openW = 5.0;
  const openH = 3.3;
  const cy = -0.55;
  const cz = 0.55;

  // Gallery floor and the black print wall.
  polygons.push(
    ...box([-1.6, wallLeftY - 0.6, floorZ - 0.3], [3.4, wallRightY + 0.6, floorZ], "#4a4a4f", {
      top: { color: "#5c5b60" },
    }),
    ...box([-1.2, wallLeftY, floorZ], [wallX, wallRightY, wallTopZ], "#141317", {
      right: { color: "#18171c" },
    })
  );

  // Big print: white paper border with a wide foot, label line, two pins.
  const padSide = 0.28;
  const padTop = 0.28;
  const padFoot = 0.7;
  const pX = wallX;
  const pL = cy - openW / 2 - padSide;
  const pR = cy + openW / 2 + padSide;
  const pB = cz - openH / 2 - padFoot;
  const pT = cz + openH / 2 + padTop;
  polygons.push(
    ...box([pX, pL, pB], [pX + 0.05, pR, pT], "#f3f0e9"),
    ...box([pX + 0.05, cy - 1.7, pB + 0.24], [pX + 0.06, cy + 0.9, pB + 0.31], "#3b3842", FACE_ONLY),
    ...box([pX + 0.05, cy - 1.7, pB + 0.42], [pX + 0.06, cy - 0.2, pB + 0.48], "#3b3842", FACE_ONLY),
    ...box([pX - 0.02, cy - openW / 2 - 0.04, cz - openH / 2 - 0.04], [pX + 0.06, cy + openW / 2 + 0.04, cz + openH / 2 + 0.04], "#0c0b10", {
      right: false,
    })
  );
  for (const py of [pL + 0.5, pR - 0.5]) {
    polygons.push(
      ...cylinder({
        radius: 0.07,
        height: 0.1,
        radialSegments: 6,
        color: "#2a2830",
        center: [pX + 0.1, py, pT - 0.14],
        rotation: [0, 90, 0],
      })
    );
  }

  // Grid of small prints, skipping the big print's footprint.
  const stepY = 0.46;
  const stepZ = 0.56;
  let seed = 0;
  for (let z = floorZ + 0.75; z < wallTopZ - 0.25; z += stepZ) {
    for (let y = wallLeftY + 0.3; y < wallRightY - 0.2; y += stepY) {
      seed += 1;
      const clear = 0.24;
      const insideY = y + 0.16 > pL - clear && y - 0.16 < pR + clear;
      const insideZ = z + 0.2 > pB - clear && z - 0.2 < pT + clear;
      if (insideY && insideZ) continue;
      polygons.push(...smallPrint(y, z, wallX, seed));
    }
  }

  // Sorting table, front right.
  const tX0 = 0.9;
  const tX1 = 2.5;
  const tY0 = 2.9;
  const tY1 = 5.4;
  const tTop = floorZ + 1.25;
  polygons.push(
    ...box([tX0, tY0, tTop - 0.1], [tX1, tY1, tTop], "#c9c2b4", {
      right: { color: "#b3ab9c" },
    })
  );
  for (const [lx, ly] of [
    [tX0 + 0.12, tY0 + 0.12],
    [tX1 - 0.12, tY0 + 0.12],
    [tX0 + 0.12, tY1 - 0.12],
    [tX1 - 0.12, tY1 - 0.12],
  ]) {
    polygons.push(...box([lx - 0.05, ly - 0.05, floorZ], [lx + 0.05, ly + 0.05, tTop - 0.1], "#2b2a30"));
  }

  // Print stacks, slightly askew.
  const stacks: Array<[number, number, number, number]> = [
    [1.35, 3.35, 0.22, 8],
    [1.95, 3.5, 0.12, -6],
    [1.5, 4.0, 0.06, 14],
  ];
  for (const [sx, sy, sh, rot] of stacks) {
    polygons.push(
      ...translatePolys(
        rotatePolys(box([-0.24, -0.2, 0], [0.24, 0.2, sh], "#eeeae2", { top: { color: "#f6f3ec" } }), [0, 0, rot]),
        [sx, sy, tTop]
      ),
      ...translatePolys(
        rotatePolys(box([-0.1, -0.11, 0], [0.1, 0.11, 0.005], "#120f18"), [0, 0, rot]),
        [sx + 0.04, sy, tTop + sh + 0.002]
      )
    );
  }

  // Pencil.
  polygons.push(
    ...translatePolys(
      rotatePolys(box([-0.02, -0.34, 0], [0.02, 0.34, 0.04], "#e8b931"), [0, 0, -24]),
      [2.2, 4.0, tTop]
    )
  );

  // Glass vase with striped tulips.
  const vY = 4.75;
  const vX = 1.7;
  polygons.push(
    ...cylinder({
      radius: 0.2,
      radiusTop: 0.15,
      height: 0.62,
      radialSegments: 8,
      color: "#9fb3b8",
      center: [vX, vY, tTop + 0.31],
    })
  );
  const stems: Array<[number, number, number, string]> = [
    [0, 0, 0, "#d8262f"],
    [-0.12, 0.1, 12, "#f5c542"],
    [0.1, -0.14, -14, "#f06aa0"],
    [0.04, 0.2, 20, "#e8e0d6"],
    [-0.06, -0.22, -22, "#e8452c"],
  ];
  for (const [dx, dy, lean, color] of stems) {
    const stemH = 1.05 + Math.abs(lean) * 0.006;
    const baseZ = tTop + 0.4;
    const tilt = (lean * Math.PI) / 180;
    const headY = vY + dy + Math.sin(tilt) * stemH;
    const headZ = baseZ + Math.cos(tilt) * stemH;
    polygons.push(
      ...cylinder({
        radius: 0.025,
        height: stemH,
        radialSegments: 4,
        color: "#4f7a3a",
        center: [vX + dx, vY + dy + Math.sin(tilt) * stemH * 0.5, baseZ + Math.cos(tilt) * stemH * 0.5],
        rotation: [lean, 0, 0],
      }),
      ...cylinder({
        radius: 0.09,
        radiusTop: 0.15,
        height: 0.26,
        radialSegments: 6,
        color,
        center: [vX + dx, headY, headZ + 0.1],
        rotation: [lean, 0, 0],
      })
    );
  }

  return {
    id,
    mountLabel: "3D labeled tulip print wall rendered with PolyCSS",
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
      cx: wallX + 0.06,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "canvas",
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 84,
      rotY: -18,
      target: [0.4, 0.1, 0.4],
      perspective: 1850,
      fitWidth: 12.6,
      fitHeight: 9.8,
      minRotY: -42,
      maxRotY: 20,
      minRotX: 74,
      maxRotX: 92,
    },
    directionalLight: {
      direction: [0.85, -0.35, 0.95],
      color: "#fff6ea",
      intensity: 0.95,
    },
    pointLights: [
      { position: [2.6, -0.5, 4.2], color: "#fff4e2", intensity: 0.7 },
      { position: [2.4, 4.6, 1.6], color: "#ffe6d0", intensity: 0.5 },
    ],
    ambientLight: {
      color: "#b8b4bc",
      intensity: 0.62,
    },
    makerMark: {
      cx: tX1 + 0.01,
      cy: (tY0 + tY1) / 2,
      cz: tTop - 0.05,
      width: 1.5,
      height: 0.08,
      color: "rgba(60, 54, 46, 0.5)",
    },
    replayHotspot: {
      cx: vX + 0.25,
      cy: vY,
      cz: tTop + 1.1,
      width: 0.9,
      height: 1.6,
      ariaLabel: "Tap the vase of tulips to replay the print coming into focus",
    },
    showFloorShadow: true,
  };
}
