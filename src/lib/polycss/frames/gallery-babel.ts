import type { Polygon, Vec3 } from "@layoutit/polycss";
import {
  box,
  buildMiteredFrame,
  cylinder,
  quad,
  rotatePolys,
  translatePolys,
} from "../geometry";
import type { PolyCostumeSpec } from "../types";

export const id = "gallery-babel";

/**
 * Total Pixel Space: Borgesian Hexagonal Library of Babel Reading Bay.
 * Open 120-degree hexagonal gallery cell with splayed bookshelves packed with
 * quantized RGB pixel-spine volumes, twin overhead spherical fruit lamps, a low
 * shaft balustrade strictly below the 16:9 cinema aperture, and a brass RGB
 * pixel odometer crank clamped to the front-left rail.
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 7.2;
  const openH = 4.05;
  const cy = 0;
  const cz = 0.58;
  const backFrontX = -0.15;
  const backRearX = -0.78;
  const wallHalfW = 4.15;
  const floorZ = -2.52;
  const topWallZ = 3.24;

  const openLeftY = cy - openW / 2;
  const openRightY = cy + openW / 2;
  const openBotZ = cz - openH / 2;
  const openTopZ = cz + openH / 2;

  polygons.push(
    ...box([backRearX, -wallHalfW, floorZ], [backFrontX, openLeftY - 0.14, topWallZ], "#e4ddd0", {
      bottom: false,
    }),
    ...box([backRearX, openRightY + 0.14, floorZ], [backFrontX, wallHalfW, topWallZ], "#e4ddd0", {
      bottom: false,
    }),
    ...box([backRearX, openLeftY - 0.14, floorZ], [backFrontX, openRightY + 0.14, openBotZ - 0.14], "#dcd4c4", {
      bottom: false,
    }),
    ...box([backRearX, openLeftY - 0.14, openTopZ + 0.14], [backFrontX, openRightY + 0.14, topWallZ], "#e2dacb", {
      top: false,
    }),
    ...box([backRearX, openLeftY, openBotZ], [-0.42, openRightY, openTopZ], "#111520", {
      right: false,
    }),
    ...buildMiteredFrame({
      innerW: openW,
      innerH: openH,
      cy,
      cz,
      profile: [
        { innerOffset: 0.0, outerOffset: 0.07, innerX: -0.24, outerX: -0.11, color: "#171c28" },
        { innerOffset: 0.07, outerOffset: 0.16, innerX: -0.11, outerX: -0.15, color: "#cbc2b0" },
      ],
    })
  );

  const wingLen = 3.25;
  const wingThick = 0.34;
  const shelfZs = [-1.62, -0.05, 1.52];
  const rgbPalette = [
    "#e8322e",
    "#2fbf5a",
    "#2f5fe0",
    "#f2c230",
    "#2fd0e0",
    "#d03fb8",
    "#f0ede6",
    "#181b24",
  ];

  const buildWing = (side: -1 | 1): Polygon[] => {
    const local: Polygon[] = [];
    const yOuter = side === -1 ? -wingThick : 0;
    const yInner = side === -1 ? 0 : wingThick;
    const inward = side === -1 ? 1 : -1;

    local.push(
      ...box([0, yOuter, floorZ], [wingLen, yInner, topWallZ], "#dcd4c6", {
        bottom: false,
        top: false,
        right: { color: "#1d222e" },
      })
    );

    shelfZs.forEach((sz, shelfIdx) => {
      const sy0 = side === -1 ? 0 : -0.46;
      const sy1 = side === -1 ? 0.46 : 0;
      local.push(
        ...box([0.2, sy0, sz], [wingLen - 0.18, sy1, sz + 0.1], "#2a2520", {
          back: side === -1 ? false : undefined,
          front: side === 1 ? false : undefined,
        })
      );

      for (let b = 0; b < 6; b += 1) {
        const bx0 = 0.34 + b * 0.44;
        const bx1 = bx0 + 0.34;
        const bh = 0.72 + ((b * 3 + shelfIdx * 5 + (side === 1 ? 2 : 0)) % 4) * 0.08;
        const color = rgbPalette[(b * 3 + shelfIdx * 2 + (side === 1 ? 3 : 0)) % rgbPalette.length];
        const by0 = side === -1 ? 0.02 : -0.4;
        const by1 = side === -1 ? 0.4 : -0.02;
        local.push(
          ...box([bx0, by0, sz + 0.1], [bx1, by1, sz + 0.1 + bh], color, {
            bottom: false,
            back: inward === 1 ? false : undefined,
            front: inward === -1 ? false : undefined,
            left: false,
          })
        );
      }
    });

    const rotDeg = side === -1 ? -30 : 30;
    return translatePolys(rotatePolys(local, [0, 0, rotDeg]), [
      backFrontX,
      side * wallHalfW,
      0,
    ]);
  };

  polygons.push(...buildWing(-1), ...buildWing(1));

  const rad30 = Math.PI / 6;
  const frontX = backFrontX + wingLen * Math.cos(rad30);
  const frontHalfY = wallHalfW + wingLen * Math.sin(rad30);
  const baseBotZ = floorZ - 0.44;

  const flBL: Vec3 = [backRearX, -wallHalfW, floorZ];
  const flBR: Vec3 = [backRearX, wallHalfW, floorZ];
  const flFR: Vec3 = [frontX, frontHalfY, floorZ];
  const flFL: Vec3 = [frontX, -frontHalfY, floorZ];

  const bBL: Vec3 = [backRearX, -wallHalfW, baseBotZ];
  const bBR: Vec3 = [backRearX, wallHalfW, baseBotZ];
  const bFR: Vec3 = [frontX, frontHalfY, baseBotZ];
  const bFL: Vec3 = [frontX, -frontHalfY, baseBotZ];

  polygons.push(
    quad(flFL, flFR, flBR, flBL, "#c4bcaa"),
    quad(
      [frontX - 0.32, -frontHalfY + 0.35, floorZ + 0.015],
      [frontX - 0.32, frontHalfY - 0.35, floorZ + 0.015],
      [frontX - 0.62, frontHalfY - 0.52, floorZ + 0.015],
      [frontX - 0.62, -frontHalfY + 0.52, floorZ + 0.015],
      "#9f9786"
    ),
    quad(bFL, bFR, flFR, flFL, "#1f2431"),
    quad(bBL, bFL, flFL, flBL, "#1a1e2a"),
    quad(bFR, bBR, flBR, flFR, "#1a1e2a"),
    quad(bBR, bBL, flBL, flBR, "#171a24"),
    quad(bBL, bBR, bFR, bFL, "#141720")
  );

  const roofTopZ = topWallZ + 0.34;
  const cornFrontX = backFrontX + 1.55 * Math.cos(rad30);
  const cornHalfY = wallHalfW + 1.55 * Math.sin(rad30);
  const cBL: Vec3 = [backRearX, -wallHalfW, topWallZ];
  const cBR: Vec3 = [backRearX, wallHalfW, topWallZ];
  const cFR: Vec3 = [cornFrontX, cornHalfY, topWallZ];
  const cFL: Vec3 = [cornFrontX, -cornHalfY, topWallZ];
  const ctBL: Vec3 = [backRearX, -wallHalfW, roofTopZ];
  const ctBR: Vec3 = [backRearX, wallHalfW, roofTopZ];
  const ctFR: Vec3 = [cornFrontX, cornHalfY, roofTopZ];
  const ctFL: Vec3 = [cornFrontX, -cornHalfY, roofTopZ];

  polygons.push(
    quad(ctFL, ctFR, ctBR, ctBL, "#c8c0ae"),
    quad(cBL, cBR, cFR, cFL, "#ebe5d8"),
    quad(cFL, cFR, ctFR, ctFL, "#232836"),
    quad(cBL, cFL, ctFL, ctBL, "#1d222e"),
    quad(cFR, cBR, ctBR, ctFR, "#1d222e"),
    quad(cBR, cBL, ctBL, ctBR, "#181c26")
  );

  for (const lampY of [-4.58, 4.58]) {
    const lx = 1.15;
    const lz = 2.78;
    const stem = box([lx - 0.03, lampY - 0.03, lz + 0.2], [lx + 0.03, lampY + 0.03, topWallZ], "#705d3a");
    const bulb = translatePolys(
      rotatePolys(box([-0.2, -0.2, -0.2], [0.2, 0.2, 0.2], "#fff1cc"), [45, 35, 0]),
      [lx, lampY, lz]
    );
    polygons.push(...stem, ...bulb);
  }

  const railX = frontX - 0.16;
  const railTopZ = -1.94;
  const railHalfY = frontHalfY - 0.38;
  polygons.push(
    ...box([railX - 0.12, -railHalfY, railTopZ - 0.16], [railX + 0.12, railHalfY, railTopZ], "#d8d0be"),
    ...box([railX - 0.05, -railHalfY, floorZ + 0.12], [railX + 0.05, railHalfY, floorZ + 0.2], "#2a2e3a")
  );
  for (const py of [-4.75, -2.4, 0, 2.4, 4.75]) {
    polygons.push(
      ...box([railX - 0.07, py - 0.07, floorZ], [railX + 0.07, py + 0.07, railTopZ - 0.16], "#2a2e3a", {
        top: false,
        bottom: false,
      })
    );
  }

  const odoX = railX;
  const odoY = -3.55;
  const odoZ = railTopZ + 0.22;
  polygons.push(
    ...box([odoX - 0.16, odoY - 0.56, railTopZ], [odoX + 0.16, odoY + 0.56, railTopZ + 0.12], "#a88338"),
    ...box([odoX - 0.14, odoY - 0.54, railTopZ + 0.12], [odoX + 0.14, odoY - 0.44, odoZ + 0.22], "#bd9442"),
    ...box([odoX - 0.14, odoY + 0.44, railTopZ + 0.12], [odoX + 0.14, odoY + 0.54, odoZ + 0.22], "#bd9442"),
    ...cylinder({
      radius: 0.17,
      height: 0.22,
      radialSegments: 6,
      color: "#d94848",
      center: [odoX, odoY - 0.27, odoZ + 0.04],
      rotation: [90, 0, 0],
    }),
    ...cylinder({
      radius: 0.17,
      height: 0.22,
      radialSegments: 6,
      color: "#38a86b",
      center: [odoX, odoY, odoZ + 0.04],
      rotation: [90, 0, 0],
    }),
    ...cylinder({
      radius: 0.17,
      height: 0.22,
      radialSegments: 6,
      color: "#3c78dc",
      center: [odoX, odoY + 0.27, odoZ + 0.04],
      rotation: [90, 0, 0],
    }),
    ...box([odoX - 0.04, odoY - 0.72, odoZ], [odoX + 0.04, odoY - 0.54, odoZ + 0.08], "#d4ac52"),
    ...box([odoX - 0.04, odoY - 0.74, odoZ], [odoX + 0.04, odoY - 0.66, odoZ + 0.34], "#d4ac52"),
    ...box([odoX - 0.06, odoY - 0.88, odoZ + 0.27], [odoX + 0.06, odoY - 0.72, odoZ + 0.37], "#f0ca72")
  );

  return {
    id,
    mountLabel: "Borgesian hexagonal pixel-archive reading bay rendered with PolyCSS",
    orbitCue: "Drag archive bay to orbit",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 46% 86% at 44% 0%, rgba(132, 178, 212, 0.15) 0%, rgba(62, 108, 146, 0.07) 40%, transparent 74%)",
        "radial-gradient(ellipse 68% 66% at 44% 54%, rgba(235, 192, 118, 0.08) 0%, rgba(42, 58, 102, 0.14) 48%, transparent 76%)",
        "linear-gradient(180deg, #090d18 0%, #070a13 70%, #06080f 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(22% - 1px), rgba(180,204,236,0.03) 22%, transparent calc(22% + 1px), transparent calc(50% - 1px), rgba(180,204,236,0.03) 50%, transparent calc(50% + 1px), transparent calc(78% - 1px), rgba(180,204,236,0.03) 78%, transparent calc(78% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(180,204,236,0.04) 18%, rgba(218,186,120,0.12) 45%, rgba(180,204,236,0.04) 82%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 54% 48% at 44% 14%, rgba(220, 186, 120, 0.09) 0%, rgba(74, 128, 160, 0.09) 48%, transparent 78%)",
        "linear-gradient(180deg, #10131e 0%, #0b0d16 46%, #08090f 100%)",
      ].join(", "),
    },
    polygons,
    opening: {
      cx: -0.2,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "film",
      hideOverlayWhenLive: true,
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 85,
      rotY: -13,
      target: [0.65, -0.1, 0.2],
      perspective: 1850,
      fitWidth: 12.2,
      fitHeight: 9.8,
      minRotY: -34,
      maxRotY: 20,
      minRotX: 75,
      maxRotX: 92,
    },
    directionalLight: {
      direction: [0.78, -0.42, 0.92],
      color: "#f4efe6",
      intensity: 0.88,
    },
    pointLights: [
      { position: [1.1, -3.6, 2.5], color: "#ffe0aa", intensity: 0.78 },
      { position: [1.1, 3.6, 2.5], color: "#ffe0aa", intensity: 0.78 },
      { position: [2.2, 0, -0.5], color: "#78bcd4", intensity: 0.32 },
    ],
    ambientLight: {
      color: "#9aa8c4",
      intensity: 0.56,
    },
    makerMark: {
      cx: railX + 0.14,
      cy: 3.05,
      cz: railTopZ - 0.08,
      width: 1.48,
      height: 0.22,
      color: "rgba(44, 38, 28, 0.44)",
      textShadow: "0 0.5px 0 rgba(255, 250, 240, 0.24)",
    },
    replayHotspot: {
      cx: odoX + 0.22,
      cy: odoY - 0.15,
      cz: odoZ + 0.1,
      width: 1.4,
      height: 0.75,
      ariaLabel: "Turn the RGB pixel odometer crank to replay convergence",
    },
    showFloorShadow: true,
  };
}
