import type { Polygon } from "@layoutit/polycss";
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

export const id = "gallery-puppet";

/**
 * Sentient Muppet Factory: 1970s Hand-Sewn Felt Puppet Booth (Mid-Production).
 * Gabled Punch-and-Judy variety proscenium in teal plywood and harvest-mustard
 * trim, scalloped triangular felt pennants with pom-poms, parted raspberry
 * velvet drapes, projecting teak-and-moss puppet playboard with brass
 * footlights, five-stripe 1970s felt skirt with oversized cream stitch seams,
 * sew-in toy maker's tag, and an unfinished three-eyed felt puppet head on a
 * wooden dowel stand front-left.
 */
export function build(): PolyCostumeSpec {
  const polygons: Polygon[] = [];
  const openW = 6.6;
  const openH = 4.4;
  const cy = 0.2;
  const cz = 0.85;
  const floorZ = -3.15;
  const playboardTopZ = -1.37;
  const playboardBotZ = -1.66;
  const openLeftY = cy - openW / 2;
  const openRightY = cy + openW / 2;
  const openTopZ = cz + openH / 2;

  const boothBackX = -1.12;
  const boothFrontX = 0.56;
  const boothLeftY = -4.25;
  const boothRightY = 4.65;
  const prosceniumTopZ = 3.56;

  polygons.push(
    ...box([boothBackX, boothLeftY, floorZ], [boothFrontX, boothLeftY + 0.34, prosceniumTopZ], "#25615c"),
    ...box([boothBackX, boothRightY - 0.34, floorZ], [boothFrontX, boothRightY, prosceniumTopZ], "#25615c"),
    ...box([boothBackX, boothLeftY + 0.34, floorZ], [-0.42, boothRightY - 0.34, prosceniumTopZ], "#181016", {
      right: false,
    }),
    ...box([boothBackX, boothLeftY + 0.34, openTopZ + 0.08], [boothFrontX, boothRightY - 0.34, prosceniumTopZ], "#d89b28"),
    ...buildMiteredFrame({
      innerW: openW,
      innerH: openH,
      cy,
      cz,
      profile: [
        { innerOffset: 0.0, outerOffset: 0.1, innerX: -0.22, outerX: 0.14, color: "#9e5f14" },
        { innerOffset: 0.1, outerOffset: 0.24, innerX: 0.14, outerX: 0.34, color: "#d89b28" },
      ],
    })
  );

  const peakZ = 4.74;
  const gableLeftY = boothLeftY - 0.16;
  const gableRightY = boothRightY + 0.16;
  polygons.push(
    tri([boothFrontX + 0.02, gableLeftY, prosceniumTopZ], [boothFrontX + 0.02, gableRightY, prosceniumTopZ], [boothFrontX + 0.02, cy, peakZ], "#25615c"),
    tri([boothBackX, gableRightY, prosceniumTopZ], [boothBackX, gableLeftY, prosceniumTopZ], [boothBackX, cy, peakZ], "#1b4945"),
    quad(
      [boothFrontX + 0.06, gableLeftY, prosceniumTopZ],
      [boothFrontX + 0.06, cy, peakZ + 0.04],
      [boothBackX - 0.04, cy, peakZ + 0.04],
      [boothBackX - 0.04, gableLeftY, prosceniumTopZ],
      "#2d736d"
    ),
    quad(
      [boothFrontX + 0.06, cy, peakZ + 0.04],
      [boothFrontX + 0.06, gableRightY, prosceniumTopZ],
      [boothBackX - 0.04, gableRightY, prosceniumTopZ],
      [boothBackX - 0.04, cy, peakZ + 0.04],
      "#1f524e"
    ),
    ...box([boothFrontX + 0.02, cy - 2.35, prosceniumTopZ + 0.1], [boothFrontX + 0.1, cy + 2.35, prosceniumTopZ + 0.56], "#f1e4c8")
  );

  const pennantCount = 7;
  const valLeftY = openLeftY - 0.25;
  const valRightY = openRightY + 0.25;
  const penW = (valRightY - valLeftY) / pennantCount;
  for (let i = 0; i < pennantCount; i += 1) {
    const py0 = valLeftY + i * penW;
    const py1 = py0 + penW;
    const pyMid = (py0 + py1) / 2;
    const penColor = i % 2 === 0 ? "#c85228" : "#f1e4c8";
    const pomColor = i % 2 === 0 ? "#e58fa8" : "#d9a321";
    polygons.push(
      tri([0.62, pyMid, 3.17], [0.62, py1 - 0.03, 3.55], [0.62, py0 + 0.03, 3.55], penColor),
      ...translatePolys(
        rotatePolys(box([-0.06, -0.075, -0.075], [0.06, 0.075, 0.075], pomColor), [45, 0, 0]),
        [0.64, pyMid, 3.15]
      )
    );
  }

  const leftPleats: Array<[number, number, number, string]> = [
    [-3.92, -3.66, 0.52, "#8c2446"],
    [-3.68, -3.42, 0.62, "#b8325a"],
    [-3.44, -3.22, 0.56, "#9c284e"],
  ];
  const rightPleats: Array<[number, number, number, string]> = [
    [3.62, 3.84, 0.56, "#9c284e"],
    [3.82, 4.08, 0.62, "#b8325a"],
    [4.06, 4.32, 0.52, "#8c2446"],
  ];
  for (const [y0, y1, px, color] of [...leftPleats, ...rightPleats]) {
    polygons.push(
      ...box([0.22, y0, playboardTopZ], [px, y1, 3.18], color, { top: false, bottom: false })
    );
  }
  polygons.push(
    ...box([0.46, -3.96, -0.58], [0.66, -3.19, -0.4], "#d9a321"),
    ...box([0.46, 3.59, -0.58], [0.66, 4.36, -0.4], "#d9a321")
  );

  polygons.push(
    ...box([-0.3, boothLeftY - 0.14, playboardBotZ], [1.24, boothRightY + 0.14, playboardTopZ], "#5a3a26", {
      top: { color: "#68783d" },
    }),
    ...box([1.22, boothLeftY - 0.14, playboardBotZ], [1.29, boothRightY + 0.14, playboardTopZ - 0.04], "#764c32")
  );
  for (const flY of [-2.0, 0.2, 2.4]) {
    polygons.push(
      ...box([0.96, flY - 0.22, playboardTopZ - 0.04], [1.22, flY + 0.22, playboardTopZ + 0.12], "#d49b35"),
      quad(
        [0.95, flY - 0.16, playboardTopZ + 0.12],
        [0.95, flY + 0.16, playboardTopZ + 0.12],
        [1.16, flY + 0.16, playboardTopZ + 0.12],
        [1.16, flY - 0.16, playboardTopZ + 0.12],
        "#ffe8a6"
      )
    );
  }

  const skirtColors = ["#d9a321", "#d2622a", "#7d8c3a", "#e58fa8", "#2f8f8a"];
  const skirtSpanY = boothRightY - boothLeftY - 0.68;
  const stripeW = skirtSpanY / skirtColors.length;
  const skirtStartY = boothLeftY + 0.34;

  skirtColors.forEach((color, idx) => {
    const sy0 = skirtStartY + idx * stripeW;
    const sy1 = sy0 + stripeW;
    polygons.push(
      ...box([0.42, sy0, floorZ + 0.12], [0.58, sy1, playboardBotZ], color, {
        top: false,
        left: false,
      })
    );
    if (idx > 0) {
      for (const sz of [-1.92, -2.38, -2.84]) {
        polygons.push(
          ...box([0.58, sy0 - 0.11, sz - 0.035], [0.62, sy0 + 0.11, sz + 0.035], "#f5ebd6")
        );
      }
    }
  });

  polygons.push(
    ...translatePolys(
      rotatePolys(box([0, -0.44, -0.34], [0.05, 0.44, 0.34], "#f1e4c8"), [8, 0, 0]),
      [0.58, -1.35, -2.42]
    ),
    ...box([0.58, 2.32, -2.96], [0.63, 3.82, -2.66], "#f1e4c8"),
    ...box([-0.9, boothLeftY + 0.05, floorZ - 0.12], [0.68, boothLeftY + 0.45, floorZ + 0.12], "#2b2024"),
    ...box([-0.9, boothRightY - 0.45, floorZ - 0.12], [0.68, boothRightY - 0.05, floorZ + 0.12], "#2b2024")
  );

  const pupX = 1.62;
  const pupY = -4.92;
  const headZ = -0.78;
  polygons.push(
    ...cylinder({
      radius: 0.5,
      radiusTop: 0.44,
      height: 0.14,
      radialSegments: 8,
      color: "#8c6138",
      center: [pupX, pupY, floorZ + 0.07],
    }),
    ...cylinder({
      radius: 0.065,
      height: 2.05,
      radialSegments: 6,
      color: "#c6a278",
      center: [pupX, pupY, floorZ + 1.12],
    }),
    ...box([pupX - 0.42, pupY - 0.46, headZ - 0.48], [pupX + 0.44, pupY + 0.46, headZ + 0.46], "#e07b8a"),
    ...box([pupX + 0.42, pupY - 0.28, headZ - 0.32], [pupX + 0.5, pupY + 0.28, headZ - 0.12], "#b83b22"),
    ...box([pupX + 0.42, pupY - 0.34, headZ + 0.04], [pupX + 0.58, pupY - 0.12, headZ + 0.26], "#f7f3eb"),
    ...box([pupX + 0.58, pupY - 0.27, headZ + 0.11], [pupX + 0.62, pupY - 0.17, headZ + 0.21], "#17131a"),
    ...box([pupX + 0.42, pupY + 0.1, headZ - 0.01], [pupX + 0.58, pupY + 0.34, headZ + 0.23], "#f7f3eb"),
    ...box([pupX + 0.58, pupY + 0.19, headZ + 0.07], [pupX + 0.62, pupY + 0.29, headZ + 0.17], "#17131a"),
    ...box([pupX + 0.42, pupY - 0.1, headZ + 0.26], [pupX + 0.56, pupY + 0.12, headZ + 0.48], "#f7f3eb"),
    ...box([pupX + 0.56, pupY - 0.04, headZ + 0.33], [pupX + 0.6, pupY + 0.06, headZ + 0.43], "#17131a"),
    ...translatePolys(
      rotatePolys(box([-0.14, -0.1, -0.18], [0.14, 0.1, 0.18], "#e2b032"), [18, 0, -14]),
      [pupX, pupY - 0.22, headZ + 0.56]
    ),
    ...translatePolys(
      rotatePolys(box([-0.14, -0.1, -0.2], [0.14, 0.1, 0.2], "#e8bd46"), [-16, 0, 12]),
      [pupX + 0.04, pupY + 0.2, headZ + 0.58]
    ),
    ...cylinder({
      radius: 0.34,
      height: 0.66,
      radialSegments: 8,
      color: "#2f8f8a",
      center: [pupX + 0.34, pupY + 1.05, floorZ + 0.41],
    }),
    ...cylinder({
      radius: 0.42,
      height: 0.08,
      radialSegments: 8,
      color: "#b88d60",
      center: [pupX + 0.34, pupY + 1.05, floorZ + 0.04],
    }),
    ...cylinder({
      radius: 0.42,
      height: 0.08,
      radialSegments: 8,
      color: "#b88d60",
      center: [pupX + 0.34, pupY + 1.05, floorZ + 0.78],
    })
  );

  return {
    id,
    mountLabel: "1970s hand-sewn felt puppet variety booth rendered with PolyCSS",
    orbitCue: "Drag puppet booth to orbit",
    roomPalette: {
      wall: [
        "radial-gradient(ellipse 46% 84% at 44% 0%, rgba(224, 162, 64, 0.16) 0%, rgba(212, 98, 52, 0.08) 38%, transparent 74%)",
        "radial-gradient(ellipse 68% 66% at 46% 56%, rgba(229, 143, 168, 0.11) 0%, rgba(74, 44, 62, 0.14) 48%, transparent 76%)",
        "linear-gradient(180deg, #140f17 0%, #0e0a11 70%, #09070b 100%)",
      ].join(", "),
      seams:
        "linear-gradient(90deg, transparent 0%, transparent calc(30% - 1px), rgba(242,226,198,0.028) 30%, transparent calc(30% + 1px), transparent calc(70% - 1px), rgba(242,226,198,0.028) 70%, transparent calc(70% + 1px))",
      baseboard:
        "linear-gradient(90deg, transparent 0%, rgba(242,226,198,0.04) 18%, rgba(217,163,33,0.14) 46%, rgba(229,143,168,0.08) 82%, transparent 100%)",
      floor: [
        "radial-gradient(ellipse 54% 48% at 44% 14%, rgba(217, 163, 33, 0.1) 0%, rgba(204, 92, 44, 0.09) 46%, transparent 78%)",
        "linear-gradient(180deg, #151010 0%, #100c0d 46%, #0a080a 100%)",
      ].join(", "),
    },
    polygons,
    opening: {
      cx: -0.16,
      cy,
      cz,
      width: openW,
      height: openH,
      surface: "canvas",
      borderRadiusPx: 0,
    },
    camera: {
      rotX: 85,
      rotY: -15,
      target: [0.45, -0.15, 0.45],
      perspective: 1850,
      fitWidth: 10.1,
      fitHeight: 8.8,
      minRotY: -36,
      maxRotY: 18,
      minRotX: 76,
      maxRotX: 92,
    },
    directionalLight: {
      direction: [0.78, -0.42, 0.92],
      color: "#ffeed4",
      intensity: 0.9,
    },
    pointLights: [
      { position: [1.6, 0.2, -1.2], color: "#ffc266", intensity: 0.78 },
      { position: [2.2, -4.4, 0.1], color: "#ff9ab8", intensity: 0.48 },
    ],
    ambientLight: {
      color: "#c6b0a6",
      intensity: 0.62,
    },
    makerMark: {
      cx: 0.65,
      cy: 3.07,
      cz: -2.81,
      width: 1.44,
      height: 0.26,
      color: "rgba(92, 56, 34, 0.62)",
    },
    replayHotspot: {
      cx: pupX + 0.64,
      cy: pupY,
      cz: headZ + 0.05,
      width: 1.1,
      height: 1.25,
      ariaLabel: "Poke the unfinished three-eyed puppet to replay convergence",
    },
    showFloorShadow: true,
  };
}
