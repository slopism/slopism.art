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
 * trim, illuminated marquee header with brass bulbs and felt diamond crest,
 * scalloped felt pennants with pom-poms, deeply pleated raspberry velvet drapes
 * with gold tassels, projecting teak-and-moss puppet playboard with brass
 * footlights, five-stripe 1970s felt skirt with cream stitch seams, sew-in
 * maker tag, and a sculpted rounded three-eyed felt puppet head on a dowel
 * stand front-left.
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

  // Main booth side posts, dark interior box, mustard lintel, and mitered proscenium
  polygons.push(
    ...box([boothBackX, boothLeftY, floorZ], [boothFrontX, boothLeftY + 0.36, prosceniumTopZ], "#25615c"),
    ...box([boothBackX, boothRightY - 0.36, floorZ], [boothFrontX, boothRightY, prosceniumTopZ], "#25615c"),
    ...box([boothBackX, boothLeftY + 0.36, floorZ], [-0.42, boothRightY - 0.36, prosceniumTopZ], "#181016", {
      right: false,
    }),
    ...box([boothBackX, boothLeftY + 0.36, openTopZ + 0.08], [boothFrontX, boothRightY - 0.36, prosceniumTopZ], "#d89b28"),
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

  // Gabled plywood roof + richly layered 1970s variety marquee with warm glowing bulbs & felt crest
  const peakZ = 4.78;
  const gableLeftY = boothLeftY - 0.18;
  const gableRightY = boothRightY + 0.18;
  polygons.push(
    tri([boothFrontX + 0.02, gableLeftY, prosceniumTopZ], [boothFrontX + 0.02, gableRightY, prosceniumTopZ], [boothFrontX + 0.02, cy, peakZ], "#25615c"),
    tri([boothBackX, gableRightY, prosceniumTopZ], [boothBackX, gableLeftY, prosceniumTopZ], [boothBackX, cy, peakZ], "#1b4945"),
    quad(
      [boothFrontX + 0.08, gableLeftY, prosceniumTopZ],
      [boothFrontX + 0.08, cy, peakZ + 0.05],
      [boothBackX - 0.04, cy, peakZ + 0.05],
      [boothBackX - 0.04, gableLeftY, prosceniumTopZ],
      "#2f7c76"
    ),
    quad(
      [boothFrontX + 0.08, cy, peakZ + 0.05],
      [boothFrontX + 0.08, gableRightY, prosceniumTopZ],
      [boothBackX - 0.04, gableRightY, prosceniumTopZ],
      [boothBackX - 0.04, cy, peakZ + 0.05],
      "#205954"
    ),
    // Teak marquee backing board + recessed warm cream felt panel + terracotta stitch stripe
    ...box([boothFrontX + 0.02, cy - 2.55, prosceniumTopZ + 0.06], [boothFrontX + 0.16, cy + 2.55, prosceniumTopZ + 0.62], "#4c2c1d"),
    ...box([boothFrontX + 0.15, cy - 2.38, prosceniumTopZ + 0.14], [boothFrontX + 0.21, cy + 2.38, prosceniumTopZ + 0.54], "#f4e6c8"),
    ...box([boothFrontX + 0.2, cy - 2.26, prosceniumTopZ + 0.28], [boothFrontX + 0.24, cy + 2.26, prosceniumTopZ + 0.4], "#c85228"),
    // Peak stitched diamond emblem + gold center button
    ...translatePolys(
      rotatePolys(box([-0.03, -0.22, -0.22], [0.07, 0.22, 0.22], "#d9a321"), [45, 0, 0]),
      [boothFrontX + 0.06, cy, peakZ - 0.36]
    ),
    ...translatePolys(
      rotatePolys(box([-0.02, -0.11, -0.11], [0.09, 0.11, 0.11], "#b8325a"), [45, 0, 0]),
      [boothFrontX + 0.08, cy, peakZ - 0.36]
    )
  );

  // 7 round miniature marquee bulbs with brass sockets across the roof header
  const bulbYs = [-2.05, -1.36, -0.68, 0, 0.68, 1.36, 2.05];
  for (const offset of bulbYs) {
    const by = cy + offset;
    const bz = prosceniumTopZ + 0.34;
    polygons.push(
      ...translatePolys(
        rotatePolys(
          cylinder({ radius: 0.1, height: 0.08, radialSegments: 8, color: "#d9a321", center: [0, 0, 0] }),
          [0, 90, 0]
        ),
        [boothFrontX + 0.23, by, bz]
      ),
      ...translatePolys(
        rotatePolys(
          cylinder({ radius: 0.075, height: 0.09, radialSegments: 8, color: "#fff2bd", center: [0, 0, 0] }),
          [0, 90, 0]
        ),
        [boothFrontX + 0.28, by, bz]
      )
    );
  }

  // Scalloped triangular felt pennant valance with hanging pom-poms
  const pennantCount = 7;
  const valLeftY = openLeftY - 0.25;
  const valRightY = openRightY + 0.25;
  const penW = (valRightY - valLeftY) / pennantCount;
  for (let i = 0; i < pennantCount; i += 1) {
    const py0 = valLeftY + i * penW;
    const py1 = py0 + penW;
    const pyMid = (py0 + py1) / 2;
    const penColor = i % 2 === 0 ? "#c85228" : "#f4e6c8";
    const pomColor = i % 2 === 0 ? "#e58fa8" : "#d9a321";
    polygons.push(
      tri([0.62, pyMid, 3.16], [0.62, py1 - 0.03, 3.55], [0.62, py0 + 0.03, 3.55], penColor),
      ...translatePolys(
        rotatePolys(box([-0.065, -0.08, -0.08], [0.065, 0.08, 0.08], pomColor), [45, 0, 0]),
        [0.65, pyMid, 3.13]
      )
    );
  }

  // Deeply pleated raspberry velvet curtains (4 ridges per side + gold tiebacks + tassel drops)
  const leftPleats: Array<[number, number, number, string]> = [
    [-3.94, -3.72, 0.52, "#781c3b"],
    [-3.74, -3.54, 0.66, "#bd355e"],
    [-3.56, -3.36, 0.56, "#8e2246"],
    [-3.38, -3.19, 0.64, "#c93f6a"],
  ];
  const rightPleats: Array<[number, number, number, string]> = [
    [3.59, 3.78, 0.64, "#c93f6a"],
    [3.76, 3.96, 0.56, "#8e2246"],
    [3.94, 4.14, 0.66, "#bd355e"],
    [4.12, 4.34, 0.52, "#781c3b"],
  ];
  for (const [y0, y1, px, color] of [...leftPleats, ...rightPleats]) {
    polygons.push(
      ...box([0.22, y0, playboardTopZ], [px, y1, 3.18], color, { top: false, bottom: false })
    );
  }
  polygons.push(
    ...box([0.46, -3.98, -0.58], [0.7, -3.17, -0.4], "#d9a321"),
    ...box([0.46, 3.57, -0.58], [0.7, 4.38, -0.4], "#d9a321"),
    ...cylinder({ radius: 0.09, radiusTop: 0.05, height: 0.34, radialSegments: 6, color: "#e5b537", center: [0.68, -3.22, -0.74] }),
    ...cylinder({ radius: 0.09, radiusTop: 0.05, height: 0.34, radialSegments: 6, color: "#e5b537", center: [0.68, 3.62, -0.74] })
  );

  // Projecting teak & moss felt puppet playboard + 3 brass footlights
  polygons.push(
    ...box([-0.3, boothLeftY - 0.14, playboardBotZ], [1.24, boothRightY + 0.14, playboardTopZ], "#5a3a26", {
      top: { color: "#6c7f3f" },
    }),
    ...box([1.22, boothLeftY - 0.14, playboardBotZ], [1.3, boothRightY + 0.14, playboardTopZ - 0.04], "#7c5035")
  );
  for (const flY of [-2.0, 0.2, 2.4]) {
    polygons.push(
      ...box([0.96, flY - 0.22, playboardTopZ - 0.04], [1.22, flY + 0.22, playboardTopZ + 0.12], "#d49b35"),
      quad(
        [0.95, flY - 0.16, playboardTopZ + 0.12],
        [0.95, flY + 0.16, playboardTopZ + 0.12],
        [1.16, flY + 0.16, playboardTopZ + 0.12],
        [1.16, flY - 0.16, playboardTopZ + 0.12],
        "#ffeca8"
      )
    );
  }

  // Five-stripe 1970s felt skirt with oversized cream whip-stitch seams + crooked felt patch + sew-in tag
  const skirtColors = ["#d9a321", "#d2622a", "#7d8c3a", "#e58fa8", "#2f8f8a"];
  const skirtSpanY = boothRightY - boothLeftY - 0.72;
  const stripeW = skirtSpanY / skirtColors.length;
  const skirtStartY = boothLeftY + 0.36;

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
          ...box([0.58, sy0 - 0.11, sz - 0.035], [0.63, sy0 + 0.11, sz + 0.035], "#f7eedb")
        );
      }
    }
  });

  polygons.push(
    ...translatePolys(
      rotatePolys(box([0, -0.44, -0.34], [0.05, 0.44, 0.34], "#f4e6c8"), [8, 0, 0]),
      [0.58, -1.35, -2.42]
    ),
    ...box([0.58, 2.32, -2.96], [0.63, 3.82, -2.66], "#f4e6c8"),
    ...box([-0.9, boothLeftY + 0.05, floorZ - 0.12], [0.68, boothLeftY + 0.45, floorZ + 0.12], "#2b2024"),
    ...box([-0.9, boothRightY - 0.45, floorZ - 0.12], [0.68, boothRightY - 0.05, floorZ + 0.12], "#2b2024")
  );

  // Sculpted rounded three-eyed plush felt puppet head on wooden dowel stand + teal yarn spool
  const pupX = 1.62;
  const pupY = -4.92;
  const headZ = -0.74;

  const makeButtonEye = (ex: number, ey: number, ez: number, rWhite: number, rPupil: number) => [
    ...translatePolys(
      rotatePolys(
        cylinder({ radius: rWhite, height: 0.14, radialSegments: 10, color: "#fbf7ef", center: [0, 0, 0] }),
        [0, 90, 0]
      ),
      [ex, ey, ez]
    ),
    ...translatePolys(
      rotatePolys(
        cylinder({ radius: rPupil, height: 0.08, radialSegments: 8, color: "#17131a", center: [0, 0, 0] }),
        [0, 90, 0]
      ),
      [ex + 0.08, ey + 0.015, ez - 0.01]
    ),
  ];

  polygons.push(
    // Turned oak stand base & wooden dowel
    ...cylinder({
      radius: 0.52,
      radiusTop: 0.42,
      height: 0.15,
      radialSegments: 10,
      color: "#8c6138",
      center: [pupX, pupY, floorZ + 0.075],
    }),
    ...cylinder({
      radius: 0.07,
      height: 1.96,
      radialSegments: 8,
      color: "#c8a378",
      center: [pupX, pupY, floorZ + 1.08],
    }),
    // Scalloped sage-green felt collar ruffle under the puppet neck
    ...cylinder({
      radius: 0.34,
      radiusTop: 0.24,
      height: 0.16,
      radialSegments: 8,
      color: "#7d8c3a",
      center: [pupX, pupY, headZ - 0.52],
    }),
    // Rounded 10-sided plush coral-pink felt puppet head (lower cheek bulge + main head + soft crown cap)
    ...cylinder({
      radius: 0.52,
      radiusTop: 0.48,
      height: 0.42,
      radialSegments: 10,
      color: "#e67e90",
      center: [pupX, pupY, headZ - 0.24],
    }),
    ...cylinder({
      radius: 0.48,
      radiusTop: 0.42,
      height: 0.48,
      radialSegments: 10,
      color: "#eb8798",
      center: [pupX, pupY, headZ + 0.18],
    }),
    ...cylinder({
      radius: 0.42,
      radiusTop: 0.28,
      height: 0.16,
      radialSegments: 10,
      color: "#ef95a5",
      center: [pupX, pupY, headZ + 0.48],
    }),
    // Soft plush button nose
    ...translatePolys(
      rotatePolys(
        cylinder({ radius: 0.13, radiusTop: 0.1, height: 0.18, radialSegments: 8, color: "#d45d4a", center: [0, 0, 0] }),
        [0, 90, 0]
      ),
      [pupX + 0.48, pupY + 0.02, headZ - 0.04]
    ),
    // Expressive crooked open puppet mouth (dark interior + bright felt tongue)
    ...translatePolys(
      rotatePolys(box([-0.08, -0.26, -0.11], [0.09, 0.26, 0.11], "#3b1218"), [-6, 0, 0]),
      [pupX + 0.46, pupY, headZ - 0.26]
    ),
    ...translatePolys(
      rotatePolys(box([-0.04, -0.16, -0.05], [0.09, 0.16, 0.04], "#d94a38"), [-6, 0, 0]),
      [pupX + 0.49, pupY + 0.02, headZ - 0.31]
    ),
    // Three round staggered button eyes (two main eyes + higher third eye)
    ...makeButtonEye(pupX + 0.47, pupY - 0.21, headZ + 0.16, 0.145, 0.072),
    ...makeButtonEye(pupX + 0.47, pupY + 0.22, headZ + 0.11, 0.155, 0.076),
    ...makeButtonEye(pupX + 0.44, pupY + 0.01, headZ + 0.36, 0.13, 0.064),
    // Messy layered mustard & tangerine yarn hair tufts fanning off the crown
    ...translatePolys(
      rotatePolys(box([-0.09, -0.08, -0.2], [0.09, 0.08, 0.22], "#e2b032"), [28, 12, -16]),
      [pupX - 0.02, pupY - 0.24, headZ + 0.64]
    ),
    ...translatePolys(
      rotatePolys(box([-0.09, -0.08, -0.22], [0.09, 0.08, 0.24], "#d97a2b"), [-8, -10, 6]),
      [pupX + 0.04, pupY - 0.02, headZ + 0.68]
    ),
    ...translatePolys(
      rotatePolys(box([-0.09, -0.08, -0.2], [0.09, 0.08, 0.22], "#edc047"), [-26, 8, 14]),
      [pupX + 0.02, pupY + 0.22, headZ + 0.63]
    ),
    // Teal yarn spool resting beside the dowel stand
    ...cylinder({
      radius: 0.34,
      height: 0.66,
      radialSegments: 10,
      color: "#2f8f8a",
      center: [pupX + 0.34, pupY + 1.05, floorZ + 0.41],
    }),
    ...cylinder({
      radius: 0.42,
      height: 0.08,
      radialSegments: 10,
      color: "#b88d60",
      center: [pupX + 0.34, pupY + 1.05, floorZ + 0.04],
    }),
    ...cylinder({
      radius: 0.42,
      height: 0.08,
      radialSegments: 10,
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
      direction: [0.78, -0.38, 0.92],
      color: "#fff2dc",
      intensity: 0.96,
    },
    pointLights: [
      { position: [1.6, 0.2, -1.2], color: "#ffc266", intensity: 0.8 },
      { position: [2.2, -4.4, 0.1], color: "#ff9ab8", intensity: 0.56 },
    ],
    ambientLight: {
      color: "#d4c0b6",
      intensity: 0.68,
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
      width: 1.15,
      height: 1.35,
      ariaLabel: "Poke the unfinished three-eyed puppet to replay convergence",
    },
    showFloorShadow: true,
  };
}
